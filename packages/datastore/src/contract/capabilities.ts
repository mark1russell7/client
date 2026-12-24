/**
 * The capabilities of a store as data. Each adapter gives a list with one line for each capability, and the contract
 * tests of the entry `@procedures/datastore/testing` prove each line.
 */

import { FEATURE_KINDS } from "../catalog/shapes.js";

/**
 * The levels of a capability.
 *
 * - `store`: the store does the work.
 * - `core`: the core of the datastore does the work, on `CORE_ROWS` rows at most.
 * - `none`: no program does it. The datastore refuses a call that needs it, with the reason.
 */
export const LEVELS = ["store", "core", "none"] as const;

/** A level of a capability. */
export type CapabilityLevel = (typeof LEVELS)[number];

/** The groups of the capabilities. */
export const CAPABILITY_GROUPS = ["read", "write", "transaction", "live", "speed", "define", "key", "file", "document", "graph", "shape", "feature", "native"] as const;

/** A group of capabilities. */
export type CapabilityGroup = (typeof CAPABILITY_GROUPS)[number];

/**
 * The capabilities, in the order of a list, each with its group and its title.
 *
 * - The group `transaction` has the levels of a transaction. The line `commit` of the group `write` is the level between
 *   `one-container` and `snapshot`.
 * - The group `define` has one line for each kind of a change of the definitions. The method `change` of a datastore needs them.
 * - The groups `key`, `file`, `document` and `graph` are for the containers of the shape with the same name.
 * - The group `shape` has one line for each other shape whose records a query reads as rows.
 * - The group `feature` has one line for each kind of a feature of an SQL store, and one line for an index with a condition.
 * - The group `native` has the queries in the language of the store.
 */
export const CAPABILITIES = {
  "filter": { group: "read", title: "Filter, order and limit" },
  "totals": { group: "read", title: "Group and totals" },
  "link": { group: "read", title: "Follow a link" },
  "full-join": { group: "read", title: "Keep the rows of each side" },
  "sets": { group: "read", title: "Union, intersect and except" },
  "path": { group: "read", title: "Follow a link many steps" },
  "nested": { group: "read", title: "Open a list in a row" },
  "search": { group: "read", title: "Search the text with a rank" },
  "vector": { group: "read", title: "Find the nearest vectors" },
  "commit": { group: "write", title: "Write many rows in one commit" },
  "version": { group: "write", title: "Refuse a write over a newer row" },
  "values": { group: "write", title: "Refuse a bad or missing value" },
  "unique": { group: "write", title: "Hold a value one time" },
  "keys": { group: "write", title: "Refuse a link to a missing row" },
  "one-record": { group: "transaction", title: "Write one record, all or none" },
  "one-container": { group: "transaction", title: "Write many records of one container, all or none" },
  "snapshot": { group: "transaction", title: "Read many times at one moment" },
  "serial": { group: "transaction", title: "Read and write as if alone" },
  "feed": { group: "live", title: "Tell each change" },
  "kept": { group: "live", title: "Keep the result of a view" },
  "index": { group: "speed", title: "Index a column" },
  "explain": { group: "speed", title: "Explain a query" },
  "define-namespace": { group: "define", title: "Make a namespace" },
  "define-container": { group: "define", title: "Make a container" },
  "define-field": { group: "define", title: "Add a field" },
  "define-type": { group: "define", title: "Change the type of a field" },
  "define-rename": { group: "define", title: "Rename a definition" },
  "define-move": { group: "define", title: "Move a container or a field" },
  "define-drop": { group: "define", title: "Drop and restore a definition" },
  "define-key": { group: "define", title: "Define a key" },
  "define-index": { group: "define", title: "Define an index" },
  "define-rule": { group: "define", title: "Define a rule of the values" },
  "define-link": { group: "define", title: "Define a link of two tables" },
  "define-relation": { group: "define", title: "Define a relation of two containers" },
  "key-value": { group: "key", title: "Keep a value under a key" },
  "key-scan": { group: "key", title: "List the keys of a prefix" },
  "key-expiry": { group: "key", title: "Remove a key after a time" },
  "key-swap": { group: "key", title: "Refuse a value over a newer value" },
  "key-count": { group: "key", title: "Add to a number in one step" },
  "key-feed": { group: "key", title: "Tell each change of a key" },
  "file-value": { group: "file", title: "Keep a file with its type" },
  "file-range": { group: "file", title: "Read a part of a file" },
  "file-list": { group: "file", title: "List the files of a prefix" },
  "file-versions": { group: "file", title: "Keep the versions of a file" },
  "file-expiry": { group: "file", title: "Remove a file after a time" },
  "file-swap": { group: "file", title: "Refuse a file over a newer file" },
  "file-grace": { group: "file", title: "Give a deleted file back" },
  "file-feed": { group: "file", title: "Tell each change of a file" },
  "document-value": { group: "document", title: "Keep a nested document" },
  "document-list": { group: "document", title: "List the documents" },
  "document-swap": { group: "document", title: "Refuse a document over a newer one" },
  "document-key": { group: "document", title: "Hold a nested value one time" },
  "document-guard": { group: "document", title: "Refuse a bad document of a different program" },
  "document-index": { group: "document", title: "Index a nested field" },
  "document-search": { group: "document", title: "Find documents by their words" },
  "document-expiry": { group: "document", title: "Remove a document after a time" },
  "document-size": { group: "document", title: "Keep the newest documents of a size" },
  "document-time": { group: "document", title: "Keep the documents in the order of the time" },
  "graph-value": { group: "graph", title: "Keep nodes and edges of a kind" },
  "graph-ends": { group: "graph", title: "Refuse an edge with a wrong end" },
  "graph-list": { group: "graph", title: "List the nodes and the edges of a kind" },
  "graph-swap": { group: "graph", title: "Refuse a node or an edge over a newer one" },
  "graph-key": { group: "graph", title: "Hold a value of a node or an edge one time" },
  "graph-index": { group: "graph", title: "Find nodes and edges by an index" },
  "event-rows": { group: "shape", title: "Give the events of a log as rows" },
  "time-rows": { group: "shape", title: "Give the values of a series as rows" },
  "type-rows": { group: "shape", title: "Give the objects of a service as rows" },
  "feature-table": { group: "feature", title: "Keep a table with the words of the store" },
  "feature-view": { group: "feature", title: "Keep a view in the store" },
  "feature-kept-view": { group: "feature", title: "Keep a view with its rows" },
  "feature-check": { group: "feature", title: "Refuse a row with a check" },
  "feature-generated": { group: "feature", title: "Calculate a column in the store" },
  "feature-sequence": { group: "feature", title: "Count with a sequence" },
  "feature-index": { group: "feature", title: "Keep an index with the words of the store" },
  "feature-partial-index": { group: "feature", title: "Index the rows of a condition" },
  "feature-partition": { group: "feature", title: "Divide a table into partitions" },
  "feature-trigger": { group: "feature", title: "Run a trigger at a write" },
  "feature-routine": { group: "feature", title: "Keep a function or a procedure" },
  "feature-type": { group: "feature", title: "Keep a type with its values or its parts" },
  "native-read": { group: "native", title: "Read in the language of the store" },
  "native-write": { group: "native", title: "Write in the language of the store" },
} as const;

/** The id of a capability. */
export type CapabilityId = keyof typeof CAPABILITIES;

/** The ids of the capabilities, in the order of a list. */
export const CAPABILITY_IDS = /* @__PURE__ */ Object.keys(CAPABILITIES) as readonly CapabilityId[];

/** The evidence of a line: a contract test on this adapter, or the documents of the product with no test. */
export const EVIDENCE = ["contract", "product"] as const;

/**
 * The known differences between the answer of a store and the answer of the core for the same query. A line of a capability list names
 * each difference of its store, and the differential test of the entry `@procedures/datastore/testing` shows it.
 */
export const DIFFERENCES = {
  "text-order": "The store compares texts by their code points, and the core compares them by their UTF-16 code units. The answer is different only for a character after U+FFFF next to one from U+E000 to U+FFFF.",
  "sum-rounding": "The store adds the numbers of a total with a smaller error of rounding than the core. The last digits of a sum or a mean can be different.",
} as const;

/** The id of a known difference. */
export type DifferenceId = keyof typeof DIFFERENCES;

/** One line of a capability list. */
export interface CapabilityLine {
  readonly level: CapabilityLevel;
  /** The words for a person: how the store or the core does it, or the reason why no program does it. */
  readonly how: string;
  readonly evidence: (typeof EVIDENCE)[number];
  /** The setting that the store needs for this level, for example a replica set. */
  readonly needs?: string;
  /** The known differences between the answer of the store and the answer of the core. */
  readonly differs?: readonly DifferenceId[];
}

/** The capability list of one store, with its current settings. */
export type CapabilityList = Readonly<Record<CapabilityId, CapabilityLine>>;

/** The capabilities that the core can do for a store that cannot. A different line cannot have the level `core`. */
export const CORE_CAPABILITIES: readonly CapabilityId[] = [
  ...(["filter", "totals", "link", "full-join", "sets", "nested", "search", "vector", "values", "unique", "keys"] as const),
  ...(["define-container", "define-field", "define-type", "define-rename", "define-drop", "define-key", "define-index", "define-rule", "define-link"] as const),
];

/** The kinds of a change of the definitions that write only records of the catalog. */
const COMMITTED = ["container", "field", "type", "rename", "move", "drop", "index", "rule", "relation"] as const;

/**
 * The capabilities that a capability is built on. A list cannot give a capability a level when one of these has the
 * level `none`. For example, a change of the definitions is one commit of its records.
 */
export const CAPABILITY_NEEDS: Readonly<Partial<Record<CapabilityId, readonly CapabilityId[]>>> = {
  // The core reads the documents from the list.
  "nested": ["document-list"],
  "one-container": ["one-record"],
  "commit": ["one-container"],
  ...(Object.fromEntries(COMMITTED.map((kind) => [`define-${kind}`, ["commit"]])) as Partial<Record<CapabilityId, readonly CapabilityId[]>>),
  "define-namespace": ["commit", "define-container"],
  "define-key": ["commit", "unique"],
  "define-link": ["commit", "keys"],
  "define-index": ["commit", "search"],
  "key-scan": ["key-value"],
  "key-expiry": ["key-value"],
  "key-swap": ["key-value"],
  "key-count": ["key-value"],
  "key-feed": ["key-value"],
  "file-range": ["file-value"],
  "file-list": ["file-value"],
  "file-versions": ["file-value"],
  "file-expiry": ["file-value"],
  "file-swap": ["file-value"],
  "file-grace": ["file-value"],
  "file-feed": ["file-value"],
  ...(Object.fromEntries((["list", "swap", "key", "guard", "index", "search", "expiry", "size", "time"] as const).map((part) => [`document-${part}`, ["document-value"]])) as Partial<Record<CapabilityId, readonly CapabilityId[]>>),
  ...(Object.fromEntries((["ends", "list", "swap", "key", "index"] as const).map((part) => [`graph-${part}`, ["graph-value"]])) as Partial<Record<CapabilityId, readonly CapabilityId[]>>),
  // A feature is a record of the catalog, and a change writes it. A store that has features has tables.
  ...(Object.fromEntries(FEATURE_KINDS.map((kind) => [`feature-${kind}`, kind === "table" ? ["commit"] : ["feature-table"]])) as Partial<Record<CapabilityId, readonly CapabilityId[]>>),
  "feature-partial-index": ["feature-index"],
  "native-write": ["native-read"],
};

/** This function gives a capability and each one that it is built on. */
export function builtOn(capability: CapabilityId): readonly CapabilityId[] {
  return [...new Set([capability, ...(CAPABILITY_NEEDS[capability] ?? []).flatMap(builtOn)])];
}

/** The most rows that the core reads for one operation. */
export const CORE_ROWS = 10_000;
