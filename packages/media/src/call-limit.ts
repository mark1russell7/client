/**
 * The time limit of each call of an upload. A browser puts no time limit on a call. On a phone that changes its network,
 * a call can get no answer and no error, and the upload then stops with no word. A call with a limit ends after it, and
 * `uploadMedia()` sends the same bytes again.
 */

import { context } from "@opentelemetry/api";
import { realClock, type Clock } from "@mark1russell7/service/clock";
import { noteCallTimeout } from "./telemetry.js";
import type { MediaUploadSignal } from "./upload.js";
import { abortController } from "./web.js";

/** The time limits of the calls of an upload, in milliseconds. */
export interface CallLimitOptions {
  /** The limit of the first chunk and of the first status. The default is 60 seconds: 100 kbit/s sends 512 KiB in that time. */
  readonly firstMs?: number | undefined;
  /** The longest limit of a chunk or a status. The default is 240 seconds. A larger `firstMs` replaces it. */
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

/**
 * This function runs one call. At the limit, the signal ends the call, and the promise fails with a `MediaCallTimeout`.
 * `path` is the path of the procedure, as `uploadMedia()` gives it.
 */
export type LimitedCall<S extends MediaUploadSignal = MediaUploadSignal> = <T>(path: readonly string[], run: (signal: S) => Promise<T>) => Promise<T>;

/**
 * This function makes the time limits of the calls of one page or process.
 *
 * - A chunk or a status that gets to its limit makes the limit of the next calls two times as long, up to `maxMs`. Thus a
 *   slow network sends its chunk at a later try.
 * - A chunk that ends in less than the first limit puts the first limit back. A status does not do that: it is small, so
 *   it is quick on a network that is too slow for a chunk.
 *
 * Each call at its limit adds a point to the counter `procedures.media.upload.timeouts`. It also gives a log record with the trace
 * context of the start of the call.
 *
 * In a browser and in Node.js the signal is an `AbortSignal`: write `createCallLimit<AbortSignal>()` to give it to `fetch`.
 */
export function createCallLimit<S extends MediaUploadSignal = MediaUploadSignal>(options: CallLimitOptions = {}): LimitedCall<S> {
  const { firstMs = CALL_LIMIT_MS, otherMs = CALL_LIMIT_OTHER_MS, clock = realClock } = options;
  const maxMs = Math.max(firstMs, options.maxMs ?? CALL_LIMIT_MAX_MS);
  for (const [name, ms] of Object.entries({ firstMs, maxMs, otherMs })) {
    if (!Number.isFinite(ms) || ms <= 0) throw new RangeError(`${name} must be a number of milliseconds above 0`);
  }
  let limit = firstMs;
  return async (path, run) => {
    const step = path.length === 2 && path[0] === "media" ? path[1] : undefined;
    const adapts = step === "chunk" || step === "status";
    const most = adapts ? limit : Math.max(limit, otherMs);
    const stop = abortController();
    const start = clock.now();
    const started = context.active();
    let cancel: () => void = () => undefined;
    // A call that takes no signal ends for the upload too: the first of the two promises counts.
    const late = new Promise<never>((_, reject) => {
      cancel = clock.after(most, () => {
        // The new limit comes from the limit of this call. Thus three calls that lose one network double it one time.
        if (adapts) limit = Math.max(limit, Math.min(most * 2, maxMs));
        const error = new MediaCallTimeout(most);
        noteCallTimeout(path, most, started);
        reject(error);
        stop.abort(error);
      });
    });
    try {
      const answer = await Promise.race([run(stop.signal as S), late]);
      if (step === "chunk" && clock.now() - start < firstMs) limit = firstMs;
      return answer;
    } finally {
      cancel();
    }
  };
}
