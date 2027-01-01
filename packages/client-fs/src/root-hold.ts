/**
 * The hold of the roots: it ties the use of a path to the check of the path.
 *
 * `inRoot()` reads the links of a path, and the operation reads them again. The hold keeps the
 * links of a root the same between the two reads, for the calls of one process:
 * - A call that cannot make a link takes a shared hold. Shared holds start together.
 * - A call that can make a link takes the exclusive hold, and starts alone in its root. These calls
 *   are `fs.move`, `fs.copy`, `archive.extract`, and each confined procedure that writes files or
 *   starts a process (`rootHoldOf()` of `confine.ts`).
 * - The calls of one root get the hold in the order that they came. So a series of shared holds does
 *   not stop an exclusive hold for a long time.
 * - A call holds from the check of its paths to the end of its operation. `fs.read`, `fs.read.json`
 *   and `fs.hash` hold until the file is open, because an open file stays the same file. A stream
 *   holds until its handler gives the stream. `fs.watch` opens its watcher in the hold.
 * - A nested call starts in the hold of its caller.
 *
 * A hold has the places that it covers: the real path of its root, and each link that the path of the
 * root goes through. Two holds have an effect on each other only when a place of one is in a place of
 * the other. So a call in one folder does not wait for a call in another folder.
 *
 * Each wait has a time limit, and it ends at the signal of the call. The hold covers only the calls
 * of this process. All copies of this package in the process share the lock (`shared-state.ts`).
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { isInside } from "@mark1russell7/files";
import { InvocationError, pathToKey, type ProcedurePath } from "@procedures/client";
import { startHoldWait, type HoldWaitEnd } from "./hold-telemetry.js";
import { sharedState } from "./shared-state.js";
import { stopError } from "./stop.js";

/** The mode of a hold: `shared` for a call that cannot make a link, `exclusive` for a call that can. */
export type RootHoldMode = "shared" | "exclusive";

/**
 * The longest wait for a hold when the caller gives no limit: 60,000 milliseconds. The number is a
 * choice and not the result of a measurement.
 */
export const DEFAULT_ROOT_WAIT_MS = 60_000;

/** The longest time of a timer of Node.js, in milliseconds. */
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** The options of the wait for a hold. */
export interface HoldWaitOptions {
  /** The abort of this signal ends the wait. It does not end the work. */
  readonly signal?: AbortSignal | undefined;
  /** The longest wait in milliseconds. The default is `DEFAULT_ROOT_WAIT_MS`. With 0, the call does not wait. */
  readonly waitMs?: number | undefined;
  /** The procedure of the call, for the errors. */
  readonly procedure?: ProcedurePath | undefined;
}

/** The options of `holdRoots()`. */
export interface HoldOptions extends HoldWaitOptions {
  /** The absolute real paths that the hold covers. Without them, the hold covers each path of the process. */
  readonly places?: readonly string[] | undefined;
}

/** The hold of one call. */
export interface Hold {
  readonly mode: RootHoldMode;
  readonly places: readonly string[] | undefined;
  /** The hold of the caller of a nested call. */
  readonly outer: Hold | undefined;
  /** This flag is false after the end of the hold, so work that the call left behind and that starts later has no hold. */
  active: boolean;
  /**
   * The count of the calls in the hold: the call itself and each nested call that it covers. At 0, the hold
   * ends. So a nested call that ends after its caller keeps the hold. A hold of an older copy of this package
   * has no count, and it ends with its own call.
   */
  users?: number;
}

/** A call that waits for its hold. */
interface Waiter {
  readonly hold: Hold;
  readonly grant: () => void;
}

/** This function tells if two holds cover a common path. */
function isRelated(left: Hold, right: Hold): boolean {
  const { places: a } = left;
  const { places: b } = right;
  if (a === undefined || b === undefined) return true;
  return a.some((one) => b.some((other) => isInside(one, other) || isInside(other, one)));
}

/** This function tells if two holds cannot be active together. */
function isConflict(left: Hold, right: Hold): boolean {
  return (left.mode === "exclusive" || right.mode === "exclusive") && isRelated(left, right);
}

/** This function tells if each place of `inner` is in a place of `outer`. */
function covers(outer: Hold, inner: Hold): boolean {
  const { places } = outer;
  if (places === undefined) return true;
  return inner.places !== undefined && inner.places.every((place) => places.some((folder) => isInside(folder, place)));
}

/** This function gives the active holds of the callers of a hold, the nearest first. */
function callersOf(hold: Hold): Hold[] {
  const callers: Hold[] = [];
  for (let outer = hold.outer; outer !== undefined; outer = outer.outer) if (outer.active) callers.push(outer);
  return callers;
}

/** The lock of the roots of one process. */
export class HoldLock {
  private readonly held = new Set<Hold>();
  private waiters: Waiter[] = [];

  /** The number of the calls that wait. A test uses it to know that a call waits. */
  get waiting(): number {
    return this.waiters.length;
  }

  /**
   * This method tells if a hold can start now. A hold of a caller is not an obstacle. A waiter that
   * waits for such a caller is not an obstacle either, because the caller ends after this call.
   */
  private canStart(hold: Hold, before: readonly Waiter[]): boolean {
    const callers = callersOf(hold);
    for (const other of this.held) if (!callers.includes(other) && isConflict(other, hold)) return false;
    return !before.some((waiter) => isConflict(waiter.hold, hold) && !callers.some((caller) => isConflict(caller, waiter.hold)));
  }

  /** This method starts a hold when no other hold is in its way. */
  tryStart(hold: Hold): boolean {
    if (!this.canStart(hold, this.waiters)) return false;
    this.held.add(hold);
    return true;
  }

  /** This method puts a hold behind the other waiters. The result removes it from the waiters. */
  wait(hold: Hold, grant: () => void): () => void {
    const waiter: Waiter = { hold, grant };
    this.waiters.push(waiter);
    return () => {
      this.waiters = this.waiters.filter((other) => other !== waiter);
      // This waiter was possibly the only obstacle of a waiter behind it
      this.startWaiters();
    };
  }

  /** This method ends a hold and starts each waiter that has no more obstacle, in order. */
  end(hold: Hold): void {
    this.held.delete(hold);
    this.startWaiters();
  }

  private startWaiters(): void {
    const still: Waiter[] = [];
    for (const waiter of this.waiters) {
      if (this.canStart(waiter.hold, still)) {
        this.held.add(waiter.hold);
        waiter.grant();
      } else {
        still.push(waiter);
      }
    }
    this.waiters = still;
  }
}

/** This function waits until the hold starts. It throws at the time limit and at the abort of the signal. */
async function startHold(lock: HoldLock, hold: Hold, options: HoldOptions): Promise<void> {
  const { signal, waitMs = DEFAULT_ROOT_WAIT_MS, procedure = [] } = options;
  if (!(waitMs >= 0)) throw new RangeError("The longest wait for a root must be 0 or a larger number of milliseconds");
  const end = startHoldWait(hold.mode);
  if (signal?.aborted === true) {
    end("aborted", false);
    throw stopError(signal, procedure);
  }
  if (lock.tryStart(hold)) {
    end("held", false);
    return;
  }
  const timeout = (): InvocationError => {
    const start = procedure.length === 0 ? "" : `${pathToKey(procedure)}: `;
    return new InvocationError("TIMEOUT", `${start}the time limit of ${String(waitMs)} ms stopped the wait for the root, because another call holds it`, procedure);
  };
  if (waitMs === 0) {
    end("timeout", false);
    throw timeout();
  }
  await new Promise<void>((resolve, reject) => {
    const settle = (outcome: HoldWaitEnd, finish: () => void): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      end(outcome, true);
      finish();
    };
    const leave = lock.wait(hold, () => settle("held", resolve));
    const onAbort = (): void => {
      leave();
      settle("aborted", () => reject(stopError(signal!, procedure)));
    };
    const onLimit = (): void => {
      leave();
      settle("timeout", () => reject(timeout()));
    };
    const timer = setTimeout(onLimit, Math.min(waitMs, LONGEST_TIMER_MS));
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

/** This function starts `work` as one of the users of a hold. The last user ends the hold. */
async function asUser<T>(lock: HoldLock, hold: Hold, work: () => T | PromiseLike<T>): Promise<T> {
  if (hold.users === undefined) return await work();
  hold.users += 1;
  try {
    return await work();
  } finally {
    hold.users -= 1;
    if (hold.users === 0) {
      hold.active = false;
      lock.end(hold);
    }
  }
}

/**
 * This function starts `work` in a hold of the roots, and ends the hold when the work ends, also
 * when it throws. The hold also stays until each nested call that it covers ends. The hold covers `options.places`, or each path of the process.
 *
 * A call in the hold of its caller starts at once when the hold of the caller covers its places: an
 * exclusive hold covers both modes, and a shared hold covers a shared one. A call in a shared hold
 * that asks for the exclusive hold of the same places gets an error, because a hold cannot change its
 * mode.
 *
 * The wait gives an `InvocationError`: `TIMEOUT` at the time limit, and `ABORTED` at an abort.
 */
export async function holdRoots<T>(mode: RootHoldMode, work: () => T | PromiseLike<T>, options: HoldOptions = {}): Promise<T> {
  const current = sharedState("hold", () => new AsyncLocalStorage<Hold>());
  const hold: Hold = { mode, places: options.places, outer: current.getStore(), active: true, users: 0 };
  const callers = callersOf(hold);
  const lock = sharedState("roots", () => new HoldLock());
  const around = callers.find((outer) => (outer.mode === "exclusive" || mode === "shared") && covers(outer, hold));
  if (around !== undefined) return await asUser(lock, around, work);
  if (mode === "exclusive" && callers.some((outer) => outer.mode === "shared" && isRelated(outer, hold))) {
    throw new Error("A call in a shared hold of the roots cannot start a call that needs the exclusive hold");
  }
  await startHold(lock, hold, options);
  return await asUser(lock, hold, () => current.run(hold, work));
}
