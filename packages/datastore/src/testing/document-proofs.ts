/** The proofs of the group `document`. The catalog of each store has the containers from the start. */

import { rejects } from "@mark1russell7/rigor-testkit";
import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import type { ContainerRecord, FieldRecord, ValueType } from "../catalog/shapes.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import type { DocumentEntry, Documents, DocumentValue } from "../contract/documents.js";
import { documentForms } from "../document/form.js";
import { CONTRACT_CATALOG } from "./fixtures.js";
import { refused, rejectsWith, type Proof, type ProofContext, type Proofs } from "./proof.js";

/** This function makes a container. Its stored name is not its name, so a store that reads a name of a person fails. */
const container = (name: string, settings: Partial<ContainerRecord> = {}): ContainerRecord => ({ id: `ctr-${name.padEnd(10, "0")}`, shape: "document", name, title: name, stored: `s-${name}`, ...settings });

/** This function makes a field of a container, from its path. */
function field(owner: string, path: string, value: ValueType, required = false): FieldRecord {
  const parts = path.split("/");
  const id = (names: readonly string[]): string => `fld-${`${owner.slice(0, 3)}${names.join("")}`.slice(0, 10).padEnd(10, "0")}`;
  return {
    id: id(parts),
    container: `ctr-${owner.padEnd(10, "0")}`,
    ...(parts.length === 1 ? {} : { parent: id(parts.slice(0, -1)) }),
    kind: "field",
    name: parts.at(-1)!,
    stored: `s_${parts.at(-1)!}`,
    value,
    order: 0,
    ...(required ? { required } : {}),
  };
}

const TEXT: ValueType = { type: "string" };
const ORDERS = "ctr-orders0000";

/** The fields of a container with nested documents. */
const nested = (owner: string): FieldRecord[] => [
  field(owner, "title", TEXT, true),
  field(owner, "total", { type: "number" }),
  field(owner, "buyer", { type: "object" }),
  field(owner, "buyer/mail", TEXT, true),
  field(owner, "lines", { type: "array", items: { type: "object" } }),
  field(owner, "lines/sku", TEXT, true),
  field(owner, "lines/n", { type: "integer" }),
  field(owner, "more", {}),
];

/** The catalog of the proofs of documents. */
export const DOCUMENTS_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  containers: [
    container("orders"),
    container("free"),
    container("drafts", { timeLimit: { seconds: 1 } }),
    container("offers", { timeLimit: { seconds: 60, field: "fld-offday0000" } }),
    container("lasts", { sizeLimit: { bytes: 100_000, records: 2 } }),
    container("readings", { timeField: "fld-reaat00000" }),
  ],
  fields: [...nested("orders"), field("offers", "day", { type: "string", format: "date" }), field("readings", "at", TEXT, true), field("readings", "level", { type: "number" })],
  keys: [{ id: "key-mail000000", container: ORDERS, name: "mail", fields: ["fld-ordbuyerma"] }],
  indexes: [
    { id: "idx-sku0000000", container: ORDERS, name: "sku", fields: ["fld-ordlinessk", "fld-ordlinesn0"], kind: "value" },
    { id: "idx-words00000", container: ORDERS, name: "words", fields: ["fld-ordtitle00", "fld-ordlinessk"], kind: "text" },
  ],
  rules: [
    { id: "rul-total00000", container: ORDERS, name: "total", field: "fld-ordtotal00", schema: { minimum: 0 } },
    { id: "rul-buyer00000", container: ORDERS, name: "buyer", schema: { dependentRequired: { "fld-ordtotal00": ["fld-ordbuyer00"] } } },
  ],
};

const order = (title: string, mail?: string, more: DocumentValue = {}): DocumentValue => ({ s_title: title, ...(mail === undefined ? {} : { s_buyer: { s_mail: mail } }), ...more });
const FULL = order("A red kite", "ada@example.com", { s_total: 12.5, s_lines: [{ s_sku: "k-1", s_n: 2 }, { s_sku: "k-2", s_n: null }], s_more: { deep: [1, { x: null }], "a b": "c" } });

const ids = (entries: readonly DocumentEntry[]): string[] => entries.map(({ id }) => id);

/** This function makes the proof of a line. The function `call` uses the capability of the line one time. */
const proof = (capability: CapabilityId, has: (store: Datastore<Catalog>, context: ProofContext) => Promise<void>, call?: (documents: (name: string) => Documents) => unknown): Proof => ({
  catalog: DOCUMENTS_CATALOG,
  has,
  ...(call === undefined ? {} : { lacks: (store: Datastore<Catalog>) => refused(() => call((name) => store.documents(name)), capability) }),
});

/** The documents that break the types or the rules of the container `orders`, each with its problem in words. */
const BAD: readonly (readonly [what: string, value: DocumentValue])[] = [
  ["no required value", {}],
  ["a wrong type", order("a", undefined, { s_more: 1, s_lines: "k-1" })],
  ["a missing nested value", order("a", undefined, { s_buyer: {} })],
  ["a wrong value in a list", order("a", undefined, { s_lines: [{ s_sku: "k-1" }, { s_sku: 5 }] })],
  ["a number with a part", order("a", undefined, { s_lines: [{ s_sku: "k-1", s_n: 1.5 }] })],
  ["a value with no field", order("a", undefined, { s_other: 1 })],
  ["a number below the minimum", order("a", "a@example.com", { s_total: -1 })],
];

/** This function changes the definitions of an open store. It makes a container with nested fields and a key, and then it drops the container. */
async function definitions(store: Datastore<Catalog>): Promise<void> {
  const { catalog } = store;
  const take = async (next: Catalog): Promise<boolean> => store.change([next]).then(({ ok }) => ok, () => false);
  const made: Catalog = { ...catalog, containers: [...catalog.containers!, container("parcels")], fields: [...catalog.fields!, ...nested("parcels")] };
  assert.equal(await take(made), true, "a new container with nested fields");
  const parcels = store.documents("parcels");
  await parcels.set("a", order("one", "same@example.com"));
  await parcels.set("b", order("two", "same@example.com"));
  await rejectsWith("BAD_ROWS", "a bad document of a new container", () => parcels.set("c", { s_title: 1 }));
  const rule = { id: "rul-long000000", container: "ctr-parcels000", name: "long", field: "fld-partitle00", schema: { minLength: 4 } };
  assert.equal(await take({ ...made, rules: [...made.rules!, rule] }), false, "a rule that two documents break");
  const can = (...lines: readonly CapabilityId[]): boolean => lines.every((line) => store.capabilities[line].level !== "none");
  if (!can("define-drop")) return;
  // The core reads the documents of the container before a new key.
  if (can("document-key", "document-list")) {
    const key = { id: "key-parcels000", container: "ctr-parcels000", name: "mail", fields: ["fld-parbuyerma"] };
    assert.equal(await take({ ...made, keys: [...made.keys!, key] }), false, "a key that two documents have");
    await parcels.set("b", order("two", "other@example.com"));
    assert.equal(await take({ ...made, keys: [...made.keys!, key] }), true, "a key after the correction");
    await rejectsWith("BAD_ROWS", "a value of the new key two times", () => parcels.set("c", order("three", "same@example.com")));
    assert.equal(await take({ ...store.catalog, keys: store.catalog.keys!.map((one) => (one.id === key.id ? { ...one, dropped: true as const } : one)) }), true, "a dropped key");
    await parcels.set("c", order("three", "same@example.com"));
  }
  const live = store.catalog;
  const drop = <T extends { readonly dropped?: true }>(one: T): T => ({ ...one, dropped: true });
  const inParcels = <T extends { readonly container: string; readonly dropped?: true }>(one: T): T => (one.container === "ctr-parcels000" ? drop(one) : one);
  const gone: Catalog = { ...live, containers: live.containers!.map((one) => (one.name === "parcels" ? drop(one) : one)), fields: live.fields!.map(inParcels), keys: live.keys!.map(inParcels) };
  assert.equal(await take(gone), true, "a dropped container");
  await rejectsWith("NO_TABLE", "a read of a dropped container", () => parcels.get("a"));
  // The core reads the documents of a restored container, because they can have an old form.
  assert.equal(await take({ ...live, keys: gone.keys! }), can("document-list"), "a restored container");
  if (can("document-list")) assert.deepEqual((await parcels.get("a"))?.value, order("one", "same@example.com"), "a document after the restore");
}

/** A query over the documents of the container `orders` with a path into an object and a step over a list. */
const LINES = {
  format: "document-query/1",
  lists: [{ path: "doc.lines", as: "line", kind: "left" }],
  where: { "doc.title": { $ne: "none" } },
  order: [{ column: "doc.title" }, { column: "line._place" }],
  select: [{ column: "doc._id", as: "id" }, { column: "doc.buyer.mail", as: "mail" }, { column: "line._place", as: "place" }, { column: "line.sku", as: "sku" }, { column: "line.n", as: "n" }],
};

/** The middle and a high value of the numbers of the lines. No store gets these totals, so the core does the query. */
const MIDDLE = {
  format: "document-query/1",
  lists: [{ path: "doc.lines", as: "line" }],
  group: { totals: [{ as: "middle", fn: "median", column: "line.n" }, { as: "high", fn: "percentile", percent: 75, column: "line.n" }] },
  select: [{ column: "middle" }, { column: "high" }],
};

/** The proofs of the documents. */
export const DOCUMENT_PROOFS: Proofs = {
  "nested": proof(
    "nested",
    async (store) => {
      const orders = store.documents("orders");
      await orders.set("a", FULL);
      await orders.set("b", order("A blue kite", undefined, { s_lines: [] }));
      await orders.set("c", order("none", undefined, { s_lines: [{ s_sku: "k-1", s_n: 5 }] }));
      assert.deepEqual(await orders.query(MIDDLE), { ok: true, columns: [{ name: "middle", type: "number" }, { name: "high", type: "number" }], rows: [{ middle: 3.5, high: 4.25 }] }, "the median and the percentile of a value in a list");
      const lines = await orders.query(LINES);
      assert.deepEqual(
        lines,
        {
          ok: true,
          columns: [{ name: "id", type: "text" }, { name: "mail", type: "text" }, { name: "place", type: "number" }, { name: "sku", type: "text" }, { name: "n", type: "number" }],
          rows: [
            { id: "b", mail: null, place: null, sku: null, n: null },
            { id: "a", mail: "ada@example.com", place: 0, sku: "k-1", n: 2 },
            { id: "a", mail: "ada@example.com", place: 1, sku: "k-2", n: null },
          ],
        },
        "a row for each item of a list, with the values of the document",
      );
      const { order: _order, where: _where, ...all } = LINES;
      const totals = await orders.query({ ...all, group: { by: ["line.sku"], totals: [{ as: "sum", fn: "sum", column: "line.n" }] }, order: [{ column: "sum", direction: "desc" }], limit: 1, select: [{ column: "line.sku", as: "sku" }, { column: "sum" }] });
      assert.deepEqual(totals.ok && totals.rows, [{ sku: "k-1", sum: 7 }], "a total over the items of all documents");
      const bad = await orders.query({ ...LINES, select: [{ column: "doc.lines.sku" }] });
      assert.equal(bad.ok, false, "a path through a list with no step over it");
    },
    (documents) => documents("orders").query(LINES),
  ),
  "document-value": proof(
    "document-value",
    async (store) => {
      const orders = store.documents("orders");
      await orders.set("a", FULL);
      assert.deepEqual((await orders.get("a"))?.value, FULL, "a nested document");
      assert.deepEqual([await orders.get("missing"), await store.documents("free").get("a")], [undefined, undefined], "a missing document, and a document of a different container");
      await orders.set("a", order("b"));
      assert.deepEqual((await orders.get("a"))?.value, order("b"), "the document after a second write");
      const free = store.documents("ctr-free000000");
      await free.set("x", { any: [[1], { $deep: true }] });
      assert.deepEqual((await free.get("x"))?.value, { any: [[1], { $deep: true }] }, "a document of a container with no fields");
      for (const [what, value] of BAD) await rejectsWith("BAD_ROWS", `a document with ${what}`, () => orders.set("bad", value));
      await rejectsWith("BAD_ROWS", "a document that breaks a rule of the full document", () => orders.set("bad", order("a", undefined, { s_total: 1 })));
      assert.equal(await orders.get("bad"), undefined, "the document after the refused writes");
      assert.deepEqual([await orders.delete("a"), await orders.delete("a"), await orders.get("a")], [true, false, undefined], "a delete, a second delete, and the document after them");
      if (store.capabilities["define-container"].level !== "none") await definitions(store);
    },
    (documents) => documents("orders"),
  ),
  "document-list": proof(
    "document-list",
    async (store) => {
      const free = store.documents("free");
      for (const id of ["b:1", "a:2", "a:10", "a:1", "B:1", "a%", "a_1"]) await free.set(id, { id });
      assert.deepEqual(ids(await free.list()), ["B:1", "a%", "a:1", "a:10", "a:2", "a_1", "b:1"], "all documents in the order of their ids");
      assert.deepEqual((await free.list({ prefix: "a:", limit: 1 })).map(({ value }) => value), [{ id: "a:1" }], "the first document of a prefix");
      assert.deepEqual(ids(await free.list({ prefix: "a", after: "a:1", limit: 2 })), ["a:10", "a:2"], "the second page of the documents");
    },
    (documents) => documents("free").list(),
  ),
  "document-swap": proof(
    "document-swap",
    async (store) => {
      const free = store.documents("free");
      await free.set("k", { n: 1 }, { expectedVersion: null });
      const { version } = (await free.get("k"))!;
      await rejectsWith("VERSION_CONFLICT", "a write that expects no document", () => free.set("k", { n: 0 }, { expectedVersion: null }));
      await free.set("k", { n: 2 }, { expectedVersion: version });
      await rejectsWith("VERSION_CONFLICT", "a write with an old version", () => free.set("k", { n: 0 }, { expectedVersion: version }));
      await rejectsWith("VERSION_CONFLICT", "a write that expects a document", () => free.set("missing", { n: 0 }, { expectedVersion: version }));
      for (const [what, id, expectedVersion] of [["a delete with an old version", "k", version], ["a delete that expects no document", "k", null], ["a delete that expects a document", "missing", version]] as const) await rejectsWith("VERSION_CONFLICT", what, () => free.delete(id, { expectedVersion }));
      assert.deepEqual([(await free.get("k"))?.value, await free.get("missing")], [{ n: 2 }, undefined], "the documents after the refused writes");
      await free.set("gone", {});
      const gone = (await free.get("gone"))!.version;
      assert.deepEqual([await free.delete("gone", { expectedVersion: gone }), await free.delete("gone", { expectedVersion: null }), await free.get("gone")], [true, false, undefined], "a delete with the current version, and a delete that expects no document");
      const now = (await free.get("k"))!.version;
      const both = await Promise.allSettled([3, 4].map((n) => free.set("k", { n }, { expectedVersion: now })));
      assert.deepEqual(both.map(({ status }) => status).sort(), ["fulfilled", "rejected"], "two writes at the same time with one version");
    },
    (documents) => documents("free").set("a", {}, { expectedVersion: null }),
  ),
  "document-key": proof("document-key", async (store) => {
    const orders = store.documents("orders");
    await orders.set("a", order("a", "ada@example.com"));
    await rejectsWith("BAD_ROWS", "a nested value of a key two times", () => orders.set("b", order("b", "ada@example.com")));
    await orders.set("a", order("a again", "ada@example.com"));
    for (const id of ["c", "d"]) await orders.set(id, order("no value of the key"));
    assert.deepEqual([(await orders.get("a"))?.value, await orders.get("b")], [order("a again", "ada@example.com"), undefined], "the documents after the refused write");
    await orders.delete("a");
    await orders.set("b", order("b", "ada@example.com"));
  }),
  "document-guard": proof("document-guard", async (store, { adapter }) => {
    const form = documentForms(store.catalog).get(ORDERS)!;
    // This write goes around the core, as a write of a different program does.
    const raw = adapter.documents!({ id: ORDERS, stored: form.stored }, () => form);
    for (const [what, value] of BAD) await rejects(() => raw.set("bad", value, {}), `the store must refuse a document with ${what}`);
    assert.equal(await raw.get("bad"), undefined, "the document after the refused writes");
    await raw.set("good", FULL, {});
    assert.deepEqual((await raw.get("good"))?.value, FULL, "a good document");
  }),
  "document-index": proof(
    "document-index",
    async (store) => {
      const found = (await store.documents("orders").indexes()).map(({ id, kind }) => `${kind} ${id}`).sort();
      assert.deepEqual(found, ["key key-mail000000", "text idx-words00000", "value idx-sku0000000"], "the indexes that the store holds");
      assert.deepEqual(await store.documents("free").indexes(), [], "the indexes of a container with no index");
      if (store.capabilities["define-container"].level === "none") return;
      const { catalog } = store;
      const more = { id: "idx-total00000", container: ORDERS, name: "total", fields: ["fld-ordtotal00"], kind: "value" as const };
      const next: Catalog = { ...catalog, indexes: [...catalog.indexes!.map((one) => (one.kind === "text" ? { ...one, dropped: true as const } : one)), more] };
      assert.equal((await store.change([next])).ok, true, "a change with a new index and a dropped index");
      const now = (await store.documents("orders").indexes()).map(({ id, kind }) => `${kind} ${id}`).sort();
      assert.deepEqual(now, ["key key-mail000000", "value idx-sku0000000", "value idx-total00000"], "the indexes after the change");
    },
    (documents) => documents("orders").indexes(),
  ),
  "document-search": proof(
    "document-search",
    async (store) => {
      const orders = store.documents("orders");
      await orders.set("a", FULL);
      await orders.set("b", order("A blue kite"));
      await orders.set("c", order("A boat", undefined, { s_lines: [{ s_sku: "red" }], s_more: "kite" }));
      const find = async (text: string): Promise<string[]> => ids(await orders.search(text)).sort();
      assert.deepEqual([await find("KITE"), await find("red"), await find("boat blue"), await find("kit"), await find(" - ")], [["a", "b"], ["a", "c"], ["b", "c"], [], []], "the documents of the words");
      assert.equal((await orders.search("kite", { limit: 1 })).length, 1, "the limit of a search");
      await rejectsWith("BAD_ROWS", "a search with no index of the words", () => store.documents("free").search("a"));
    },
    (documents) => documents("orders").search("a"),
  ),
  "document-expiry": proof(
    "document-expiry",
    async (store, { pass }) => {
      const [free, drafts, offers] = [store.documents("free"), store.documents("drafts"), store.documents("offers")];
      const there = async (): Promise<boolean[]> => [await free.get("short"), await free.get("renewed"), await drafts.get("a"), await offers.get("new")].map((one) => one !== undefined);
      for (const id of ["short", "renewed"]) await free.set(id, { id }, { seconds: 1 });
      await free.set("renewed", {});
      await drafts.set("a", {});
      await offers.set("new", { s_day: "2999-01-01" });
      await offers.set("old", { s_day: "1960-01-01" });
      assert.deepEqual([await there(), await offers.get("old")], [[true, true, true, true], undefined], "the documents before the end of the time, and a document with an old day");
      await rejectsWith("BAD_ROWS", "a time that is not a date", () => offers.set("bad", { s_day: "tomorrow" }));
      await pass(1_200);
      assert.deepEqual(await there(), [false, true, false, true], "the documents after the end of the time");
      if (store.capabilities["document-list"].level !== "none") assert.deepEqual(ids(await free.list()), ["renewed"], "the list after the end of the time");
      assert.equal(await free.delete("short"), false, "a delete of a document after its time");
      if (store.capabilities["document-swap"].level !== "none") await free.set("short", {}, { expectedVersion: null });
    },
    (documents) => documents("drafts").set("a", {}),
  ),
  "document-size": proof("document-size", async (store) => {
    const lasts = store.documents("lasts");
    for (const id of ["a", "b", "c"]) await lasts.set(id, { id });
    assert.deepEqual([await lasts.get("a"), (await lasts.get("b"))?.value, (await lasts.get("c"))?.value], [undefined, { id: "b" }, { id: "c" }], "the newest documents of the size");
    await rejectsWith("BAD_ROWS", "a second write of a document", () => lasts.set("c", {}));
    await rejectsWith("BAD_ROWS", "a delete of a document", () => lasts.delete("c"));
    if (store.capabilities["define-container"].level === "none") return;
    const sized = (records: number): Catalog => ({ ...store.catalog, containers: store.catalog.containers!.map((one) => (one.name === "lasts" ? { ...one, sizeLimit: { bytes: 100_000, records } } : one)) });
    assert.equal((await store.change([sized(3)])).ok, true, "a larger size");
    await lasts.set("d", {});
    assert.deepEqual([await lasts.get("b"), await lasts.get("c"), await lasts.get("d")].map((one) => one !== undefined), [true, true, true], "the documents after the larger size");
  }),
  "document-time": proof(
    "document-time",
    async (store) => {
      const readings = store.documents("readings");
      const at = (minute: number): string => `2026-01-01T00:0${minute}:00Z`;
      for (const minute of [3, 1, 2]) await readings.set(`r${minute}`, { s_at: at(minute), s_level: minute });
      assert.deepEqual((await readings.span()).map(({ value }) => value), [1, 2, 3].map((minute) => ({ s_at: at(minute), s_level: minute })), "the documents in the order of the time");
      assert.deepEqual(ids(await readings.span({ from: Date.parse(at(2)), to: Date.parse(at(3)) })), ["r2"], "the documents of a span");
      assert.deepEqual(ids(await readings.span({ limit: 2 })), ["r1", "r2"], "the first documents of a span");
      assert.deepEqual((await readings.get("r2"))?.value, { s_at: at(2), s_level: 2 }, "a document by its id");
      await rejectsWith("BAD_ROWS", "a second write of a document", () => readings.set("r1", { s_at: at(1) }));
      await rejectsWith("BAD_ROWS", "a document with no time", () => readings.set("r4", { s_level: 1 }));
      await rejectsWith("BAD_ROWS", "a span with no field of the time", () => store.documents("free").span());
    },
    (documents) => documents("readings").span(),
  ),
};
