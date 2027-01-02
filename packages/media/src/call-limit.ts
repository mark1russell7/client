/**
 * The time limit of each call of an upload. A browser puts no time limit on a call. On a phone that changes its network,
 * a call can get no answer and no error, and the upload then stops with no word. A call with a limit ends after it, and
 * `uploadMedia()` sends the same bytes again.
 */

import { context } from "@opentelemetry/api";
import { realClock, type Clock } from "@mark1russell7/service/clock";
import { noteCallTimeout } from "./telemetry.js";
import type { MediaCall, MediaUploadSignal } from "./upload.js";
import { abortController } from "./web.js";

/** The time limits of the calls of an upload, in milliseconds. */
export interface CallLimitOptions {
  /** The limit of the first chunk and of the first status. The default is 60 seconds: 100 kbit/s sends 512 KiB in that time. */
  readonly firstMs?: number | undefined;
  /** The longest limit of a chunk or a status. The default is 240 seconds for each chunk that is open. A larger `firstMs` replaces it. */
  readonly maxMs?: number | undefined;
  /** The smallest limit of each other call, for example `media.put`. The default is 150 seconds. */
  readonly otherMs?: number | undefined;
  /** The clock of the limits. The default is the real clock. */
  readonly clock?: Clock | undefined;
}

/** The default of `firstMs`. */
export const CALL_LIMIT_MS = 60_000;

/** The default of `maxMs`. */
export const CALL_LIMIT_MAX_MS = 240_000;

/** The default of `otherMs`. */
export const CALL_LIMIT_OTHER_MS = 150_000;

/** The error of a call that got to its limit. `isRetryableUploadError()` gives true for it. */
export class MediaCallTimeout extends Error {
  override readonly name = "MediaCallTimeout";
  readonly code = "unavailable";
  readonly retryable = true;
  /** The mark of a lost link: the store did not refuse the call. */
  readonly network = true;
  /** The limit of the call, in milliseconds. */
  readonly limitMs: number;

  constructor(limitMs: number) {
    super(`The store gives no answer in ${String(Math.round(limitMs / 1000))} s`);
    this.limitMs = limitMs;
  }
}

/** This function starts a procedure, as a `MediaCall` does. The signal ends the call at its limit: give it to `fetch`. */
export type MediaSend<S extends MediaUploadSignal = MediaUploadSignal> = (path: readonly string[], input: unknown, signal: S) => Promise<unknown>;

/** This function gives the length of the bytes of a chunk, as text. Another input has 0. */
function chunkLength(input: unknown): number {
  const base64 = (input as { readonly base64?: unknown } | null | undefined)?.base64;
  return typeof base64 === "string" ? base64.length : 0;
}

/**
 * This function puts a time limit on each call of `send`. Give the result to `uploadMedia()`. Use one result for all
 * the uploads of a page: they share the network.
 *
 * - A chunk or a status that gets to its limit makes the limit of the next calls two times as long. Thus a slow network
 *   sends its chunk at a later try. The longest limit is `maxMs` for each open chunk, because these chunks share the network.
 * - A chunk that ends in less than the first limit puts the first limit back. It must be as large as the largest lost
 *   chunk. A status or a small chunk is quick on a network that is too slow for a large one.
 *
 * Each call at its limit adds a point to the counter `procedures.media.upload.timeouts`. It also gives a log record with the trace
 * context of the start of the call.
 *
 * In a browser and in Node.js the signal is an `AbortSignal`: write that type for the parameter of `send`.
 */
export function limitCalls<S extends MediaUploadSignal = MediaUploadSignal>(send: MediaSend<S>, options: CallLimitOptions = {}): MediaCall {
  const { firstMs = CALL_LIMIT_MS, maxMs: longestMs = CALL_LIMIT_MAX_MS, otherMs = CALL_LIMIT_OTHER_MS, clock = realClock } = options;
  for (const [name, ms] of Object.entries({ firstMs, maxMs: longestMs, otherMs })) {
    if (!Number.isFinite(ms) || ms <= 0) throw new RangeError(`${name} must be a number of milliseconds above 0`);
  }
  const maxMs = Math.max(firstMs, longestMs);
  let limit = firstMs;
  let openChunks = 0;
  /** The length of the largest chunk that got no answer after the last quick chunk. */
  let lostLength = 0;
  return async (path, input) => {
    const step = path.length === 2 && path[0] === "media" ? path[1] : undefined;
    const chunk = step === "chunk";
    const adapts = chunk || step === "status";
    const length = chunk ? chunkLength(input) : 0;
    if (chunk) openChunks += 1;
    // Many open chunks can make the limit longer than `maxMs`. A call waits only for its share with the chunks that are open.
    const own = limit;
    const allowed = (): number => {
      const share = Math.min(own, maxMs * (chunk ? openChunks : openChunks + 1));
      return adapts ? share : Math.max(share, otherMs);
    };
    const stop = abortController();
    const start = clock.now();
    const started = context.active();
    let cancel: () => void = () => undefined;
    // A call that takes no signal ends for the upload too: the first of the two promises counts.
    const late = new Promise<never>((_, reject) => {
      const arm = (most: number, wait: number): void => {
        cancel = clock.after(wait, () => end(most));
      };
      const end = (most: number): void => {
        // Chunks that started after this call take a part of the network, so the call gets its share of the longest limit.
        const longer = allowed();
        if (longer > most) return arm(longer, longer - most);
        // The new limit comes from the limit of this call. Thus three calls that lose one network double it one time.
        if (adapts) limit = Math.max(limit, Math.min(most * 2, maxMs * Math.max(1, openChunks)));
        lostLength = Math.max(lostLength, length);
        const error = new MediaCallTimeout(most);
        noteCallTimeout(path, most, started);
        reject(error);
        stop.abort(error);
      };
      const first = allowed();
      arm(first, first);
    });
    try {
      const answer = await Promise.race([send(path, input, stop.signal as S), late]);
      if (chunk && length >= lostLength && clock.now() - start < firstMs) {
        limit = firstMs;
        lostLength = 0;
      }
      return answer;
    } finally {
      cancel();
      if (chunk) openChunks -= 1;
    }
  };
}
