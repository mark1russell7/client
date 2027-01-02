/**
 * The upload of a media document by a client: the entry `./upload`. It operates in a browser and in Node.js.
 *
 * The helper has no transport. The caller gives a function that calls a procedure, for example over the HTTP or the
 * WebSocket client of `@procedures/client`. The steps:
 *
 * 1. `media.put` keeps the document at once, and gives the ids of the missing files and the owner token.
 * 2. `media.status` gives the ranges that the store has, so a new upload after a crash sends only the other bytes.
 * 3. `media.chunk` sends each missing range. Several files go in parallel, and the chunks of one file go in order.
 * 4. After a cut, the helper waits for a backoff, reads `media.status` again and sends only the missing ranges.
 *
 * Each call after `media.put` sends the owner token. The helper makes the token before the put, so a new try of a put
 * with a lost answer has the same token. To resume an upload in a new process, give the token of the first upload.
 *
 * While the browser has no network, a failed step waits for the network and does not count as a try. The entry
 * `./resume` keeps each open upload in the browser, so an upload goes on after a reload of the page.
 *
 * A wrong SHA-256 (`BAD_HASH`) stops the upload with a `MediaUploadError`: the same bytes give the same hash again.
 */

import { backoffDelay, type Backoff } from "@mark1russell7/service/backoff";
import { realClock, type Clock } from "@mark1russell7/service/clock";
import { encodeBase64 } from "@mark1russell7/text/base64";
import type { MediaDocument } from "./document.js";
import { createOwnerToken, isOwnerToken, MAX_READ_BYTES } from "./media-store.js";
import { browserNetwork, type MediaNetwork } from "./network.js";
import { planChunks, type ByteRange } from "./ranges.js";
import { chunkAnswer, putAnswer, statusAnswer } from "./upload-answers.js";
import { countUploadBytes, MEDIA_ATTRIBUTES, observedMediaCall } from "./telemetry.js";
import type { MediaPutOutput, MediaStatusOutput } from "./types.js";

export {
  CALL_LIMIT_MAX_MS,
  CALL_LIMIT_MS,
  CALL_LIMIT_OTHER_MS,
  limitCalls,
  MediaCallTimeout,
  type CallLimitOptions,
  type MediaSend,
} from "./call-limit.js";
export { DEFAULT_HASH_CHUNK_BYTES, mediaIdOf, type MediaIdOptions } from "./media-id.js";
export { createOwnerToken } from "./media-store.js";
export { browserNetwork, type MediaNetwork } from "./network.js";

/**
 * This function starts a procedure by its path with an input, and gives its output. It throws the error of the call.
 * `signal` is the signal of the upload: give it to `fetch`, so a stop of the upload also stops the request.
 *
 * In a browser and in Node.js the signal is an `AbortSignal`. The type takes a function with that type of the parameter.
 */
export type MediaCall = { call(path: readonly string[], input: unknown, signal?: MediaUploadSignal): Promise<unknown> }["call"];

/** This function gives the bytes of a range of a file. A browser gives `file.slice(start, end).arrayBuffer()`. */
export type MediaBytesOf = (id: string, range: ByteRange) => Uint8Array | Promise<Uint8Array>;

/** The part of an `AbortSignal` that the helper uses. */
export interface MediaUploadSignal {
  readonly aborted: boolean;
  readonly reason?: unknown;
  addEventListener(type: "abort", listener: () => void, options?: { readonly once?: boolean }): void;
  removeEventListener(type: "abort", listener: () => void): void;
}

/** The progress of one file after each chunk. */
export interface MediaUploadProgress {
  /** The id of the file. */
  readonly id: string;
  readonly size: number;
  /** The number of bytes of the file that the store has. */
  readonly received: number;
  readonly state: "partial" | "complete";
  /** The number of files that the upload sends. */
  readonly files: number;
  /** The number of these files that are complete. */
  readonly complete: number;
}

/** The options of `uploadMedia()`. */
export interface UploadMediaOptions {
  /** The name of the document in the store. */
  readonly name: string;
  /** The document. The helper sends it as it is: strip or embed the small files before. */
  readonly document: MediaDocument;
  /** This function gives the bytes of a range of a file. */
  readonly bytesOf: MediaBytesOf;
  /** The most bytes of one chunk: 1 byte to 4 MiB. The default is `DEFAULT_UPLOAD_CHUNK_BYTES`, 512 KiB. */
  readonly chunkBytes?: number | undefined;
  /** The number of files that go at the same time. The default is 3. */
  readonly parallel?: number | undefined;
  /** The most failed tries of one step in a row. An accepted chunk starts the count again. The default is 5. */
  readonly tries?: number | undefined;
  /** The wait before each new try. The default is `DEFAULT_UPLOAD_BACKOFF`. */
  readonly backoff?: Backoff | undefined;
  /** The clock of the waits. A test gives a fake clock. The default is the clock of the platform. */
  readonly clock?: Clock | undefined;
  /** The random numbers of the jitter, from 0 up to 1. The default is `Math.random`. */
  readonly random?: (() => number) | undefined;
  /** This signal stops the upload at once, also while a call has no answer. The helper then throws the reason of the signal. */
  readonly signal?: MediaUploadSignal | undefined;
  /** This function gets the progress of a file after each chunk. */
  readonly onProgress?: ((progress: MediaUploadProgress) => void) | undefined;
  /** This function tells if a new try of a failed call can succeed. The default is `isRetryableUploadError`. */
  readonly retryable?: ((error: unknown) => boolean) | undefined;
  /**
   * The owner token of the document. A new upload of the name in a new process gives the token of the first upload.
   * The default is a new token of `createOwnerToken()`. Keep the token secret.
   */
  readonly token?: string | undefined;
  /**
   * The first step. `put` sends the document, and it is the default. `status` goes on with an upload whose document is in
   * the store. The helper then asks which bytes are missing, and it does not send the document again. Thus an old upload
   * does not replace a newer document of the same owner. `status` needs the token of the first upload.
   */
  readonly start?: "put" | "status" | undefined;
  /** This function runs after the store has the document. The upload waits for it. */
  readonly onStored?: ((token: string) => void | Promise<void>) | undefined;
  /**
   * The network state. While it is offline, a failed step waits for the network and does not count as a try. The
   * default is the network state of the browser. Node.js has none.
   */
  readonly network?: MediaNetwork | undefined;
}

/** The answer of `uploadMedia()`. */
export interface MediaUploadResult {
  readonly name: string;
  /** The ids of the files that the store did not have after the first step. At the end, the store has all of each file. */
  readonly files: readonly string[];
  /** The number of bytes of the chunks that got an answer of the store. A chunk with a lost answer does not count. */
  readonly sentBytes: number;
  /** The number of new tries after a failed call. */
  readonly retries: number;
  /** The owner token of the document. A later status or upload of the document needs it. */
  readonly token: string;
}

/** The kinds of the faults of an upload. */
export type MediaUploadErrorCode =
  /** The bytes of a file do not have the SHA-256 of its id. The store dropped them. */
  | "BAD_HASH"
  /** A step failed on each of its tries. The cause is the last error. */
  | "TOO_MANY_TRIES"
  /** The function `bytesOf` gave a wrong number of bytes for a range. */
  | "BAD_BYTES"
  /** A file of the device does not open. A person moved or changed it, or the browser has no permission for it. */
  | "NO_BYTES"
  /** Another tab or another call sends the upload with this name at this time. */
  | "BUSY"
  /** The journal has an open upload with this name and another owner token. Only the function `uploadKept()` gives this code. */
  | "OPEN_UPLOAD"
  /** The document of the store does not name a file of the upload. Another client replaced the document. */
  | "NO_FILE"
  /** The signal stopped the upload, and it had no reason. */
  | "ABORTED";

/** The error of an upload. It has a code, and the id of the file when the fault is in one file. */
export class MediaUploadError extends Error {
  readonly code: MediaUploadErrorCode;
  /** The id of the file of the fault, when the fault is in one file. */
  readonly id: string | undefined;
  override readonly name: string = "MediaUploadError";

  constructor(code: MediaUploadErrorCode, message: string, options: { readonly cause?: unknown; readonly id?: string | undefined } = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.code = code;
    this.id = options.id;
  }
}

/** The default most bytes of one chunk: 512 KiB. Its base64 text is in the default HTTP limit of a body, 1 MiB. */
export const DEFAULT_UPLOAD_CHUNK_BYTES: number = 512 * 1024;

/** The default wait before each new try: 250 ms that doubles up to 8 s, with a jitter that subtracts up to half. */
export const DEFAULT_UPLOAD_BACKOFF: Backoff = { base: 250, factor: 2, cap: 8000, jitter: { kind: "subtract", fraction: 0.5 } };

/** The longest wait for the network before a new try, in milliseconds: a host on this computer answers with no network. */
export const OFFLINE_WAIT_MS = 30_000;

/** The codes of a refusal that a new try does not change. */
const FINAL_CODES: ReadonlySet<string> = new Set([
  "NOT_OWNER",
  "BAD_DOCUMENT",
  "SIZE_CONFLICT",
  "NO_DOCUMENT",
  "NO_UPLOAD",
  "VALIDATION_ERROR",
  "BAD_REQUEST",
  "NOT_FOUND",
  "UNAUTHORIZED",
  "FORBIDDEN",
]);

function codeOf(error: unknown): unknown {
  return typeof error === "object" && error !== null ? (error as { readonly code?: unknown }).code : undefined;
}

/**
 * This function tells if a new try of a failed call can succeed. `BAD_CHUNK` gives true: the next try reads the ranges
 * of the store first. A final code of the store or of the protocol gives false, and so does an error with
 * `retryable: false`. Each other error gives true, for example a cut of the connection.
 */
export function isRetryableUploadError(error: unknown): boolean {
  const code = codeOf(error);
  if (code === "BAD_HASH") return false;
  if (code === "BAD_CHUNK") return true;
  if (typeof code === "string" && FINAL_CODES.has(code)) return false;
  return !(typeof error === "object" && error !== null && (error as { readonly retryable?: unknown }).retryable === false);
}

function requireCount(label: string, value: number, low: number, high: number): number {
  if (!Number.isSafeInteger(value) || value < low || value > high) throw new RangeError(`uploadMedia: ${label} is a safe integer from ${low} to ${high}, not ${String(value)}`);
  return value;
}

/**
 * This function uploads a media document and the bytes of each file that the store does not have. It gives the
 * missing files, the sent bytes and the count of new tries. It throws a `MediaUploadError` for a wrong SHA-256, and
 * the error of a call that a new try does not change.
 */
export async function uploadMedia(call: MediaCall, options: UploadMediaOptions): Promise<MediaUploadResult> {
  const attributes = { [MEDIA_ATTRIBUTES.uploadStart]: options.start ?? "put" };
  return observedMediaCall(
    "media.upload",
    attributes,
    () => runUpload(call, options, (bytes) => countUploadBytes(bytes, attributes)),
    (result) => ({ outcome: "ok", spanAttributes: { [MEDIA_ATTRIBUTES.bytes]: result.sentBytes, [MEDIA_ATTRIBUTES.uploadRetries]: result.retries } }),
    { histogram: "uploads", stopped: () => options.signal?.aborted === true },
  );
}

async function runUpload(call: MediaCall, options: UploadMediaOptions, onSent: (bytes: number) => void): Promise<MediaUploadResult> {
  const { name, document, bytesOf, signal, onProgress } = options;
  const chunkBytes = requireCount("chunkBytes", options.chunkBytes ?? DEFAULT_UPLOAD_CHUNK_BYTES, 1, MAX_READ_BYTES);
  const parallel = requireCount("parallel", options.parallel ?? 3, 1, Number.MAX_SAFE_INTEGER);
  const tries = requireCount("tries", options.tries ?? 5, 1, Number.MAX_SAFE_INTEGER);
  const backoff = options.backoff ?? DEFAULT_UPLOAD_BACKOFF;
  const clock = options.clock ?? realClock;
  const random = options.random ?? Math.random;
  const retryable = options.retryable ?? isRetryableUploadError;
  const network = options.network ?? browserNetwork();
  const start = options.start ?? "put";
  if (start === "status" && options.token === undefined) throw new RangeError("uploadMedia: the start `status` needs the token of the first upload");
  if (options.token !== undefined && !isOwnerToken(options.token)) throw new RangeError("uploadMedia: token has 22 to 128 characters of A-Z a-z 0-9 _ -");
  let token = options.token ?? createOwnerToken();

  let retries = 0;
  let sentBytes = 0;
  let complete = 0;
  /** The first fault of a file. The other files stop at their next step. */
  let fault: { readonly error: unknown } | undefined;

  const stopReason = (): unknown => signal?.reason ?? new MediaUploadError("ABORTED", `The signal stopped the upload of ${name}`);

  const stopIfDone = (): void => {
    if (signal?.aborted === true) throw stopReason();
    if (fault !== undefined) throw fault.error;
  };

  /** This function gives the result of the work, or throws at the instant of the stop. The work can go on, and its result goes away. */
  const orStop = async <T>(work: T | Promise<T>): Promise<T> => {
    if (signal === undefined) return work;
    let forget: () => void = () => undefined;
    const stop = new Promise<never>((_, reject) => {
      const onAbort = (): void => reject(stopReason());
      forget = () => signal.removeEventListener("abort", onAbort);
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    });
    try {
      return await Promise.race([work, stop]);
    } finally {
      forget();
    }
  };

  const send = (procedure: string, input: unknown): Promise<unknown> => orStop(call(["media", procedure], input, signal));

  /** This function waits for a time, or until the network is back when `forNetwork` is true. */
  const pause = (delay: number, forNetwork: boolean): Promise<void> =>
    new Promise<void>((resolve, reject) => {
      let forget: () => void = () => undefined;
      const end = (): void => {
        cancel();
        forget();
        signal?.removeEventListener("abort", onAbort);
      };
      const wake = (): void => {
        end();
        resolve();
      };
      const onAbort = (): void => {
        end();
        reject(stopReason());
      };
      const cancel = clock.after(delay, wake);
      signal?.addEventListener("abort", onAbort, { once: true });
      if (forNetwork && network !== undefined) {
        forget = network.onOnline(wake);
        // The network can come back between the check and the listener
        if (network.online()) wake();
      }
    });

  /** This function waits after a failed try. It gives false when the network was away: such a try does not count. */
  const waitAfter = async (tried: number): Promise<boolean> => {
    retries += 1;
    if (network !== undefined && !network.online()) {
      await pause(OFFLINE_WAIT_MS, true);
      return false;
    }
    await pause(backoffDelay(backoff, tried, random), false);
    return true;
  };

  /** This function tells if one more failed try is too many. A try with no network does not count. */
  const tooMany = (tried: number): boolean => tried >= tries && network?.online() !== false;

  /** This function gives the error of a failed call, or `undefined` when a new try can succeed. */
  const finalError = (error: unknown, id?: string): unknown => {
    // A stop of the signal or a fault of another file ends each step, with no new try.
    if (signal?.aborted === true || fault !== undefined || error instanceof MediaUploadError) return error;
    if (codeOf(error) === "BAD_HASH") {
      return new MediaUploadError("BAD_HASH", `The bytes of the file ${id ?? "?"} do not have the SHA-256 of its id. The store dropped them.`, { cause: error, id });
    }
    return retryable(error) ? undefined : error;
  };

  /** This function makes a call with new tries after a backoff. */
  const withTries = async <T>(step: () => Promise<T>): Promise<T> => {
    let tried = 1;
    for (;;) {
      stopIfDone();
      try {
        return await step();
      } catch (error) {
        const final = finalError(error);
        if (final !== undefined) throw final;
        if (tooMany(tried)) throw new MediaUploadError("TOO_MANY_TRIES", `A call of the upload of ${name} failed ${tried} times`, { cause: error });
        if (await waitAfter(tried)) tried += 1;
      }
    }
  };

  const status = (): Promise<MediaStatusOutput> => withTries(async () => statusAnswer(await send("status", { name, token })));

  const put = async (value: MediaDocument): Promise<MediaPutOutput> => {
    const answer = await withTries(async () => putAnswer(await send("put", { name, document: value, token })));
    // A store without owners gives no token. Then the calls send the token of the helper, and the store ignores it.
    token = answer.token ?? token;
    return answer;
  };

  let first: MediaStatusOutput | undefined;
  let missing: string[];
  if (start === "put") {
    missing = [...(await put(document)).missing];
    // A stopped upload tells nothing to the host: the host can have removed its record of the upload
    stopIfDone();
    await options.onStored?.(token);
  } else {
    first = await status();
    // The document of the store can be newer. Its other files come from another upload.
    missing = first.missing.filter((id) => document.$media[id] !== undefined);
  }
  if (missing.length === 0) return { name, files: missing, sentBytes, retries, token };

  first ??= await status();
  const files = new Map(first.files.map((file) => [file.id, file]));

  /**
   * The store forgets an upload with no write for a long time, but it keeps the document. This put makes the store wait
   * for the bytes again. It sends the document of the store, so it changes no newer document. One put does it for all files.
   * An upload of each start can come to this point, for example after a long sleep of the device.
   */
  let renewed: Promise<unknown> | undefined;
  const renew = (): Promise<unknown> => (renewed ??= status().then((now) => put(now.document as MediaDocument)));

  const progress = (id: string, size: number, received: number, state: "partial" | "complete"): void => {
    if (state === "complete") complete += 1;
    onProgress?.({ id, size, received, state, files: missing.length, complete });
  };

  /** This function sends the missing ranges of one file until the store has all of it. */
  const sendFile = async (id: string): Promise<void> => {
    let file = files.get(id);
    let failures = 0;
    let stalls = 0;
    let asked = false;
    for (;;) {
      if (file === undefined) throw new MediaUploadError("NO_FILE", `The document ${name} of the store does not name the file ${id}`, { id });
      if (file.state === "complete") return progress(id, file.size, file.size, "complete");
      const size = file.size;
      try {
        for (const range of planChunks(size, chunkBytes, file.ranges)) {
          stopIfDone();
          const bytes = await orStop(bytesOf(id, range));
          if (bytes.length !== range.end - range.start) {
            throw new MediaUploadError("BAD_BYTES", `bytesOf gave ${bytes.length} bytes of the file ${id} for the range ${range.start} to ${range.end}`, { id });
          }
          const answer = chunkAnswer(await send("chunk", { id, offset: range.start, base64: encodeBase64(bytes), token }));
          sentBytes += bytes.length;
          onSent(bytes.length);
          failures = 0;
          progress(id, size, answer.received, answer.state);
          if (answer.state === "complete") return;
        }
        // Each planned chunk went, but a part went from the store. The status gives the ranges again.
        stalls += 1;
        if (stalls >= tries) throw new MediaUploadError("TOO_MANY_TRIES", `The store did not keep all the bytes of the file ${id} after ${stalls} rounds`, { id });
      } catch (error) {
        if (!asked && codeOf(error) === "NOT_OWNER") {
          asked = true;
          await renew();
        } else {
          const final = finalError(error, id);
          if (final !== undefined) throw final;
          if (tooMany(failures + 1)) throw new MediaUploadError("TOO_MANY_TRIES", `A chunk of the file ${id} failed ${failures + 1} times`, { cause: error, id });
          if (await waitAfter(failures + 1)) failures += 1;
        }
      }
      file = (await status()).files.find((entry) => entry.id === id);
    }
  };

  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < missing.length) {
      const id = missing[next]!;
      next += 1;
      try {
        await sendFile(id);
      } catch (error) {
        fault ??= { error };
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(parallel, missing.length) }, worker));
  if (fault !== undefined) throw fault.error;
  return { name, files: missing, sentBytes, retries, token };
}
