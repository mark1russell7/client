/**
 * The entry `@procedures/datastore/sqlite-file`: a SQLite file as a full store of a host, with its tables, keys, documents and files.
 * It operates in Node.js only.
 *
 * - The tables and the keys are those of the entry `@procedures/datastore/sqlite`. A document is the JSON value of a key.
 * - The files are in the folder `<file>.files` next to the file. A read makes no folder, and the first file makes it.
 * - `testSqliteFile` tells in one reason of `@procedures/datastore/faults` if a file is good for a host. It writes nothing.
 * - `withSqliteFile` opens a file with its catalog, does one work and closes the file. A host with many stores has no file open between two calls.
 * - The file can be of a different program. So the entry keeps its journal mode, and it refuses a table of that program (`foreign`).
 * - A wait for a lock holds the process, so the default wait is short. A lock gives the reason `busy`.
 *
 * Telemetry: the operation `open` for the open of a file, and one CLIENT span `ends` for a read of the end times. No signal has a path.
 */

import { accessSync, constants, existsSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { openDatabase, sqliteFault } from "@mark1russell7/sqlite";
import { schemaAlgebra } from "../../catalog/algebra.js";
import type { SchemaChange } from "../../catalog/change.js";
import type { Catalog } from "../../catalog/records.js";
import type { ContainerRecord } from "../../catalog/shapes.js";
import type { DatastoreRow, StoreAdapter } from "../../contract/adapter.js";
import type { CapabilityId, CapabilityList } from "../../contract/capabilities.js";
import { openDatastore, type Datastore } from "../../contract/datastore.js";
import { isDatastoreRefusal } from "../../contract/refusal.js";
import { KEY_DOCUMENT_LINES, keyDocuments } from "../../document/keys.js";
import { storeReasonOf, type StoreReason } from "../../faults/index.js";
import { FOLDER_CAPABILITIES } from "../index.js";
import { INDEX_FILE } from "../place.js";
import type { Clock } from "../../key/memory.js";
import { foldedName } from "../../sql/definitions.js";
import { FEATURES_TABLE } from "../../sql/features/plan.js";
import type { ForeignRule } from "../../sql/stored.js";
import { KEYS_TABLE, META_TABLE, SQLITE_CAPABILITIES, sqliteAdapter, sqlTables } from "../../sqlite/index.js";
import { datastoreTelemetry } from "../../telemetry.js";
import { filesFolderOf, lateFiles } from "./files.js";

export { filesFolderOf } from "./files.js";

/** The tables that the adapter makes for its own records. */
const OWN_TABLES: readonly string[] = [META_TABLE, FEATURES_TABLE, KEYS_TABLE];

/**
 * This function gives the first name that an open for writes makes and that a different program uses already, or nothing. The names
 * have no case in SQLite. A host asks before a plan, because an open for reads only does not test the names.
 *
 * @param foreign - The names of the parts of the file that the adapter did not make, from `readSqliteCatalog`.
 */
export function foreignNameIn(catalog: Catalog, foreign: readonly string[]): string | undefined {
  const taken = new Set(foreign.map(foldedName));
  return [...OWN_TABLES, ...sqlTables(catalog).keys()].find((name) => taken.has(foldedName(name)));
}

/** The time in milliseconds that a call of this entry waits for the lock of a file, when the host gives no other time. */
export const FILE_BUSY_MS = 100;

const telemetry = datastoreTelemetry("sqlite", isDatastoreRefusal);

/** This function gives the reason of an error of an open, a read or a write of a SQLite file. */
export const sqliteFaultReason = (error: unknown): StoreReason => storeReasonOf(error, sqliteFault(error)?.kind);

/** This function makes the empty database of a new store, with its folder. It tells if it made one. A file that is there stays as it is. */
export function makeSqliteFile(path: string): boolean {
  if (lstatSync(path, { throwIfNoEntry: false }) !== undefined) return false;
  openDatabase(path, { makeFolder: true, folderMode: 0o700 }).close();
  return true;
}

/** This function tells if the process has an access to a file. */
function hasAccess(path: string, mode: number): boolean {
  try {
    accessSync(path, mode);
    return true;
  } catch {
    return false;
  }
}

/** The options of `testSqliteFile`. */
export interface TestSqliteFileOptions {
  /** With `true`, a file that the host can only read has the reason `read-only`. The default is `false`. */
  readonly write?: boolean;
  /** The time in milliseconds that the test waits for a lock. The default is `FILE_BUSY_MS`. */
  readonly busyTimeoutMs?: number;
}

/** This function gives the reason of the test of a SQLite file. It opens the file for reads only, and it does not follow a link. */
export function testSqliteFile(path: string, { write = false, busyTimeoutMs = FILE_BUSY_MS }: TestSqliteFileOptions = {}): StoreReason {
  try {
    const entry = lstatSync(path, { throwIfNoEntry: false });
    if (entry === undefined) return "file-missing";
    if (!entry.isFile()) return "not-a-file";
    if (!hasAccess(path, constants.R_OK)) return "no-access";
    const db = openDatabase(path, { readOnly: true, wal: false, busyTimeoutMs });
    try {
      // SQLite opens a file of a different format with no error. The first read of the schema reads the header.
      db.prepare("SELECT count(*) AS tables FROM sqlite_schema").get();
    } finally {
      db.close();
    }
    return !write || hasAccess(path, constants.W_OK) ? "ok" : "read-only";
  } catch (error) {
    return sqliteFaultReason(error);
  }
}

const FILE_LINES = Object.fromEntries((Object.keys(FOLDER_CAPABILITIES) as CapabilityId[]).filter((id) => id.startsWith("file-")).map((id) => [id, FOLDER_CAPABILITIES[id]]));

/** The lines that the documents and the files add to the list of the tables. */
const ADDED_LINES: Partial<CapabilityList> = { ...KEY_DOCUMENT_LINES, ...FILE_LINES };

/**
 * The capability list of a SQLite file with its documents and its files, on a Node.js with the authorizer of SQLite. The list of an open
 * adapter is in its field `capabilities`. With no authorizer, that list has the level `none` for the texts of a person.
 */
export const SQLITE_FILE_CAPABILITIES: CapabilityList = { ...SQLITE_CAPABILITIES, ...ADDED_LINES };

/** The options of `sqliteFileAdapter`. */
export interface SqliteFileOptions {
  /** The path of the file. */
  readonly path: string;
  /** The full catalog of the file. An open for writes makes the tables of the file follow it. */
  readonly catalog: Catalog;
  /** With `false`, the file is open for reads only. The default is `false`. */
  readonly write?: boolean;
  /** The rule for a table of a different program with the name of a table that the adapter makes. The default is `refuse`. */
  readonly foreign?: ForeignRule;
  /** The lines of the capability list that the host changes. For example, a host gives `link` the level `core`. Then the core stops a large join. */
  readonly capabilities?: Partial<CapabilityList>;
  /** The time in milliseconds that a call waits for a lock. The default is `FILE_BUSY_MS`. */
  readonly busyTimeoutMs?: number;
  /** The clock of the time limits, in milliseconds. The default is `Date.now`. */
  readonly now?: Clock;
}

/**
 * This function makes an adapter of a SQLite file with its tables, its keys, its documents and its files.
 *
 * @throws DatastoreRefusal with the code `FOREIGN_TABLE` for a table of a different program
 * @throws DatastoreRefusal with the code `OLD_DEFINITIONS` for an open for reads only of a file with old tables
 */
export function sqliteFileAdapter({ path, catalog, write = false, foreign = "refuse", capabilities, busyTimeoutMs = FILE_BUSY_MS, now = Date.now }: SqliteFileOptions): StoreAdapter {
  const tables = sqliteAdapter({ catalog, path, foreign, now, open: { readOnly: !write, wal: false, busyTimeoutMs } });
  const files = lateFiles({ path, write, now, busyTimeoutMs });
  return {
    ...tables,
    // The adapter of the tables knows what this Node.js can do, so its list is the first one.
    capabilities: { ...tables.capabilities, ...ADDED_LINES, ...capabilities },
    documents: (container) => keyDocuments(tables.keySpace!(container), now),
    bucket: files.bucket,
    close: async () => {
      try {
        await files.close();
      } finally {
        await tables.close();
      }
    },
  };
}

/** The count of the hexadecimal digits of a version in a revision. Twelve digits are 48 bits, so each number is exact in JSON. */
const REVISION_DIGITS = 12;

/** An open SQLite file. */
export interface OpenSqliteFile {
  /** The datastore with the full catalog of the file. */
  readonly full: Datastore<SchemaChange>;
  /**
   * This function gives a datastore over the same file whose core knows only a part of the catalog. For example,
   * the part has the tables that a person can read. Do not close it.
   */
  readonly cut: (part: Catalog) => Datastore;
  /** This function gives the version of a row, for the option `expectedVersion` of a write. */
  readonly versionOf: (row: DatastoreRow) => string;
  /** This function gives the version of a row as a positive number, for a form that has a number. A new content gives a new number. */
  readonly revisionOf: (row: DatastoreRow) => number;
}

/**
 * This function opens a SQLite file with its catalog, does one work, and closes the file. `readSqliteCatalog` of
 * `@procedures/datastore/sqlite` gives the catalog of a file.
 */
export async function withSqliteFile<T>(options: SqliteFileOptions, work: (file: OpenSqliteFile) => Promise<T>): Promise<T> {
  const { catalog } = options;
  const adapter = await telemetry.operation("open", async () => sqliteFileAdapter(options), () => ({ outcome: "ok" }));
  try {
    const versionOf = (row: DatastoreRow): string => String(adapter.versionOf!(row));
    return await work({
      full: openDatastore({ catalog, adapter, changes: schemaAlgebra(catalog.workspace) }),
      cut: (part) => openDatastore({ catalog: part, adapter }),
      versionOf,
      revisionOf: (row) => Number.parseInt(versionOf(row).slice(0, REVISION_DIGITS), 16) + 1,
    });
  } finally {
    await adapter.close();
  }
}

/** The options of `entryEnds`. */
export interface EntryEndsOptions {
  /** The path of the file of the store. */
  readonly path: string;
  /** The container of the entries. The files have their times in the folder of the store. */
  readonly container: Pick<ContainerRecord, "id" | "shape">;
  /** The names of the entries: the ids of documents, the keys, or the names of files. */
  readonly names: readonly string[];
  /** The time in milliseconds that the read waits for a lock. The default is `FILE_BUSY_MS`. */
  readonly busyTimeoutMs?: number;
  /** The clock of the time limits, in milliseconds. The default is `Date.now`. */
  readonly now?: Clock;
}

/**
 * This function gives the end times of some entries of a container, in milliseconds, by the name of the entry. An entry with no time
 * limit, and an entry whose time ended, is not in the answer. It opens the file for reads only.
 */
export async function entryEnds({ path, container, names, busyTimeoutMs = FILE_BUSY_MS, now = Date.now }: EntryEndsOptions): Promise<ReadonlyMap<string, number>> {
  // The index of a folder has the end of a file in the record of the file, because a deleted file has a grace time too.
  const [place, ends] = container.shape === "file" ? [join(filesFolderOf(path), INDEX_FILE), "iif(json_extract(value, '$.grace') IS NULL, json_extract(value, '$.ends'), NULL)"] : [path, "ends"];
  if (names.length === 0 || !existsSync(place)) return new Map();
  return telemetry.store("ends", async () => {
    const db = openDatabase(place, { readOnly: true, wal: false, busyTimeoutMs });
    try {
      const rows = db.prepare(`SELECT key, ${ends} AS ends FROM "${KEYS_TABLE}" WHERE container = ? AND value IS NOT NULL AND ${ends} > ? AND key IN (SELECT value FROM json_each(?))`).all(container.id, now(), JSON.stringify(names));
      return new Map(rows.map((row) => [String(row["key"]), Number(row["ends"])] as const));
    } finally {
      db.close();
    }
  }, { alone: true });
}
