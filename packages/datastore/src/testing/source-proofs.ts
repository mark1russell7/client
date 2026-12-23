/**
 * The proofs of the search, and of the rows that a system gives from a container. The rows are the events of a log, the values
 * of a series or the objects of a service.
 */

import assert from "node:assert/strict";
import type { Catalog, ColumnRecord } from "../catalog/records.js";
import type { ContainerRecord, FieldRecord } from "../catalog/shapes.js";
import type { DatastoreRow } from "../contract/adapter.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { SearchRequest } from "../contract/search.js";
import { CONTRACT_CATALOG, row } from "./fixtures.js";
import { refused, rejectsWith, rowsOf, set, type Proof, type ProofContext, type Proofs } from "./proof.js";

const NOTES_ID = "tbl-notes00000";
const TEXT_ID = CONTRACT_CATALOG.columns.find(({ table, name }) => table === NOTES_ID && name === "text")!.id;
const PLACE: ColumnRecord = { id: "col-noteplace0", table: NOTES_ID, name: "place", stored: "s_place", type: "vector", order: 2 };

/** The catalog of the proofs of the search: an index of words and an index of vectors on one table. */
export const SEARCH_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  columns: [...CONTRACT_CATALOG.columns, PLACE],
  indexes: [
    { id: "idx-words00000", container: NOTES_ID, name: "words", fields: [TEXT_ID], kind: "text" },
    { id: "idx-place00000", container: NOTES_ID, name: "place", fields: [PLACE.id], kind: "vector", model: { name: "small-1", dimensions: 2 } },
  ],
};

/** The notes of the searches. One note has no vector, and one note has no text. */
const NOTES: readonly DatastoreRow[] = [
  row("n1", { text: "Water the garden and the roses", place: [1, 0] }),
  row("n2", { text: "Roses, roses, roses", place: [0.6, 0.8] }),
  row("n3", { text: "Clean the kitchen", place: [-1, 0] }),
  row("n4", { text: "Buy ROSES" }),
  row("n5", { place: [0, 2] }),
];

/** This function makes the proof of a search from its requests, each with the ids of its rows. */
const searchProof = (capability: CapabilityId, cases: readonly (readonly [Omit<SearchRequest, "table">, ids: readonly string[]])[], more: Proof["has"] = async () => undefined): Proof => ({
  catalog: SEARCH_CATALOG,
  has: async (store, context) => {
    await context.fill("notes", NOTES);
    for (const [request, ids] of cases) assert.deepEqual((await store.search({ table: "notes", ...request })).rows.map(({ id }) => id), ids, `the rows of the search ${JSON.stringify(request)}`);
    await more(store, context);
  },
  lacks: (store) => refused(() => store.search({ table: "notes", ...cases[0]![0] }), capability),
});

const near = (values: readonly number[], limit?: number, model = "small-1"): Omit<SearchRequest, "table"> => ({ index: "place", vector: { model, values }, ...(limit === undefined ? {} : { limit }) });

const container = (shape: ContainerRecord["shape"], name: string, settings: Partial<ContainerRecord> = {}): ContainerRecord => ({ id: `ctr-${name.padEnd(10, "0")}`, shape, name, title: name, stored: `s-${name}`, ...settings });

/** This function makes a type of a container with its fields. The stored name of a field starts with `s_`, as a column of the suite. */
const typeOf = (owner: ContainerRecord, name: string, fields: Readonly<Record<string, Partial<FieldRecord>>>): FieldRecord[] => {
  const word = name.toLowerCase().replaceAll(/[^a-z]/g, "");
  const idOf = (text: string): string => `fld-${text.slice(0, 10).padEnd(10, "0")}`;
  const id = idOf(word);
  const parts = Object.entries(fields).map(([field, more], order): FieldRecord => ({ id: idOf(`${word.slice(-4)}${field}`), container: owner.id, parent: id, kind: "field", name: field, stored: field === "id" ? field : `s_${field}`, order, value: { type: "string" }, ...more }));
  return [{ id, container: owner.id, kind: "type", name, stored: name, order: 0 }, ...parts];
};

const LOG = container("event", "log");
const SERIES = container("time", "garden", { timeLimit: { seconds: 86_400 } });
const SERVICE = container("graphql", "service");

/** The catalog of the proofs of the rows of a container. */
export const SOURCES_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  containers: [LOG, SERIES, SERVICE],
  fields: [
    ...typeOf(LOG, "order.paid", { amount: { value: { type: "number" } }, method: {} }),
    ...typeOf(LOG, "order.sent", { method: {} }),
    ...typeOf(SERIES, "warmth", { bed: {} }),
    ...typeOf(SERVICE, "Author", { id: {}, name: {}, born: { value: { type: "integer" } } }),
    ...typeOf(SERVICE, "Book", { id: {}, title: {}, author: { value: { type: "object" }, of: "fld-author0000" } }),
  ],
};

const at = (time: string, cells: Readonly<Record<string, unknown>>): DatastoreRow["values"] => ({ ...row("", cells).values, $time: time });
const query = (table: string, parts: object): object => ({ format: "query/1", from: { table }, ...parts });

/** This function makes the proof of the rows of a container. `table` is a table of the container. */
const rowsProof = (capability: CapabilityId, table: string, has: Proof["has"]): Proof => ({
  catalog: SOURCES_CATALOG,
  has: has!,
  lacks: async (store) => {
    await refused(() => store.query(query(table, {})), capability);
    await refused(() => store.collection(table), capability);
  },
});

/** This function checks that a table takes no write, and that the refusal has a reason. */
const takesNoWrite = async (table: string, store: Parameters<NonNullable<Proof["has"]>>[0], value: DatastoreRow): Promise<void> => {
  await rejectsWith("READ_ONLY", `a write to ${table}`, () => store.write([set(table, value)]));
  await rejectsWith("READ_ONLY", `a delete from ${table}`, () => store.write([{ type: "delete", table, id: value.id }]));
};

/** This function gives the authors and the books of the proof to the store. */
async function books({ fill }: ProofContext): Promise<void> {
  await fill("author", [row("a1", { name: "Ada", born: 1815 }), row("a2", { name: "Mary", born: 1797 })]);
  await fill("book", [row("b1", { title: "Notes", author: "a1" }), row("b2", { title: "Letters", author: "a1" }), row("b3", { title: "The Last Man", author: "a2" }), row("b4", { title: "Lost" })]);
}

/** The proofs of the search and of the rows of the containers. */
export const SOURCE_PROOFS: Proofs = {
  "search": searchProof("search", [
    [{ index: "words", words: "rose garden roses" }, ["n1", "n2", "n4"]],
    [{ index: "words", words: "roses", limit: 1 }, ["n2"]],
    [{ index: "idx-words00000", words: "KITCHEN" }, ["n3"]],
    [{ index: "words", words: "nothing" }, []],
  ]),
  "vector": searchProof("vector", [
    [near([1, 0]), ["n1", "n2", "n5", "n3"]],
    [near([0, 9], 2), ["n5", "n2"]],
  ], async (store) => {
    await rejectsWith("WRONG_MODEL", "a vector of a different model", () => store.search({ table: "notes", ...near([1, 0], 1, "large-1") }));
    await rejectsWith("WRONG_MODEL", "a vector of a different length", () => store.search({ table: "notes", ...near([1, 0, 0]) }));
  }),
  "event-rows": rowsProof("event-rows", "order-paid", async (store, { fill }) => {
    const paid = [
      { id: "e1", values: { ...at("2026-01-02T08:00:00.000Z", { amount: 5, method: "card" }), $subject: "order/1" } },
      { id: "e2", values: { ...at("2026-01-02T09:00:00.000Z", { amount: 7, method: "cash" }), $subject: "order/2" } },
    ];
    await fill("order-paid", paid);
    await fill("order-sent", [{ id: "e3", values: { ...at("2026-01-03T08:00:00.000Z", { method: "ship" }), $subject: "order/1" } }]);
    const types = query("log", { group: { by: ["log.type"], totals: [{ as: "events", fn: "count" }] }, order: [{ column: "log.type" }], select: [{ column: "log.type", as: "type" }, { column: "events" }] });
    assert.deepEqual(await rowsOf(store, types), [{ type: "order.paid", events: 2 }, { type: "order.sent", events: 1 }], "the count of the events of each type");
    const one = query("log", { where: { "log.type": "order.sent", "log.subject": "order/1" }, select: [{ column: "log._id", as: "id" }] });
    assert.deepEqual(await rowsOf(store, one), [{ id: "e3" }], "the events of a type and a subject");
    const cards = query("order-paid", { where: { "order-paid.method": "card", "order-paid.time": { $lt: "2026-01-02T08:30:00.000Z" } }, select: [{ column: "order-paid.amount", as: "amount" }, { column: "order-paid.subject", as: "subject" }] });
    assert.deepEqual(await rowsOf(store, cards), [{ amount: 5, subject: "order/1" }], "the events of a type with a filter on their data");
    for (const table of ["log", "order-paid"]) await takesNoWrite(table, store, paid[0]!);
    assert.equal((await store.collection("order-paid").getAll()).length, 2, "the count of the events after the refused writes");
  }),
  "time-rows": rowsProof("time-rows", "warmth", async (store, { fill }) => {
    const value = (id: string, time: string, number: number, bed: string): DatastoreRow => ({ id, values: { ...at(time, { bed }), $value: number } });
    const points = [value("v1", "2026-01-02T08:10:00.000Z", 10, "a"), value("v2", "2026-01-02T08:50:00.000Z", 14, "a"), value("v3", "2026-01-02T09:00:00.000Z", 20, "a"), value("v4", "2026-01-02T08:20:00.000Z", 99, "b")];
    await fill("warmth", points);
    const hours = query("warmth", { where: { "warmth.bed": "a" }, group: { by: ["warmth.hour"], totals: [{ as: "mean", fn: "mean", column: "warmth.value" }] }, order: [{ column: "warmth.hour" }], select: [{ column: "warmth.hour", as: "hour" }, { column: "mean" }] });
    assert.deepEqual(await rowsOf(store, hours), [{ hour: "2026-01-02T08:00Z", mean: 12 }, { hour: "2026-01-02T09:00Z", mean: 20 }], "the average of each hour");
    const later = query("warmth", { where: { "warmth.time": { $gte: "2026-01-02T08:50:00.000Z" }, "warmth.day": "2026-01-02" }, order: [{ column: "warmth.time" }], select: [{ column: "warmth.value", as: "value" }] });
    assert.deepEqual(await rowsOf(store, later), [{ value: 14 }, { value: 20 }], "the values from a time on");
    await takesNoWrite("warmth", store, points[0]!);
  }),
  "type-rows": rowsProof("type-rows", "book", async (store, context) => {
    await books(context);
    const by = query("book", {
      joins: [{ table: "author", on: [{ left: "book.author", right: "author._id" }] }],
      where: { "author.born": { $gt: 1800 } },
      order: [{ column: "book.title" }],
      select: [{ column: "book.title", as: "title" }, { column: "author.name", as: "author" }],
    });
    assert.deepEqual(await rowsOf(store, by), [{ title: "Letters", author: "Ada" }, { title: "Notes", author: "Ada" }], "the objects of a query with a filter and a link");
    assert.deepEqual(await store.collection("book").get("b4"), row("b4", { title: "Lost" }), "an object with no link");
    assert.equal(await store.collection("author").get("b4"), undefined, "an object of a different type");
  }),
};
