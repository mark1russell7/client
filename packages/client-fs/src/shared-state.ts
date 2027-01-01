/**
 * The state that all copies of this package in a process share.
 *
 * A process can load this package two times, for example at two versions, or in a bundle and from
 * `node_modules`. A lock in a variable of a module is then two locks, and two calls start together.
 * So each lock has a place on `globalThis` under one symbol of the global symbol registry.
 *
 * The first use makes a lock: an import of the package changes nothing. The number at the end of the
 * symbol is the version of the shapes in `SharedState`. A change of a shape needs a new number.
 */

import type { AsyncLocalStorage } from "node:async_hooks";
import type { RunningEdit } from "./files/edit.js";
import type { KeyedLock } from "./files/lock.js";
import type { Hold, HoldLock } from "./root-hold.js";

/** The state of the process: each lock of this package, and the hold of the current call. */
interface SharedState {
  /** The lock of the roots. */
  roots: HoldLock;
  /** The hold of the current call, through its async work. */
  hold: AsyncLocalStorage<Hold>;
  /** The keys of `withLock()`. */
  keys: KeyedLock;
  /** The paths of `editFile()`. */
  paths: KeyedLock;
  /** The edits whose transforms run now, from the first one to the last one, through their async work. */
  edits: AsyncLocalStorage<readonly RunningEdit[]>;
}

/** The place of the state on `globalThis`. */
const PLACE = Symbol.for("@procedures/fs/shared-state/1");

/** This function gives a part of the state of the process. `make` gives it at the first use. */
export function sharedState<Name extends keyof SharedState>(name: Name, make: () => SharedState[Name]): SharedState[Name] {
  const holder = globalThis as { [PLACE]?: Partial<SharedState> };
  const state = (holder[PLACE] ??= {});
  return (state[name] ??= make()) as SharedState[Name];
}
