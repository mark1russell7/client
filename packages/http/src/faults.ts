/**
 * The parts of the errors that the files of this package share. `errors.ts` has the class `HttpError`, and it imports nothing.
 */

import { InvocationError, type ProcedurePath } from "@procedures/client";

/** This function sets the cause of an error whose constructor takes no cause. */
export function withCause<E extends Error>(error: E, cause: unknown): E {
  return Object.defineProperty(error, "cause", { value: cause, configurable: true, writable: true });
}

/** This function gives the `VALIDATION_ERROR` error of an input that the schema cannot refuse. */
export function inputError(path: ProcedurePath, message: string): InvocationError {
  return new InvocationError("VALIDATION_ERROR", `${path.join(".")}: ${message}`, path);
}

/**
 * This function gives the time of a `retry-after` header in milliseconds: a count of seconds, or the time until an HTTP date. A date
 * in the past gives 0. Another text gives undefined.
 */
export function retryAfterMsOf(value: string | undefined, now: number = Date.now()): number | undefined {
  const text = value?.trim() ?? "";
  if (/^[0-9]+$/.test(text)) return Number(text) * 1000;
  // An HTTP date starts with the name of a day. Date.parse also reads other texts
  const at = /^[a-z]{3,9},? /i.test(text) ? Date.parse(text) : NaN;
  return Number.isNaN(at) ? undefined : Math.max(0, at - now);
}

/**
 * This function gives the result of a promise, or it throws the reason of the signal when the signal aborts first. The work of the
 * promise goes on: the caller stops it when it can. Without a signal, the function gives the promise.
 */
export async function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T> {
  if (signal === undefined) return promise;
  let onAbort = (): void => undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([promise, aborted]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
