/**
 * A persistence of a collection in memory for the tests, for the two versions of SignalDB. SignalDB 1
 * takes an adapter with `register`, `load` and `save`. SignalDB 2 takes an adapter with one method for each
 * operation (`createStorageAdapter`).
 */

import * as core from "@signaldb/core";

/** The parts of a persistence that a test controls. */
export interface TestPersistence<T> {
  /** The items of the persistence, at each read */
  load(): Promise<T[]>;
  /** The time of each save */
  save?(): Promise<void>;
  /** The items that the collection saved, when the test needs them */
  saved?: Map<string, T>;
}

/** True when the tests run on SignalDB 2. */
export const SECOND = "createStorageAdapter" in core;

/** The adapter of a persistence, in the form of the version of SignalDB. */
export function persistenceOf<T extends { id: string }>({ load, save = async () => undefined, saved = new Map<string, T>() }: TestPersistence<T>): core.PersistenceAdapter<T, string> {
  const put = async (items: readonly T[]): Promise<void> => {
    await save();
    for (const item of items) saved.set(item.id, { ...item });
  };
  const remove = async (items: readonly T[]): Promise<void> => {
    await save();
    for (const item of items) saved.delete(item.id);
  };
  if (!SECOND) {
    return {
      register: async () => undefined,
      load: async () => ({ items: await load() }),
      save: async (_items, changes) => {
        await put([...changes.added, ...changes.modified]);
        await remove(changes.removed);
      },
    };
  }
  const nothing = async (): Promise<void> => undefined;
  return {
    setup: nothing,
    teardown: nothing,
    readAll: load,
    readIds: async (ids: readonly string[]) => ids.flatMap((id) => saved.get(id) ?? []),
    createIndex: nothing,
    dropIndex: nothing,
    readIndex: async () => new Map(),
    insert: put,
    replace: put,
    remove,
    removeAll: async () => saved.clear(),
  } as unknown as core.PersistenceAdapter<T, string>;
}
