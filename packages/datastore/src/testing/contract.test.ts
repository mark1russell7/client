/**
 * The tests of the contract tests. A false line of a capability list fails the case of its line. It can fail the cases of
 * the lines that use it, and the test names them. An adapter whose store does the queries passes, so the suite does not need the
 * core. The clock of each adapter is a number, so no case waits.
 */

import { setImmediate } from "node:timers/promises";
import { describe, expect, it, vi } from "vitest";
import { evaluateQuery, type QueryCell } from "@mark1russell7/coeval/query";
import * as filters from "@procedures/client/query";
import { builtOn, CAPABILITY_IDS, placeOf, type CapabilityId, type CapabilityLine, type CapabilityList, type StoreAdapter, type StoreBucket, type StoreContainer, type StoreDocuments, type StoreGraph, type StoreKeySpace, type StorePlan, type StoreReshape, type StoreWrite } from "../contract/index.js";
import { CATALOG_OF_CATALOG, type Catalog } from "../catalog/index.js";
import type { DocumentForm } from "../document/form.js";
import { finishDocuments, type DocumentPlan } from "../document/query.js";
import type { GraphForm } from "../graph/form.js";
import { graphAdapter, sqliteGraph } from "../graph/index.js";
import { memoryAdapter } from "../memory/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { TABLES_ONLY } from "../contract/definition-lines.js";
import type { StoreFeature } from "../contract/features.js";
import { HAS_AUTHORIZER } from "../../test/authorizer.js";
import { CONTRACT_CATALOG } from "./fixtures.js";
import { adapterContract, capabilityTable, describeAdapterContract, type AdapterContractOptions } from "./index.js";

// The suite waits with `setTimeout` when an adapter gives no clock. Here the wait moves the clock of the adapter.
const clock = vi.hoisted(() => ({ time: 0 }));
vi.mock(import("node:timers/promises"), async (original) => ({
  ...(await original()),
  setTimeout: (async (ms: number) => {
    clock.time += ms;
  }) as typeof import("node:timers/promises").setTimeout,
}));

const says = (level: CapabilityLine["level"]): CapabilityLine => ({ level, how: "The adapter says so.", evidence: "product" });

/** This function changes an adapter: some lines of its list, and some methods. */
const changed = (lines: Partial<CapabilityList>, methods: (adapter: StoreAdapter) => Partial<StoreAdapter> = () => ({})): StoreAdapter => {
  const adapter = memoryAdapter({ now: () => clock.time });
  return { ...adapter, capabilities: { ...adapter.capabilities, ...lines }, ...methods(adapter) };
};

/** The method `run` of a store that does the queries. The store reads its rows by the stored names of the plan. */
const runOf =
  (adapter: StoreAdapter, edit: (query: StorePlan["query"]) => unknown = (query) => query): NonNullable<StoreAdapter["run"]> =>
  async ({ query, tables }) => {
    const data = await Promise.all(
      Object.entries(tables).map(async ([name, { collection, columns }]) => {
        const names = Object.entries(columns);
        const rows = await adapter.collection(collection).getAll();
        const fields = names.map(([column, { type, table }]) => ({ name: column, type, table }));
        return [name, { fields, rows: rows.map(({ id, values }) => ({ id, values: Object.fromEntries(names.map(([column, { stored }]) => [column, values[stored]])) })) }] as const;
      }),
    );
    const result = evaluateQuery(edit(query), new Map(data), filters);
    if (!result.ok) throw new Error("the query has a problem");
    return result.rows;
  };

const STORE_READS = { filter: says("store"), totals: says("store"), link: says("store") };

/** This function runs the suite and gives the names of the cases that fail, with their messages. */
async function failures(create: AdapterContractOptions["create"], more: Partial<AdapterContractOptions> = {}): Promise<Record<string, string>> {
  const failed: Record<string, string> = {};
  for (const { name, capability, run } of adapterContract({ create, ...more })) {
    try {
      await run({ skip: () => undefined });
    } catch (error) {
      failed[capability ?? name] = (error as Error).message;
    }
  }
  return failed;
}

describeAdapterContract("an adapter whose store does the queries", { create: () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter) })) }, { describe, it });

/** This function changes the keys of each container. */
const keysWith = (edit: (keys: StoreKeySpace) => Partial<StoreKeySpace>): (() => StoreAdapter) => () =>
  changed({}, ({ keySpace }) => ({
    keySpace: (container) => {
      const keys = keySpace!(container);
      return { ...keys, ...edit(keys) };
    },
  }));

/** This function changes the files of each container. */
const filesWith = (edit: (files: StoreBucket) => Partial<StoreBucket>): (() => StoreAdapter) => () =>
  changed({}, ({ bucket }) => ({
    bucket: (container) => {
      const files = bucket!(container);
      return { ...files, ...edit(files) };
    },
  }));

/** This function changes the graph of each container. The memory adapter keeps no graph, so the store is a graph on SQLite. */
const graphWith = (edit: (graph: StoreGraph) => Partial<StoreGraph>, form: (form: GraphForm) => GraphForm = (own) => own): AdapterContractOptions["create"] => async (catalog) => {
  const adapter = await graphAdapter({ catalog, store: sqliteGraph() });
  return {
    ...adapter,
    graph: (container, own) => {
      const all = adapter.graph!(container, () => form(own()));
      return { ...all, ...edit(all) };
    },
  };
};
const GRAPH_LINES = CAPABILITY_IDS.filter((id) => id.startsWith("graph-"));

/** This function changes an adapter of a SQLite file. The memory adapter keeps no feature of an SQL store. */
const sqlWith = (lines: Partial<CapabilityList>, methods: (adapter: StoreAdapter) => Partial<StoreAdapter> = () => ({})): AdapterContractOptions["create"] => (catalog) => {
  const adapter = sqliteAdapter({ catalog, now: () => clock.time });
  return { ...adapter, capabilities: { ...adapter.capabilities, ...lines }, ...methods(adapter) };
};

/** This function makes a store that does not give some of its features. */
const loses = (isLost: (feature: StoreFeature) => boolean): AdapterContractOptions["create"] => sqlWith({}, (adapter) => ({ features: async () => (await adapter.features!()).filter((feature) => !isLost(feature)) }));

/** This function changes the documents of each container. */
const documentsWith = (edit: (documents: StoreDocuments) => Partial<StoreDocuments>, form: (form: DocumentForm) => DocumentForm = (own) => own, lines: Partial<CapabilityList> = {}): (() => StoreAdapter) => () =>
  changed(lines, ({ documents }) => ({
    documents: (container, own) => {
      const all = documents!(container, () => form(own()));
      return { ...all, ...edit(all) };
    },
  }));

/** This function does a query of documents as a store that has no step `left` over a list. */
const innerOnly = async (documents: StoreDocuments, plan: DocumentPlan): Promise<(QueryCell | null)[][]> => {
  const found = finishDocuments({ ...plan, lists: plan.lists.map((list) => ({ ...list, kind: "inner" })) }, await documents.list!({ limit: 1000 }));
  return found.ok ? found.rows.map((row) => plan.columns.map(({ name }) => row[name] ?? null)) : [];
};

/** This function changes each batch before the store gets it. */
const writesWith = (edit: (batch: readonly StoreWrite[]) => readonly StoreWrite[]): (() => StoreAdapter) => () => changed({}, (adapter) => ({ write: (batch, options) => adapter.write(edit(batch), options) }));

/** This function makes a store that removes the rows of some tables at a change of the catalog. */
const clears = (tables: (change: StoreReshape) => readonly string[]): (() => StoreAdapter) => () =>
  changed({}, (adapter) => ({
    reshape: async (change) => {
      await adapter.write(tables(change).map((collection) => ({ type: "clear", collection })));
    },
  }));

/** The groups of the writes of a batch by a word of each write. */
const groupsOf = (batch: readonly StoreWrite[], word: (write: StoreWrite, n: number) => unknown): readonly StoreWrite[][] => {
  const words = batch.map(word);
  return [...new Set(words)].map((one) => batch.filter((_write, n) => words[n] === one));
};

/** This function makes a store that writes a batch in many commits. */
const inParts = (word: (write: StoreWrite, n: number) => unknown): (() => StoreAdapter) => () =>
  changed({}, (adapter) => ({
    write: async (batch, options) => {
      const done: boolean[] = [];
      for (const part of groupsOf(batch, word)) done.push(...(await adapter.write(part, options)));
      return done;
    },
  }));

/** The rows of a store that writes the first cell of a row before the others. */
const cellByCell = (): StoreAdapter =>
  changed({}, (adapter) => ({
    write: async (batch, options) => {
      const [only, ...others] = batch;
      const old = only?.type === "set" ? await adapter.collection(only.collection).get(only.id) : undefined;
      if (only?.type === "set" && old !== undefined && others.length === 0 && only.expectedVersion === undefined) {
        await adapter.write([{ ...only, row: { id: only.id, values: { ...old.values, ...Object.fromEntries(Object.entries(only.row.values).slice(0, 1)) } } }], options);
        await setImmediate();
      }
      return adapter.write(batch, options);
    },
  }));

/** This function makes a store that gives a container a new place when its namespace changes. */
const placedByNamespace = (): StoreAdapter => {
  const places = new Map<string, string>();
  return changed({}, ({ keySpace }) => ({
    keySpace: (container) => keySpace!({ ...container, id: `${container.id}${places.get(container.id) ?? ""}` }),
    reshape: async ({ after }) => {
      for (const { id, namespace } of after.containers ?? []) if (namespace !== undefined) places.set(id, namespace);
    },
  }));
};

const sharedPlace = ({ id, ...rest }: StoreContainer): StoreContainer => ({ ...rest, id: id === "ctr-shopwords0" ? "ctr-words00000" : id });

/** This function makes a store that loses the cells of a column. */
const losesCells = (column: string): (() => StoreAdapter) =>
  writesWith((batch) => batch.map((write) => (write.type !== "set" ? write : { ...write, row: { ...write.row, values: Object.fromEntries(Object.entries(write.row.values).filter(([name]) => name !== column)) } })));

/** This function gives one place for the types of each service. */
const onePlace = (stored: string): string => (placeOf(stored)?.type === undefined ? stored : "types");

/** A false line: the capability, the fault of the store, the store, and the other lines that the fault breaks. */
type FalseLine = [CapabilityId, string, AdapterContractOptions["create"], (readonly CapabilityId[])?];

const FALSE_LINES: readonly FalseLine[] = [
  ["one-record", "the store writes the cells of a row one by one", cellByCell],
  ["one-container", "the store writes the rows one by one", inParts((_write, n) => n), ["commit"]],
  ["snapshot", "the datastore has no call for it", () => changed({ snapshot: says("store") })],
  ["serial", "the datastore has no call for it", () => changed({ serial: says("store") })],
  ["define-namespace", "two namespaces have one place", () => changed({}, ({ keySpace }) => ({ keySpace: (container) => keySpace!(sharedPlace(container)) }))],
  ["define-container", "the store refuses a table that it does not know", writesWith((batch) => { if (batch.some(({ collection }) => collection === "s-plants")) throw new Error("no such table"); return batch; })],
  ["define-field", "the store loses the cells of a new column", losesCells("s_colour")],
  ["define-type", "the store does not check the cells", () => changed({ "define-type": says("store") })],
  ["define-rename", "the store finds a table by the name of a person", clears(({ before, after }) => before.tables.filter(({ id, name }) => after.tables.some((one) => one.id === id && one.name !== name)).map(({ stored }) => stored))],
  ["define-move", "a container has its place in its namespace", placedByNamespace],
  ["define-move", "a table loses its rows when it moves", clears(({ before, after }) => after.tables.filter(({ id, namespace }) => before.tables.some((one) => one.id === id && one.namespace !== namespace)).map(({ stored }) => stored))],
  ["define-drop", "the store removes the rows of a dropped table", clears(({ after }) => after.tables.filter(({ dropped }) => dropped).map(({ stored }) => stored))],
  ["define-key", "the store does not check the rows", () => changed({ "define-key": says("store") })],
  ["define-index", "the store refuses the record of an index", writesWith((batch) => { if (batch.some(({ collection }) => collection === "catalog-indexes")) throw new Error("no such table"); return batch; }), ["document-value", "document-size"]],
  ["define-rule", "the store does not check the rule", () => changed({ "define-rule": says("store") })],
  ["define-link", "the store does not check the links that come back", () => changed({ "define-link": says("store") })],
  ["define-relation", "the core cannot do it", () => changed({ "define-relation": says("core") })],
  ["key-value", "a delete does not tell if the key was there", keysWith((keys) => ({ delete: async (key, options) => (await keys.delete(key, options), true) })), ["key-expiry"]],
  ["key-value", "the store has no method for it", () => changed({}, () => ({ keySpace: undefined }) as unknown as Partial<StoreAdapter>), ["key-scan", "key-expiry", "key-swap", "key-count", "key-feed"]],
  ["key-scan", "the store gives the keys with no order", keysWith((keys) => ({ keys: async (page) => [...(await keys.keys!(page))].reverse() }))],
  ["key-expiry", "the store does not read the time", keysWith((keys) => ({ set: (key, value, { seconds: _seconds, ...rest }) => keys.set(key, value, rest) }))],
  ["key-swap", "the store does not read the expected version", keysWith((keys) => ({ set: (key, value, { expectedVersion: _version, ...rest }) => keys.set(key, value, rest) }))],
  ["key-count", "the store reads and writes in two steps", keysWith((keys) => ({
    add: async (key, by) => {
      const old = (await keys.get(key))?.value ?? 0;
      await keys.set(key, (old as number) + by, {});
      return (old as number) + by;
    },
  }))],
  ["key-swap", "the store does not read the version of a delete", keysWith((keys) => ({ delete: (key) => keys.delete(key, {}) }))],
  ["key-scan", "the store has no page of entries", keysWith((keys) => ({ entries: async (page) => (await keys.entries!(page)).map((entry) => ({ ...entry, value: null })) }))],
  ["key-feed", "the store tells no change", keysWith(() => ({ observe: async () => () => undefined }))],
  ["key-feed", "the feed does not end", keysWith((keys) => ({ observe: async (listener) => (await keys.observe!(listener), () => undefined) }))],
  ["file-value", "the store loses the type of a file", filesWith((files) => ({ put: (name, content, options) => files.put(name, content, { ...options, type: "application/octet-stream" }) }))],
  ["file-range", "the store gives the full file", filesWith((files) => ({ get: (name, { version }) => files.get(name, { version }) }))],
  ["file-list", "the store does not read the prefix", filesWith((files) => ({ list: ({ prefix: _prefix, ...page }) => files.list!(page) }))],
  ["file-versions", "the store keeps the last version only", filesWith((files) => ({ put: (name, content, options) => files.put(name, content, { ...options, keep: 1 }) }))],
  ["file-expiry", "the store does not read the time", filesWith((files) => ({ put: (name, content, { seconds: _seconds, ...rest }) => files.put(name, content, rest) }))],
  ["file-swap", "the store does not read the expected version", filesWith((files) => ({ put: (name, content, { expectedVersion: _version, ...rest }) => files.put(name, content, rest) }))],
  ["file-grace", "the store keeps no deleted file", filesWith((files) => ({ delete: (name, { graceSeconds: _grace, ...rest }) => files.delete(name, rest) }))],
  ["file-feed", "the store tells the change of each file as a write", filesWith((files) => ({ observe: (listener) => files.observe!(({ name }) => listener({ type: "set", name })) }))],
  ["graph-value", "a delete does not tell if the node was there", graphWith((graph) => ({ delete: async (kind, id) => (await graph.delete(kind, id), true) }))],
  ["graph-value", "the store has no method for it", async (catalog) => ({ ...(await graphAdapter({ catalog, store: sqliteGraph() })), graph: undefined }) as unknown as StoreAdapter, GRAPH_LINES],
  ["graph-ends", "the store does not know the relations with one node", graphWith(() => ({}), (form) => ({ ...form, kinds: form.kinds.map((kind) => ({ ...kind, pairs: kind.pairs.map((pair) => ({ ...pair, cardinality: "many-to-many" })) })) })), ["graph-value"]],
  ["graph-list", "the store gives the nodes with no order", graphWith((graph) => ({ list: async (kind, page) => [...(await graph.list!(kind, page))].reverse() }))],
  ["graph-swap", "the store does not read the expected version", graphWith((graph) => ({ set: (kind, id, entry) => graph.set(kind, id, entry, {}) }))],
  ["graph-key", "the store does not know the keys", graphWith(() => ({}), (form) => ({ ...form, kinds: form.kinds.map((kind) => ({ ...kind, form: { ...kind.form, keys: [] } })) }))],
  ["graph-index", "the store gives the first node only", graphWith((graph) => ({ find: async (...call) => (await graph.find!(...call)).slice(0, 1) }))],
  ["document-value", "a delete does not tell if the document was there", documentsWith((documents) => ({ delete: async (id, options) => (await documents.delete(id, options), true) })), ["document-swap", "document-expiry"]],
  ["document-value", "the store has no method for it", () => changed({}, () => ({ documents: undefined }) as unknown as Partial<StoreAdapter>), ["nested", "document-list", "document-swap", "document-key", "document-search", "document-expiry", "document-size", "document-time"]],
  ["document-list", "the store gives the documents with no order", documentsWith((documents) => ({ list: async (page) => [...(await documents.list!(page))].reverse() }))],
  ["document-swap", "the store does not read the expected version", documentsWith((documents) => ({ set: (id, value, { expectedVersion: _version, ...rest }) => documents.set(id, value, rest) }))],
  ["document-swap", "a delete does not read the expected version", documentsWith((documents) => ({ delete: (id) => documents.delete(id) }))],
  ["document-key", "the store does not know the keys", documentsWith(() => ({}), (form) => ({ ...form, keys: [] })), ["document-value"]],
  ["document-guard", "the store does not check a document", () => changed({ "document-guard": says("store") })],
  ["document-index", "the store holds no index", () => changed({ "document-index": says("store") })],
  ["document-search", "the store reads the first word only", documentsWith((documents) => ({ search: (words, limit) => documents.search!(words.slice(0, 1), limit) }))],
  ["document-expiry", "the store does not read the time", documentsWith((documents) => ({ set: (id, value, { seconds: _seconds, ...rest }) => documents.set(id, value, rest) }))],
  ["document-size", "the store does not know the size", documentsWith(() => ({}), ({ sizeLimit: _size, ...form }) => form)],
  ["document-time", "the store gives the documents with no order", documentsWith((documents) => ({ span: async (span) => [...(await documents.span!(span))].reverse() }))],
  ["filter", "the store does not read the filter", () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter, ({ where: _where, ...query }) => query) }))],
  ["filter", "the store has no method for a query", () => changed({ filter: says("store") })],
  ["totals", "the store does not read the filter of the groups", () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter, (query) => (query.group === undefined ? query : { ...query, group: { ...query.group, having: undefined } })) }))],
  ["link", "the store drops each row with no match", () => changed(STORE_READS, (adapter) => ({ run: runOf(adapter, (query) => ({ ...query, ...(query.joins && { joins: query.joins.map((join) => ({ ...join, kind: "inner" })) }) })) }))],
  [
    "commit",
    "the store writes the tables one by one",
    inParts(({ collection }) => collection),
  ],
  ["version", "the store does not read the expected version", () => changed({}, (adapter) => ({ write: (batch, options) => adapter.write(batch.map((write) => ({ ...write, expectedVersion: undefined })), options) }))],
  ["version", "each row has the same version", () => changed({}, () => ({ versionOf: () => "1" })), ["define-move", "define-drop", "define-link", "document-value"]],
  ["values", "the store does not check the values", () => changed({ values: says("store") })],
  ["unique", "the store does not check the unique values", () => changed({ unique: says("store") }), ["define-key"]],
  ["keys", "the store does not check the links", () => changed({ keys: says("store") }), ["define-move", "define-link"]],
  ["feed", "the store has the method and tells no change", () => changed({}, () => ({ observe: () => () => undefined }))],
  ["feed", "the store has no method for the feed", () => changed({}, () => ({ observe: undefined }) as unknown as Partial<StoreAdapter>)],
  ["sets", "the datastore gives it to no store", () => changed({ sets: says("store") })],
  ["search", "the store loses the texts", losesCells("s_text")],
  ["vector", "the store loses the vectors", losesCells("s_place")],
  ["event-rows", "the store has no log", () => changed({ "event-rows": says("store") })],
  ["time-rows", "the store has no series", () => changed({ "time-rows": says("store") })],
  ["type-rows", "the store keeps the objects of two types in one place", () => changed({ "type-rows": says("store") }, (adapter) => ({
    collection: (stored) => adapter.collection(onePlace(stored)),
    write: (batch, options) => adapter.write(batch.map((write) => ({ ...write, collection: onePlace(write.collection) })), options),
  }))],
  ["index", "the datastore has no call for it", () => changed({ index: says("store") })],
  ["full-join", "the datastore gives it to no store", () => changed({ "full-join": says("store") })],
  ["path", "the datastore has no call for it", () => changed({ path: says("store") })],
  ["nested", "the store has no method for a query of documents", () => changed({ nested: says("store") })],
  ["nested", "the store drops each document with an empty list", documentsWith((documents) => ({ query: (plan) => innerOnly(documents, plan) }), undefined, { nested: says("store") })],
  ["kept", "the datastore has no call for it", () => changed({ kept: says("store") })],
  ["feature-table", "the store loses the tables", loses(({ kind }) => kind === "table")],
  ["feature-view", "the store loses the views", loses(({ kind }) => kind === "view")],
  ["feature-kept-view", "the store does not know it", sqlWith({ "feature-kept-view": says("store") })],
  ["feature-check", "the store loses the checks", loses(({ kind }) => kind === "check")],
  ["feature-generated", "the store loses the generated columns", loses(({ kind }) => kind === "generated")],
  ["feature-sequence", "the store does not know it", sqlWith({ "feature-sequence": says("store") })],
  ["feature-index", "the store loses the indexes of all rows", loses(({ kind, where }) => kind === "index" && where === undefined)],
  ["feature-partial-index", "the store loses the indexes with a condition", loses(({ where }) => where !== undefined)],
  ["feature-partition", "the store does not know it", sqlWith({ "feature-partition": says("store") })],
  ["feature-trigger", "the store loses the triggers", loses(({ kind }) => kind === "trigger")],
  ["feature-routine", "the store does not know it", sqlWith({ "feature-routine": says("store") })],
  ["feature-type", "the store does not know it", sqlWith({ "feature-type": says("store") })],
  ["native-read", "the store does a write in a text that reads", sqlWith({}, ({ native }) => ({ native: { ...native!, read: native!.write } }))],
  ["native-read", "the store has no session for a text", sqlWith({}, () => ({ native: undefined }) as unknown as Partial<StoreAdapter>), ["native-write"]],
  ["native-write", "the store does not do the write", sqlWith({}, ({ native }) => ({ native: { ...native!, write: async () => ({ rows: [], changes: 1 }) } }))],
  ["explain", "the datastore has no call for it", () => changed({ explain: says("store") })],
];

describe("a false line of a capability list", () => {
  it("is there for each capability", () => {
    const planted = new Set(FALSE_LINES.map(([capability]) => capability));
    expect(CAPABILITY_IDS.filter((id) => !planted.has(id))).toEqual([]);
  });

  // The two lines of the texts need a store that has them, and SQLite has them only with its authorizer.
  it.each<FalseLine>(FALSE_LINES.filter(([capability]) => HAS_AUTHORIZER || !capability.startsWith("native-")))("fails the case of %s: %s", async (capability, _why, create, more = []) => {
    const failed = await failures(create);
    // A wrong write or a wrong feed also breaks the collections, because each collection uses them.
    expect(Object.keys(failed).filter((name) => (CAPABILITY_IDS as readonly string[]).includes(name))).toEqual(CAPABILITY_IDS.filter((id) => id === capability || more.includes(id)));
  });

  it("fails the case of the table, when the table has a level that no case showed", async () => {
    const levels = Object.fromEntries(CAPABILITY_IDS.map((id) => [id, memoryAdapter().capabilities[id].level]));
    const name = "the table of the capabilities has the results of this suite in the column New";
    const table = (columns: Parameters<typeof capabilityTable>[0]) => ({ table: { column: "New", text: capabilityTable(columns) } });
    expect(await failures(() => changed({}), table({ New: levels }))).toEqual({});
    expect(await failures(() => changed({}), table({ New: { ...levels, filter: "store" } }))).toEqual({ [name]: expect.stringContaining("the levels of the column New") });
    expect(await failures(() => changed({ "define-rule": says("store") }), table({ New: { ...levels, "define-rule": "store" } }))).toEqual({ "define-rule": expect.any(String), [name]: expect.any(String) });
    expect(await failures(() => changed({}), table({ Old: levels }))).toEqual({ [name]: "the table has no column New" });
  });

  it("names the capability in the message", async () => {
    expect(await failures(() => changed({ sets: says("store") }, (adapter) => ({ run: runOf(adapter) })))).toEqual({ sets: expect.stringContaining("the list says sets: store") });
  });

  it("fails the form of the list: a line that is not there, and a line that is not a capability", async () => {
    const { feed: _feed, ...rest } = memoryAdapter().capabilities;
    const failed = await failures(() => ({ ...memoryAdapter(), capabilities: { ...rest, travel: says("store") } as unknown as CapabilityList }));
    expect(Object.keys(failed)).toContain("the capability list has one good line for each capability");
  });
});

describe("the one program of the data operations", () => {
  const NAME = "operations: one program writes, patches, lists and deletes the records of the shape ";
  /** Each shape, with a store that tells of each delete that a record was there. */
  const always = async (): Promise<true> => true;
  const WRONG: readonly (readonly [shape: string, create: () => StoreAdapter])[] = [
    ["table", () => changed({}, (adapter) => ({ write: async (batch, options) => (await adapter.write(batch, options)).map(() => true) }))],
    ["key", keysWith(() => ({ delete: always }))],
    ["document", documentsWith(() => ({ delete: always }))],
    ["file", filesWith(() => ({ delete: always }))],
  ];

  it.each(WRONG)("fails for a store that gives a wrong answer for a record of the shape %s", async (shape, create) => {
    const failed = Object.keys(await failures(create)).filter((name) => name.startsWith("operations:"));
    expect(failed).toEqual([`${NAME}${shape}`]);
  });

  it("skips the case of a shape that the store does not keep, with the reason", async () => {
    const none = { ...says("none"), evidence: "contract" } as const;
    const skipped: (string | undefined)[] = [];
    for (const { name, run } of adapterContract({ create: () => changed({ "key-value": none }) })) if (name === `${NAME}key`) await run({ skip: (why) => void skipped.push(why) });
    expect(skipped).toEqual(["The list has the level none for key-value and key-scan"]);
  });
});

describe("a store that has only the tables of its catalog", () => {
  const CHANGE = "a change of the catalog: the store takes rows of a new column and a new table, and keeps the rows before it";
  /** An adapter that refuses a write to a table that it does not know. `follows` tells if it follows a change of the catalog. */
  const strict = (follows: boolean): StoreAdapter => {
    const stored = ({ tables }: Catalog): string[] => tables.map((table) => table.stored);
    let known = new Set([...stored(CONTRACT_CATALOG), ...stored(CATALOG_OF_CATALOG)]);
    return changed({}, (adapter) => ({
      write: async (batch, options) => {
        for (const { collection } of batch) if (!known.has(collection)) throw new Error("no such table");
        return adapter.write(batch, options);
      },
      reshape: async ({ after }) => {
        if (follows) known = new Set([...known, ...stored(after)]);
      },
    }));
  };

  it("passes when it follows the change, and fails only the case of the change when it does not", async () => {
    expect(await failures(() => strict(true))).toEqual({});
    expect(await failures(() => strict(false))).toEqual({ "define-container": "no such table", [CHANGE]: "no such table" });
  });
});

describe("a store with fewer capabilities", () => {
  // A store that writes no record has no row for the other cases.
  it("passes the case of one-record with the level none", async () => {
    const lines = CAPABILITY_IDS.filter((id) => builtOn(id).includes("one-record")).map((id) => [id, says("none")]);
    expect(Object.keys(await failures(() => changed(Object.fromEntries(lines))))).not.toContain("one-record");
  });

  it.each(CAPABILITY_IDS.filter((id) => id !== "one-record").map((id) => [id]))("passes with the level none for %s, and for each line that is built on it", async (capability) => {
    const lines = CAPABILITY_IDS.filter((id) => builtOn(id).includes(capability)).map((id) => [id, says("none")]);
    expect(await failures(() => changed(Object.fromEntries(lines)))).toEqual({});
  });

  it.each(CAPABILITY_IDS.filter((id) => id.startsWith("feature-") || id.startsWith("native-")).map((id) => [id]))("passes on an SQL store with the level none for %s, and for each line that is built on it", async (capability) => {
    const lines = CAPABILITY_IDS.filter((id) => builtOn(id).includes(capability)).map((id) => [id, says("none")]);
    expect(await failures(sqlWith(Object.fromEntries(lines)))).toEqual({});
  });

  it.each([...GRAPH_LINES, "commit", "define-drop", "define-container"] as CapabilityId[])("passes on a graph store with the level none for %s, and for each line that is built on it", async (capability) => {
    const lines = CAPABILITY_IDS.filter((id) => builtOn(id).includes(capability)).map((id) => [id, says("none")]);
    const failed = await failures(async (catalog) => {
      const adapter = await graphAdapter({ catalog, store: sqliteGraph() });
      return { ...adapter, capabilities: { ...adapter.capabilities, ...Object.fromEntries(lines) } };
    });
    expect(failed).toEqual({});
  });

  it("shows its namespaces with tables when it keeps only tables", async () => {
    const lines = { ...TABLES_ONLY, nested: says("none") };
    expect(await failures(() => changed(lines))).toEqual({});
    const refuses = (adapter: StoreAdapter): Partial<StoreAdapter> => ({
      write: async (batch, options) => {
        if (batch.some(({ collection }) => collection === "s-plots")) throw new Error("no such table");
        return adapter.write(batch, options);
      },
    });
    expect(await failures(() => changed(lines, refuses))).toEqual({ "define-namespace": "no such table" });
    // A store with no check of the links takes no new link. Its table in a namespace has none, and the suite still uses the table.
    const noLinks = { ...lines, ...Object.fromEntries(CAPABILITY_IDS.filter((id) => builtOn(id).includes("keys")).map((id) => [id, says("none")])) };
    expect(await failures(() => changed(noLinks))).toEqual({});
    expect(await failures(() => changed(noLinks, refuses))).toEqual({ "define-namespace": "no such table" });
  });

  it("fails the case of the namespaces when it keeps only tables, and does not check a link from a namespace", async () => {
    const failed = await failures(() => changed({ ...TABLES_ONLY, nested: says("none"), keys: says("store") }));
    expect(failed["define-namespace"]).toMatch(/a link from a namespace to a missing row/);
  });

  it("passes when it stops a bad change with its own error, and not with a list of the bad rows", async () => {
    let stops = 0;
    const create = (catalog: Catalog): StoreAdapter => {
      const adapter = sqliteAdapter({ catalog, now: () => clock.time });
      const reshape = async (change: StoreReshape): Promise<void> => {
        await adapter.reshape!(change)!.catch(() => {
          stops += 1;
          throw new Error("the store keeps its rows");
        });
      };
      return { ...adapter, reshape };
    };
    expect(await failures(create)).toEqual({});
    expect(stops).toBeGreaterThan(0);
  });
});
