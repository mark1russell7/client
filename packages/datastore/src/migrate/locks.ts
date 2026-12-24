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

/** This function gives a lock of one table that also stops its readers. */
const tableLock = (how: string): StepLock => ({ scope: "container", stops: "reads-and-writes", how });

const EXCLUSIVE = "Postgres locks the table until the end of the step, and its readers wait too.";
const POSTGRES_ALTER = tableLock(EXCLUSIVE);
const POSTGRES_BUILD: StepLock = { scope: "container", stops: "writes", how: "Postgres stops the writes of the table until the end of the step, and it reads each row for the index." };

const POSTGRES_LOCKS: LockTable = {
  "define-field": POSTGRES_ALTER,
  "define-type": tableLock(`${EXCLUSIVE} A new type writes each row again.`),
  "define-key": POSTGRES_BUILD,
  "define-link": tableLock(`${EXCLUSIVE} The new key reads each row, and the writes of the second table wait.`),
  "define-drop": POSTGRES_ALTER,
  "feature-check": POSTGRES_ALTER,
  "feature-generated": tableLock(`${EXCLUSIVE} A new value writes each row again.`),
  "feature-index": POSTGRES_BUILD,
  "feature-partial-index": POSTGRES_BUILD,
};

const OPEN_WORK = "Each definition waits for the open transactions of its table, and new reads and writes wait behind it. It commits at once, and it has no rollback.";
const MYSQL_ALTER = tableLock(OPEN_WORK);

/** The locks of MySQL and of MariaDB. The two products have one lock of the definitions of a table. */
const MYSQL_LOCKS: LockTable = {
  "define-field": MYSQL_ALTER,
  "define-type": tableLock(`${OPEN_WORK} The step copies each value to a new column, and the writes of the rows wait for the copy.`),
  "define-key": MYSQL_ALTER,
  "define-link": tableLock(`${OPEN_WORK} The new key reads each row, and the writes of the table wait for it.`),
  "define-drop": MYSQL_ALTER,
  "feature-check": MYSQL_ALTER,
  "feature-generated": MYSQL_ALTER,
  "feature-index": MYSQL_ALTER,
};

/** The lock of DuckDB. One process has the file, and its adapters write one after the other. */
const QUEUE_LOCK: StepLock = { scope: "store", stops: "writes", how: "The adapters of one instance write one after the other, so each writer waits until the end of the step. A reader does not wait." };

/**
 * The locks of each kind of store, by its `system`. A store that is not in the table has steps with `locks: null`: no
 * program knows them. A host gives a table of its own to `planMigration`.
 */
export const STORE_LOCKS: Readonly<Record<string, LockTable>> = {
  memory: {},
  // Each step writes the records of the catalog in one transaction, so each step has the lock of the file.
  sqlite: { commit: FILE_LOCK },
  mongodb: { "define-key": INDEX_LOCK, "define-link": INDEX_LOCK, "define-type": INDEX_LOCK, "define-drop": INDEX_LOCK },
  // A rename writes one record of the catalog, so it has no line. It stops only a different change of the definitions.
  postgresql: POSTGRES_LOCKS,
  mysql: MYSQL_LOCKS,
  mariadb: MYSQL_LOCKS,
  duckdb: { commit: QUEUE_LOCK },
};
