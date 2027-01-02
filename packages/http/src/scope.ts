/**
 * The time limits and the stop of one call (roadmap R38).
 *
 * A call stops at the first of these events:
 * - the signal of the call aborts (`ctx.signal`): the caller went away, or the server stops;
 * - the deadline of the call passes (`ctx.capability.deadline`);
 * - the time of the input passes (`timeoutMs`);
 * - a stream gets no data for the idle time of the input (`idleTimeoutMs`).
 *
 * The earliest event wins. The stop aborts the request, and the call fails with `TIMEOUT` or
 * `ABORTED`.
 */

import { realClock, type Cancel, type Clock } from "@mark1russell7/algebra/clock";
import { InvocationError, type ProcedurePath } from "@procedures/client";
import { withCause } from "./faults.js";

/** The cause of a stop. */
export type StopReason = "timeout" | "idle" | "deadline" | "aborted";

/** The parts of the context of a handler that a scope reads. */
export interface ScopeContext {
  readonly signal?: AbortSignal | undefined;
  readonly capability?: { readonly deadline?: number | undefined } | undefined;
}

/** The time limits of a scope, in milliseconds. */
export interface ScopeLimits {
  /** The time of the whole call. */
  readonly timeoutMs?: number | undefined;
  /** The longest time without data. */
  readonly idleTimeoutMs?: number | undefined;
}

/** The stop of one call: one abort signal for the request, and the error of the stop. */
export class CallScope {
  readonly path: ProcedurePath;
  readonly limits: ScopeLimits;

  readonly #controller = new AbortController();
  readonly #clock: Clock;
  readonly #timers: Cancel[] = [];
  readonly #parent: AbortSignal | undefined;
  readonly #onAbort = (): void => this.stop("aborted");
  #idle: Cancel | undefined;
  #reason: StopReason | undefined;
  /** The time of the first stop that a timer gives, on the clock of the scope. */
  #endsAt = Infinity;
  #idleEndsAt = Infinity;

  /** The clock gives the timers. A test gives a fake clock. */
  constructor(
    path: ProcedurePath,
    context: ScopeContext,
    limits: ScopeLimits = {},
    clock: Clock = realClock,
  ) {
    this.path = path;
    this.limits = limits;
    this.#clock = clock;
    this.#parent = context.signal;
    if (this.#parent?.aborted) {
      this.stop("aborted");
      return;
    }
    this.#parent?.addEventListener("abort", this.#onAbort, { once: true });
    if (limits.timeoutMs !== undefined) this.#later(limits.timeoutMs, () => this.stop("timeout"));
    const deadline = context.capability?.deadline;
    // A deadline is an instant of the wall clock
    if (deadline !== undefined) this.#later(Math.max(0, deadline - Date.now()), () => this.stop("deadline"));
    this.touch();
  }

  #later(ms: number, stop: () => void): void {
    this.#endsAt = Math.min(this.#endsAt, this.#clock.now() + ms);
    this.#timers.push(this.#clock.after(ms, stop));
  }

  /** The time until the next stop of a timer, in milliseconds. It is `Infinity` for a call with no time limit. */
  get remainingMs(): number {
    return Math.max(0, Math.min(this.#endsAt, this.#idleEndsAt) - this.#clock.now());
  }

  /** The signal that aborts the request at the stop. */
  get signal(): AbortSignal {
    return this.#controller.signal;
  }

  /** The cause of the stop, or undefined while the call runs. */
  get reason(): StopReason | undefined {
    return this.#reason;
  }

  /** This function stops the call. The first cause wins. */
  stop(reason: StopReason): void {
    if (this.#reason !== undefined) return;
    this.#reason = reason;
    this.#clearIdle();
    this.#controller.abort(this.error());
  }

  /** This function starts the idle time again: data arrived. */
  touch(): void {
    const idle = this.limits.idleTimeoutMs;
    if (idle === undefined || this.#reason !== undefined) return;
    this.#clearIdle();
    this.#idleEndsAt = this.#clock.now() + idle;
    this.#idle = this.#clock.after(idle, () => this.stop("idle"));
  }

  /** This function holds the idle time while the reader of a stream has an item and reads no data. */
  pause(): void {
    this.#clearIdle();
  }

  #clearIdle(): void {
    this.#idle?.();
    this.#idle = undefined;
    this.#idleEndsAt = Infinity;
  }

  /** The error of the stop. Before a stop, an `ABORTED` error. The cause of an `ABORTED` error is the reason of the signal of the caller. */
  error(): InvocationError {
    // path-check: the name of the procedure in the error messages.
    const key = this.path.join(".");
    switch (this.#reason) {
      case "timeout":
        return new InvocationError("TIMEOUT", `${key}: the call took more than ${this.limits.timeoutMs} ms (timeoutMs)`, this.path);
      case "idle":
        return new InvocationError("TIMEOUT", `${key}: no data arrived in ${this.limits.idleTimeoutMs} ms (idleTimeoutMs)`, this.path);
      case "deadline":
        return new InvocationError("TIMEOUT", `${key}: the deadline of the call passed`, this.path);
      default: {
        const aborted = new InvocationError("ABORTED", `${key}: the caller aborted the call`, this.path);
        return this.#parent?.aborted === true ? withCause(aborted, this.#parent.reason) : aborted;
      }
    }
  }

  /** The error to throw for a failure: the error of the stop after a stop, or the failure. */
  translate(error: unknown): unknown {
    return this.#reason !== undefined ? this.error() : error;
  }

  /** This function removes the timers and the listener. */
  dispose(): void {
    for (const cancel of this.#timers) cancel();
    this.#timers.length = 0;
    this.#clearIdle();
    this.#parent?.removeEventListener("abort", this.#onAbort);
  }
}
