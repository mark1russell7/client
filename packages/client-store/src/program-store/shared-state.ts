/**
 * The state that all copies of this package in a process share.
 *
 * A process can load this package two times, for example at two versions. A map in a variable of a
 * module is then two maps, and the second copy does not see the store that the first copy attached.
 * So each map has a place on `globalThis` under one symbol of the global symbol registry.
 *
 * The first use makes a map: an import of the package changes nothing. The number at the end of the
 * symbol is the version of the shapes in `SharedState`. A change of a shape needs a new number.
 */

import type { ProgramStore } from "./types.js";

/** What a registry knows about a program of its store: the version, and the program at that version. */
export interface KnownProgram {
  /** The version of the record that the registry loaded or wrote. A store with no versions gives none. */
  readonly version: string | undefined;
  /** The program of the registry at that time, as JSON data. */
  readonly content: unknown;
}

/** The state of the process. */
interface SharedState {
  /** The program store of each registry. */
  stores: WeakMap<object, ProgramStore>;
  /** The programs that a registry loaded from a store or wrote to it: registry, store, key. */
  known: WeakMap<object, WeakMap<ProgramStore, Map<string, KnownProgram>>>;
}

/** The place of the state on `globalThis`. */
const PLACE = Symbol.for("@procedures/store/shared-state/1");

/** This function gives the state of the process. The first call makes it. */
function sharedState(): SharedState {
  const holder = globalThis as { [PLACE]?: SharedState };
  return (holder[PLACE] ??= { stores: new WeakMap(), known: new WeakMap() });
}

/** This function gives the map from a registry to its program store. */
export function attachedStores(): WeakMap<object, ProgramStore> {
  return sharedState().stores;
}

/** This function gives what a registry knows about the programs of a store, by the key of the program. */
export function knownPrograms(registry: object, store: ProgramStore): Map<string, KnownProgram> {
  const { known } = sharedState();
  let stores = known.get(registry);
  if (stores === undefined) known.set(registry, (stores = new WeakMap()));
  let programs = stores.get(store);
  if (programs === undefined) stores.set(store, (programs = new Map()));
  return programs;
}
