/** The locks that a step of a migration takes in each store that this package has an adapter for, as data. */

import type { CapabilityId } from "../contract/capabilities.js";

/** One lock of a step: the part of the store that it holds, and the calls of other programs that wait for it. */
export interface StepLock {
  readonly scope: "store" | "container";
  readonly stops: "writes" | "reads-and-writes";
  /** The reason and the time of the lock, for a person. */
  readonly how: string;
}

/** The lock of each capability of a store. A capability with no line takes no lock that stops a different program. */
export type LockTable = Readonly<Partial<Record<CapabilityId, StepLock>>>;

/** The one lock of a SQLite file. */
const FILE_LOCK: StepLock = { scope: "store", stops: "writes", how: "One transaction locks the file until the end of the step. Each other writer waits, and a reader does not wait." };

/** The lock of an index of MongoDB. */
const INDEX_LOCK: StepLock = { scope: "container", stops: "reads-and-writes", how: "MongoDB locks the collection at the start and at the end of the build of a unique index, and when an index goes. The time between them has no lock." };

/**
 * The locks of each kind of store, by its `system`. A store that is not in the table has steps with `locks: null`: no
 * program knows them. A host gives a table of its own to `planMigration`.
 */
export const STORE_LOCKS: Readonly<Record<string, LockTable>> = {
  memory: {},
  // Each step writes the records of the catalog in one transaction, so each step has the lock of the file.
  sqlite: { commit: FILE_LOCK },
  mongodb: { "define-key": INDEX_LOCK, "define-link": INDEX_LOCK, "define-type": INDEX_LOCK, "define-drop": INDEX_LOCK },
};
