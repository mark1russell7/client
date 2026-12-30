/**
 * The stop of a call: each file procedure ends when the signal of its call aborts.
 *
 * - The caller gets its answer at the abort, also when an operation of the system gives no answer, for
 *   example on a network share that is not there.
 * - An operation that the system started cannot stop. The work of the call then ends at its next step,
 *   and no new step starts. The call keeps its hold of the root until that end.
 */

import { InvocationError, pathToKey, type ProcedurePath } from "@procedures/client";

/** The part of the context of a call that a file procedure uses. */
export interface StopContext {
  readonly signal?: AbortSignal | undefined;
}

/**
 * This function gives the error of a stopped call. An abort gives the code `ABORTED`. A signal that
 * stopped at a time limit has a reason with the name `TimeoutError`, and it gives the code `TIMEOUT`.
 */
export function stopError(signal: AbortSignal, procedure: ProcedurePath): InvocationError {
  const start = procedure.length === 0 ? "" : `${pathToKey(procedure)}: `;
  return (signal.reason as { name?: unknown } | undefined)?.name === "TimeoutError"
    ? new InvocationError("TIMEOUT", `${start}the time limit of the call stopped it`, procedure)
    : new InvocationError("ABORTED", `${start}an abort stopped it`, procedure);
}

/** This function throws the error of a stopped call when the signal has stopped. A long work uses it before each step. */
export function throwIfStopped(signal: AbortSignal | undefined, procedure: ProcedurePath): void {
  if (signal?.aborted === true) throw stopError(signal, procedure);
}

/**
 * This function starts `work` and gives its result, or the error of a stopped call at the abort of
 * the signal. With a signal that has already stopped, it does not start `work`.
 */
export async function endAtStop<T>(signal: AbortSignal | undefined, procedure: ProcedurePath, work: () => Promise<T>): Promise<T> {
  if (signal === undefined) return work();
  throwIfStopped(signal, procedure);
  let onAbort!: () => void;
  const stop = new Promise<never>((_resolve, reject) => {
    onAbort = () => reject(stopError(signal, procedure));
    signal.addEventListener("abort", onAbort, { once: true });
  });
  try {
    // `race` takes the end of `work` also after a stop, so a late error has a handler
    return await Promise.race([work(), stop]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}
