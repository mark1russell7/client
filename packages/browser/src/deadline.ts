/**
 * The one time limit of this package, with the signal of the caller and a clock as an input.
 *
 * The rule of a limit is the rule of `@procedures/shell`: 0 and `Infinity` mean no limit, and a negative number and `NaN` are an
 * error. A limit can be longer than the longest delay of a timer of Node.js, because the clock waits in steps.
 */

import { realClock, type Clock } from "@mark1russell7/algebra/clock";
import { timeLimitFault } from "@procedures/shell/command";
import { BrowserError, cancelledError } from "./errors.js";

/** The limits of one piece of work. */
export interface Limits {
  /** The time limit, in milliseconds. 0 and `Infinity` mean no limit. */
  readonly timeout: number;
  /** The signal of the caller. */
  readonly signal?: AbortSignal | undefined;
  /** The clock of the limit (default: the real clock). */
  readonly clock?: Clock | undefined;
  /** The text of the error at the limit. */
  readonly late: string;
}

/** The end of one piece of work: a signal that aborts at the limit and after a cancel. */
export interface Deadline {
  /** The signal. Its reason is a `BrowserError` with the code `TIMEOUT` or `CANCELLED`. */
  readonly signal: AbortSignal;
  /** This function stops the timer, and leaves the signal of the caller. */
  stop(): void;
}

/** This function throws when a time is not a time limit. */
export function checkTimeout(timeout: number | undefined): void {
  const fault = timeLimitFault("timeout", timeout);
  if (fault !== undefined) throw new RangeError(fault);
}

/** This function starts the limit of one piece of work. Call `stop` at the end of the work. */
export function startDeadline({ timeout, signal, clock = realClock, late }: Limits): Deadline {
  const end = new AbortController();
  const cancel = (): void => end.abort(cancelledError(signal));
  if (signal?.aborted === true) cancel();
  else signal?.addEventListener("abort", cancel, { once: true });
  const stopTimer = timeout === 0 || timeout === Infinity ? undefined : clock.after(timeout, () => end.abort(new BrowserError("TIMEOUT", late)));
  return {
    signal: end.signal,
    stop: () => {
      stopTimer?.();
      signal?.removeEventListener("abort", cancel);
    },
  };
}

/**
 * This function starts `start`, gives its value, and throws at the limit or after a cancel. It does not wait for the end of `start`
 * then. When the signal aborted before, `start` does not start.
 */
export async function withDeadline<T>(limits: Limits, start: () => Promise<T>): Promise<T> {
  const deadline = startDeadline(limits);
  const { signal } = deadline;
  try {
    signal.throwIfAborted();
    const ended = new Promise<never>((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true }));
    return await Promise.race([start(), ended]);
  } finally {
    deadline.stop();
  }
}
