/** The words of the lines of the group `define` that are the same in each adapter, because the core does the work. */

import type { CapabilityId, CapabilityLine } from "./capabilities.js";

/** The lines of a part of a capability list. */
type Lines<K extends CapabilityId> = Readonly<Record<K, CapabilityLine>>;

const line = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The lines of the changes that the core does: they write only records of the catalog. */
export const CORE_DEFINITIONS: Lines<"define-rename" | "define-drop" | "define-rule"> = {
  "define-rename": line("core", "The core writes one record. The stored name does not change."),
  "define-drop": line("core", "The core marks the record. The store keeps the data, so a restore gives it back."),
  "define-rule": line("core", "The core checks the row before the write, and the rows of the table before the change."),
};

/** The lines that no adapter has: the datastore has no call that uses them. */
export const NO_CALL: Lines<"snapshot" | "serial" | "define-index" | "define-relation"> = {
  "snapshot": line("none", "The datastore has no call that reads many times at one moment. A query with many tables is one read."),
  "serial": line("none", "The datastore has no transaction with a read and a write. A write can have the version of its row."),
  "define-index": line("none", "The datastore has no call that shows the use of an index."),
  "define-relation": line("none", "No program checks a relation between containers of two shapes. A link joins two tables."),
};

/** The lines of a store that keeps its tables in one place, with no namespaces. */
export const ONE_NAMESPACE: Lines<"define-namespace" | "define-move"> = {
  "define-namespace": line("none", "The adapter keeps each table in one place, with no namespaces."),
  "define-move": line("none", "The adapter has no namespaces and no nested fields, so nothing can move."),
};

const NO_KEYS = line("none", "The adapter has no container of keys.");
const NO_FILES = line("none", "The adapter has no container of files.");

/** The lines of a store with no container of files. */
export const NO_FILE_LINES: Lines<"file-value" | "file-range" | "file-list" | "file-versions" | "file-expiry" | "file-swap" | "file-grace" | "file-feed"> = {
  "file-value": NO_FILES,
  "file-range": NO_FILES,
  "file-list": NO_FILES,
  "file-versions": NO_FILES,
  "file-expiry": NO_FILES,
  "file-swap": NO_FILES,
  "file-grace": NO_FILES,
  "file-feed": NO_FILES,
};

/** The lines of a store that keeps tables only. */
export const TABLES_ONLY: Lines<"key-value" | "key-scan" | "key-expiry" | "key-swap" | "key-count" | "key-feed" | keyof typeof NO_FILE_LINES> = {
  "key-value": NO_KEYS,
  "key-scan": NO_KEYS,
  "key-expiry": NO_KEYS,
  "key-swap": NO_KEYS,
  "key-count": NO_KEYS,
  "key-feed": NO_KEYS,
  ...NO_FILE_LINES,
};
