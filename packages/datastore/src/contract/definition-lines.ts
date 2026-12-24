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
export const NO_CALL: Lines<"snapshot" | "serial" | "define-relation"> = {
  "snapshot": line("none", "The datastore has no call that reads many times at one moment. A query with many tables is one read."),
  "serial": line("none", "The datastore has no transaction with a read and a write. A write can have the version of its row."),
  "define-relation": line("none", "No program checks a relation between containers of two shapes. A link joins two tables, and a relation inside one graph needs graph-value."),
};

/** The lines of a store that keeps its tables in one place, with no namespaces. */
export const ONE_NAMESPACE: Lines<"define-namespace" | "define-move"> = {
  "define-namespace": line("none", "The adapter keeps each table in one place, with no namespaces."),
  "define-move": line("none", "The adapter has no namespaces and no nested fields, so nothing can move."),
};

const NO_KEYS = line("none", "The adapter has no container of keys.");
const NO_FILES = line("none", "The adapter has no container of files.");

/** The lines of the containers of documents. */
type DocumentLine = Extract<CapabilityId, `document-${string}`>;

const NO_DOCUMENTS = line("none", "The adapter keeps no container of documents.");

/** The lines of a store that keeps no container of documents. */
export const NO_DOCUMENT_LINES: Lines<DocumentLine> = {
  "document-value": NO_DOCUMENTS,
  "document-list": NO_DOCUMENTS,
  "document-swap": NO_DOCUMENTS,
  "document-key": NO_DOCUMENTS,
  "document-guard": NO_DOCUMENTS,
  "document-index": NO_DOCUMENTS,
  "document-search": NO_DOCUMENTS,
  "document-expiry": NO_DOCUMENTS,
  "document-size": NO_DOCUMENTS,
  "document-time": NO_DOCUMENTS,
};

/** The lines of the containers of nodes and edges. */
type GraphLine = Extract<CapabilityId, `graph-${string}`>;

const NO_GRAPHS = line("none", "The adapter keeps no container of nodes and edges.");

/** The lines of a store that keeps no container of nodes and edges. */
export const NO_GRAPH_LINES: Lines<GraphLine> = {
  "graph-value": NO_GRAPHS,
  "graph-ends": NO_GRAPHS,
  "graph-list": NO_GRAPHS,
  "graph-swap": NO_GRAPHS,
  "graph-key": NO_GRAPHS,
  "graph-index": NO_GRAPHS,
};

const NO_SHAPES = line("none", "The adapter gives no event log, no series and no service of others.");

/** The lines of a store that gives no records of a system of others. */
export const NO_SOURCES: Lines<"event-rows" | "time-rows" | "type-rows"> = { "event-rows": NO_SHAPES, "time-rows": NO_SHAPES, "type-rows": NO_SHAPES };

/** The lines of the joins that keep the rows of each side, and of the operations on the rows of two queries. The core does them for each store whose collections give their rows. */
export const CORE_SETS: Lines<"full-join" | "sets"> = {
  "full-join": line("core", "The core reads the rows of each table, and keeps the rows of each side with no match."),
  "sets": line("core", "The core reads the rows of each query, and does the operation on them."),
};

/** The lines of the search in the core. An adapter whose collections give their rows can have them. */
export const CORE_SEARCH: Lines<"search" | "vector"> = {
  "search": line("core", "The core reads the rows, and ranks them by the words of the index with BM25."),
  "vector": line("core", "The core reads the rows, and ranks them by the cosine of the vectors."),
};

/** The line of a new index in a store with the search of the core. The index is a record only, so it needs no work of the store. */
export const CORE_INDEX: Lines<"define-index"> = { "define-index": line("core", "The core writes the record. A search reads the rows and makes the rank again.") };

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
export const TABLES_ONLY: Lines<"key-value" | "key-scan" | "key-expiry" | "key-swap" | "key-count" | "key-feed" | keyof typeof NO_FILE_LINES | DocumentLine | GraphLine | keyof typeof NO_SOURCES> = {
  "key-value": NO_KEYS,
  "key-scan": NO_KEYS,
  "key-expiry": NO_KEYS,
  "key-swap": NO_KEYS,
  "key-count": NO_KEYS,
  "key-feed": NO_KEYS,
  ...NO_FILE_LINES,
  ...NO_DOCUMENT_LINES,
  ...NO_GRAPH_LINES,
  ...NO_SOURCES,
};

/** The lines of the features of an SQL store. */
export type FeatureLine = Extract<CapabilityId, `feature-${string}`>;

/** The lines of the queries in the language of a store. */
export type NativeLine = Extract<CapabilityId, `native-${string}`>;

const NO_FEATURE = line("none", "The store has no definition of this kind. Only an SQL store has it.");

/** The lines of a store that has no features of an SQL store. */
export const NO_FEATURE_LINES: Lines<FeatureLine> = {
  "feature-table": NO_FEATURE,
  "feature-view": NO_FEATURE,
  "feature-kept-view": NO_FEATURE,
  "feature-check": NO_FEATURE,
  "feature-generated": NO_FEATURE,
  "feature-sequence": NO_FEATURE,
  "feature-index": NO_FEATURE,
  "feature-partial-index": NO_FEATURE,
  "feature-partition": NO_FEATURE,
  "feature-trigger": NO_FEATURE,
  "feature-routine": NO_FEATURE,
  "feature-type": NO_FEATURE,
};

const NO_NATIVE = line("none", "The adapter has no session that the store holds to reads, so it takes no text in the language of the store.");

/** The lines of a store that takes no text in its language. */
export const NO_NATIVE_LINES: Lines<NativeLine> = { "native-read": NO_NATIVE, "native-write": NO_NATIVE };

/** The lines that only an SQL store can have. */
export const NO_SQL: Lines<FeatureLine | NativeLine> = { ...NO_FEATURE_LINES, ...NO_NATIVE_LINES };
