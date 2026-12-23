/** The proofs of the group `graph`. The catalog of each store has the container from the start. */

import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import type { FieldRecord, RelationRecord, ValueType } from "../catalog/shapes.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import type { DocumentValue } from "../contract/documents.js";
import type { EdgeInput, GraphData } from "../contract/graphs.js";
import { CONTRACT_CATALOG } from "./fixtures.js";
import { refused, rejectsWith, type Proof, type Proofs } from "./proof.js";

const FAMILY = "ctr-family0000";
const TEXT: ValueType = { type: "string" };
const idOf = (prefix: string, ...names: readonly string[]): string => `${prefix}-${names.map((name) => name.slice(0, 5)).join("").padEnd(10, "0")}`;

/** This function makes a kind of nodes or edges. Its stored name is not its name, so a store that reads a name of a person fails. */
const kind = (name: string, type: "node" | "edge"): FieldRecord => ({ id: idOf("fld", name), container: FAMILY, kind: type, name, stored: `k-${name}`, order: 0 });
/** This function makes a field of a kind, or a field in a different field. */
const field = (owner: string, name: string, value: ValueType, required = false, parent = idOf("fld", owner)): FieldRecord => ({ id: idOf("fld", owner, name), container: FAMILY, parent, kind: "field", name, stored: `s_${name}`, value, order: 0, ...(required ? { required } : {}) });
const relation = (name: string, left: string, right: string, via: string, cardinality: RelationRecord["cardinality"]): RelationRecord => ({ id: idOf("rel", name), name, left: { container: FAMILY, part: idOf("fld", left) }, right: { container: FAMILY, part: idOf("fld", right) }, via: idOf("fld", via), cardinality });

/** The catalog of the proofs of graphs. */
export const GRAPH_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  containers: [{ id: FAMILY, shape: "graph", name: "family", title: "family", stored: "s-family" }],
  fields: [
    kind("person", "node"),
    kind("firm", "node"),
    kind("knows", "edge"),
    kind("likes", "edge"),
    kind("hires", "edge"),
    kind("leads", "edge"),
    field("person", "name", TEXT, true),
    field("person", "mail", TEXT),
    field("person", "age", { type: "integer" }),
    field("person", "home", { type: "object" }),
    field("person", "town", TEXT, true, idOf("fld", "person", "home")),
    field("firm", "name", TEXT),
    field("knows", "since", { type: "integer" }, true),
    field("knows", "code", TEXT),
  ],
  keys: [
    { id: "key-mail000000", container: FAMILY, name: "mail", fields: [idOf("fld", "person", "mail")] },
    { id: "key-code000000", container: FAMILY, name: "code", fields: [idOf("fld", "knows", "code")] },
  ],
  indexes: [
    { id: "idx-town000000", container: FAMILY, name: "town", fields: [idOf("fld", "person", "town"), idOf("fld", "person", "age")], kind: "value" },
    { id: "idx-since00000", container: FAMILY, name: "since", fields: [idOf("fld", "knows", "since")], kind: "value" },
  ],
  rules: [{ id: "rul-age0000000", container: FAMILY, name: "age", field: idOf("fld", "person", "age"), schema: { minimum: 0 } }],
  relations: [
    relation("knows", "person", "person", "knows", "many-to-many"),
    relation("likes", "person", "person", "likes", "many-to-many"),
    relation("picks", "person", "firm", "likes", "many-to-many"),
    relation("hires", "firm", "person", "hires", "one-to-many"),
    relation("leads", "person", "firm", "leads", "one-to-one"),
  ],
};

const person = (name: string, more: DocumentValue = {}): DocumentValue => ({ s_name: name, ...more });
const at = (kindName: string, id: string) => ({ kind: kindName, id });
const between = (from: string, to: string, value?: DocumentValue): EdgeInput => ({ from: at("person", from), to: at("person", to), ...(value === undefined ? {} : { value }) });
const ids = (entries: readonly { readonly id: string }[]): string[] => entries.map(({ id }) => id);

/** This function gives the test of some lines of the list of a store. */
const canOf =
  (store: Datastore<Catalog>) =>
  (...lines: readonly CapabilityId[]): boolean =>
    lines.every((line) => store.capabilities[line].level !== "none");

/** This function makes three persons and one firm. */
async function people(graph: GraphData): Promise<void> {
  for (const id of ["a", "b", "c"]) await graph.nodes("person").set(id, person(id));
  await graph.nodes("firm").set("f", {});
}

/** This function makes the proof of a line. The function `call` uses the capability of the line one time. The core makes no such call for a key and for the ends. */
const proof = (capability: CapabilityId, has: (graph: GraphData, store: Datastore<Catalog>) => Promise<void>, call?: (graph: () => GraphData) => unknown): Proof => ({
  catalog: GRAPH_CATALOG,
  has: (store) => has(store.graph("family"), store),
  ...(call === undefined ? {} : { lacks: (store: Datastore<Catalog>) => refused(() => call(() => store.graph("family")), capability) }),
});

/** The nodes that break the types or the rules of the kind `person`, each with its problem in words. */
const BAD: readonly (readonly [what: string, value: DocumentValue])[] = [
  ["no required value", {}],
  ["a wrong type", person("a", { s_age: "1" })],
  ["a missing nested value", person("a", { s_home: {} })],
  ["a value with no field", person("a", { s_other: 1 })],
  ["a number below the minimum", person("a", { s_age: -1 })],
];

const drop = <T extends { readonly dropped?: true }>(one: T): T => ({ ...one, dropped: true });

/** This function changes the definitions of an open store: a new kind of nodes, a new kind of edges, and a stricter relation. */
async function definitions(store: Datastore<Catalog>): Promise<void> {
  const { catalog } = store;
  const can = canOf(store);
  const take = async (next: Catalog): Promise<boolean> => (await store.change([next])).ok;
  const made: Catalog = { ...catalog, fields: [...catalog.fields!, kind("pet", "node"), kind("owns", "edge"), field("pet", "name", TEXT, true)], relations: [...catalog.relations!, relation("owns", "person", "pet", "owns", "many-to-many")] };
  assert.equal(await take(made), true, "a new kind of nodes and a new kind of edges");
  const graph = store.graph(FAMILY);
  const [pets, owns] = [graph.nodes("pet"), graph.edges("owns")];
  await pets.set("p", { s_name: "Rex" });
  await rejectsWith("BAD_ROWS", "a bad node of a new kind", () => pets.set("q", {}));
  await graph.nodes("person").set("z", person("z"));
  await graph.nodes("person").set("y", person("y"));
  for (const id of ["y", "z"]) await owns.set(`${id}p`, { from: at("person", id), to: at("pet", "p") });
  await rejectsWith("BAD_ROWS", "an edge of a new kind between wrong kinds", () => owns.set("w", between("z", "y")));
  if (!can("define-drop", "graph-list")) return;
  const rule = { id: "rul-long000000", container: FAMILY, name: "long", field: idOf("fld", "pet", "name"), schema: { minLength: 4 } };
  assert.equal(await take({ ...made, rules: [...made.rules!, rule] }), false, "a rule that one node breaks");
  const one: Catalog = { ...made, relations: made.relations!.map((own) => (own.name === "owns" ? { ...own, cardinality: "one-to-many" } : own)) };
  assert.equal(await take(one), false, "a relation with one node, when two edges have it");
  const undone: Catalog = { ...made, relations: made.relations!.map((own) => (own.name === "owns" ? drop(own) : own)) };
  assert.equal(await take(undone), false, "a drop of a relation with edges");
  await owns.delete("yp");
  assert.equal(await take(one), true, "a relation with one node after the correction");
  await rejectsWith("BAD_ROWS", "a second edge of the one node", () => owns.set("yp", { from: at("person", "y"), to: at("pet", "p") }));
  const isNew = ({ id }: { readonly id: string }): boolean => [idOf("fld", "pet"), idOf("fld", "pet", "name"), idOf("fld", "owns"), idOf("rel", "owns")].includes(id);
  const without = <T extends { readonly id: string; readonly dropped?: true }>(list: readonly T[]): T[] => list.map((own) => (isNew(own) ? drop(own) : own));
  assert.equal(await take({ ...one, fields: without(one.fields!), relations: without(one.relations!) }), true, "a drop of the two kinds");
  await rejectsWith("NO_TABLE", "a read of a dropped kind", () => pets.get("p"));
  assert.equal(await graph.nodes("person").delete("z"), true, "a delete of a node of an edge of a dropped kind");
  await graph.nodes("person").set("z", person("z"));
  assert.equal(await take(one), true, "a restore of the two kinds");
  const kept = await owns.get("zp");
  assert.deepEqual([(await pets.get("p"))?.value, kept?.from, kept?.to], [{ s_name: "Rex" }, at(idOf("fld", "person"), "z"), at(idOf("fld", "pet"), "p")], "the node and the edge after the restore");
}

/** The proofs of the graphs. */
export const GRAPH_PROOFS: Proofs = {
  "graph-value": proof(
    "graph-value",
    async (graph, store) => {
      const [persons, firms, knows, likes] = [graph.nodes("person"), graph.nodes("firm"), graph.edges("knows"), graph.edges("likes")];
      const full = person("Ada", { s_mail: "ada@example.com", s_age: 36, s_home: { s_town: "Bern" } });
      await persons.set("a", full);
      await persons.set("b", person("Bob"));
      await firms.set("a", { s_name: "Kites" });
      const [ada, kites] = [await persons.get("a"), await firms.get("a")];
      assert.deepEqual([ada?.id, ada?.value, kites?.value, await persons.get("none")], ["a", full, { s_name: "Kites" }, undefined], "two nodes with one id in two kinds");
      for (const [what, value] of BAD) await rejectsWith("BAD_ROWS", `a node with ${what}`, () => persons.set("a", value));
      assert.deepEqual(await persons.get("a"), ada, "the node after the refused writes");
      await persons.set("b", person("Bo"));
      assert.deepEqual((await persons.get("b"))?.value, person("Bo"), "a node after its second write");

      const [Person, Firm] = [idOf("fld", "person"), idOf("fld", "firm")];
      await knows.set("ab", between("a", "b", { s_since: 2001 }));
      const edge = await knows.get("ab");
      assert.deepEqual([edge?.from, edge?.to, edge?.value], [at(Person, "a"), at(Person, "b"), { s_since: 2001 }], "an edge with its ends");
      assert.deepEqual([await knows.get("none"), await likes.get("ab")], [undefined, undefined], "an edge that is not there");
      await rejectsWith("BAD_ROWS", "an edge with no required value", () => knows.set("ba", between("b", "a")));
      await rejectsWith("BAD_ROWS", "an edge between two wrong kinds", () => knows.set("af", { from: at("person", "a"), to: at("firm", "a"), value: { s_since: 1 } }));
      await rejectsWith("BAD_ROWS", "an edge in the wrong direction", () => likes.set("fa", { from: at("firm", "a"), to: at("person", "a") }));
      await rejectsWith("BAD_ROWS", "an edge to a kind that is not there", () => likes.set("fa", { from: at("person", "a"), to: at("town", "a") }));

      // The kind has two relations, and an edge can move from one to the other.
      await likes.set("x", between("a", "b"));
      await likes.set("x", { from: at("person", "b"), to: at("firm", "a") });
      const moved = await likes.get("x");
      assert.deepEqual([moved?.from, moved?.to], [at(Person, "b"), at(Firm, "a")], "an edge after a move to a different relation");
      assert.deepEqual([await likes.delete("x"), await likes.delete("x"), await likes.get("x")], [true, false, undefined], "a delete of an edge");
      assert.deepEqual([await knows.delete("ab"), await persons.delete("b"), await persons.delete("b"), await persons.get("b")], [true, true, false, undefined], "a delete of a node");
      if (canOf(store)("define-container")) await definitions(store);
    },
    (graph) => graph().nodes("person").get("a"),
  ),
  "graph-ends": proof(
    "graph-ends",
    async (graph) => {
      await people(graph);
      const [knows, hires, leads] = [graph.edges("knows"), graph.edges("hires"), graph.edges("leads")];
      await rejectsWith("BAD_ROWS", "an edge with no node at its end", () => knows.set("ax", between("a", "x", { s_since: 1 })));
      assert.equal(await knows.get("ax"), undefined, "the edge after the refused write");
      await knows.set("ab", between("a", "b", { s_since: 1 }));
      for (const id of ["a", "b"]) await rejectsWith("BAD_ROWS", `a delete of the node ${id} of an edge`, () => graph.nodes("person").delete(id));
      assert.notEqual(await graph.nodes("person").get("a"), undefined, "the node after the refused delete");
      // A write of a node keeps its edges.
      await graph.nodes("person").set("a", person("new"));
      assert.notEqual(await knows.get("ab"), undefined, "the edge after a write of its node");

      await graph.nodes("firm").set("g", {});
      const hire = (firm: string, id: string): EdgeInput => ({ from: at("firm", firm), to: at("person", id) });
      const lead = (id: string, firm: string): EdgeInput => ({ from: at("person", id), to: at("firm", firm) });
      await hires.set("1", hire("f", "a"));
      await hires.set("2", hire("f", "b"));
      await hires.set("1", hire("f", "a"));
      await rejectsWith("BAD_ROWS", "a second firm of a person", () => hires.set("3", hire("g", "a")));
      await hires.set("1", hire("f", "c"));
      await hires.set("3", hire("g", "a"));
      await leads.set("1", lead("a", "f"));
      await rejectsWith("BAD_ROWS", "a second firm that a person leads", () => leads.set("2", lead("a", "g")));
      await rejectsWith("BAD_ROWS", "a second person that leads a firm", () => leads.set("2", lead("b", "f")));
      await leads.delete("1");
      await leads.set("2", lead("b", "f"));
      assert.deepEqual((await leads.get("2"))?.from.id, "b", "an edge after a delete of the edge of its node");
    },
  ),
  "graph-list": proof(
    "graph-list",
    async (graph) => {
      await people(graph);
      const [persons, likes] = [graph.nodes("person"), graph.edges("likes")];
      // An order of the UTF-16 units puts the last id before the id with U+FF5E.
      for (const id of ["ab", "\u{FF5E}", "\u{1F600}"]) await persons.set(id, person(id));
      assert.deepEqual(ids(await persons.list()), ["a", "ab", "b", "c", "\u{FF5E}", "\u{1F600}"], "the nodes in the order of the code points");
      assert.deepEqual(ids(await persons.list({ after: "a", limit: 2 })), ["ab", "b"], "a page of the nodes");
      assert.deepEqual(ids(await persons.list({ prefix: "a" })), ["a", "ab"], "the nodes with a prefix");
      assert.deepEqual(ids(await persons.list({ prefix: "a", after: "a" })), ["ab"], "a page with a prefix");
      for (const [id, to] of [["4", at("firm", "f")], ["1", at("firm", "f")], ["3", at("person", "b")], ["2", at("person", "c")]] as const) await likes.set(id, { from: at("person", "a"), to });
      const page = await likes.list({ limit: 3 });
      assert.deepEqual(page.map(({ id, to }) => [id, to.id]), [["1", "f"], ["2", "c"], ["3", "b"]], "a page of the edges of two relations");
      assert.deepEqual(ids(await likes.list({ after: "3" })), ["4"], "the last page of the edges");
      assert.deepEqual(await graph.edges("knows").list(), [], "a kind with no edge");
    },
    (graph) => graph().nodes("person").list(),
  ),
  "graph-swap": proof(
    "graph-swap",
    async (graph) => {
      const persons = graph.nodes("person");
      await persons.set("a", person("one"), { expectedVersion: null });
      await rejectsWith("VERSION_CONFLICT", "a write of a new node that is there", () => persons.set("a", person("two"), { expectedVersion: null }));
      const first = (await persons.get("a"))!;
      await persons.set("a", person("two"), { expectedVersion: first.version });
      await rejectsWith("VERSION_CONFLICT", "a write with an old version", () => persons.set("a", person("three"), { expectedVersion: first.version }));
      await rejectsWith("VERSION_CONFLICT", "a version of a node that is not there", () => persons.set("b", person("b"), { expectedVersion: first.version }));
      assert.deepEqual([(await persons.get("a"))?.value, await persons.get("b")], [person("two"), undefined], "the nodes after the refused writes");
      await persons.set("b", person("b"));
      const likes = graph.edges("likes");
      await likes.set("1", between("a", "b"), { expectedVersion: null });
      const old = (await likes.get("1"))!;
      await likes.set("1", between("b", "a"), { expectedVersion: old.version });
      await rejectsWith("VERSION_CONFLICT", "a write of an edge with the version of its old ends", () => likes.set("1", between("a", "a"), { expectedVersion: old.version }));
    },
    (graph) => graph().nodes("person").set("a", person("a"), { expectedVersion: null }),
  ),
  "graph-key": proof(
    "graph-key",
    async (graph, store) => {
      const [persons, knows] = [graph.nodes("person"), graph.edges("knows")];
      const mail = (name: string): DocumentValue => person(name, { s_mail: "one@example.com" });
      await persons.set("a", mail("a"));
      await persons.set("a", mail("new"));
      await rejectsWith("BAD_ROWS", "the values of a key two times", () => persons.set("b", mail("b")));
      assert.equal(await persons.get("b"), undefined, "the node after the refused write");
      await persons.set("b", person("b"));
      await persons.set("c", person("c"));
      await persons.set("a", person("a"));
      await persons.set("b", mail("b"));
      await persons.delete("b");
      await persons.set("a", mail("a"));
      await knows.set("1", between("a", "c", { s_since: 1, s_code: "x" }));
      await rejectsWith("BAD_ROWS", "the values of a key of the edges two times", () => knows.set("2", between("c", "a", { s_since: 1, s_code: "x" })));
      const can = canOf(store);
      // The core reads the nodes before a new key.
      if (!can("commit", "graph-list")) return;
      const key = { id: "key-age0000000", container: FAMILY, name: "age", fields: [idOf("fld", "person", "age")] };
      const next: Catalog = { ...store.catalog, keys: [...store.catalog.keys!, key] };
      await persons.set("a", person("a", { s_age: 7 }));
      await persons.set("c", person("c", { s_age: 7 }));
      assert.equal((await store.change([next])).ok, false, "a new key that two nodes have");
      await persons.set("c", person("c", { s_age: 8 }));
      assert.equal((await store.change([next])).ok, true, "a new key after the correction");
      await rejectsWith("BAD_ROWS", "a value of the new key two times", () => persons.set("b", person("b", { s_age: 7 })));
      if (!can("define-drop")) return;
      assert.equal((await store.change([{ ...next, keys: next.keys!.map((one) => (one.id === key.id ? drop(one) : one)) }])).ok, true, "a dropped key");
      await persons.set("b", person("b", { s_age: 7 }));
    },
  ),
  "graph-index": proof(
    "graph-index",
    async (graph, store) => {
      const [persons, knows] = [graph.nodes("person"), graph.edges("knows")];
      const from = (town: string, age: number): DocumentValue => person("n", { s_home: { s_town: town }, s_age: age });
      for (const [id, town, age] of [["d", "Bern", 7], ["b", "Bern", 7], ["a", "Bern", 7], ["c", "Bern", 70], ["e", "Rome", 7]] as const) await persons.set(id, from(town, age));
      await persons.set("f", person("f"));
      assert.deepEqual(ids(await persons.find("town", ["Bern", 7])), ["a", "b", "d"], "the nodes with the values of an index");
      assert.deepEqual(ids(await persons.find("idx-town000000", ["Bern", 7], { after: "a", limit: 1 })), ["b"], "a page of the nodes of an index");
      assert.deepEqual((await persons.find("town", ["Rome", 7])).map(({ value }) => value), [from("Rome", 7)], "the value of a node of an index");
      await persons.set("b", from("Rome", 7));
      await persons.delete("d");
      assert.deepEqual([ids(await persons.find("town", ["Bern", 7])), ids(await persons.find("town", ["Rome", 7]))], [["a"], ["b", "e"]], "the index after a write and a delete");
      await rejectsWith("BAD_ROWS", "a wrong number of values", () => persons.find("town", ["Bern"]));
      await rejectsWith("BAD_ROWS", "a value of a wrong type", () => persons.find("town", ["Bern", "7"]));
      await rejectsWith("NO_TABLE", "an index of a different kind", () => persons.find("since", [1]));
      for (const [id, since] of [["2", 1], ["1", 1], ["3", 2]] as const) await knows.set(id, between("a", "b", { s_since: since }));
      assert.deepEqual((await knows.find("since", [1])).map(({ id, to }) => [id, to.id]), [["1", "b"], ["2", "b"]], "the edges with the values of an index");
      const held = async (): Promise<string[]> => (await graph.indexes()).filter(({ kind: what }) => what === "value").map(({ id }) => id).sort();
      assert.deepEqual(await held(), ["idx-since00000", "idx-town000000"], "the indexes of the store");
      const can = canOf(store);
      if (!can("commit")) return;
      const index = { id: "idx-names00000", container: FAMILY, name: "names", fields: [idOf("fld", "person", "name")], kind: "value" as const };
      assert.equal((await store.change([{ ...store.catalog, indexes: [...store.catalog.indexes!, index] }])).ok, true, "a new index");
      assert.deepEqual(ids(await persons.find("names", ["n"])), ["a", "b", "c", "e"], "the nodes of a new index");
      if (!can("define-drop")) return;
      assert.equal((await store.change([{ ...store.catalog, indexes: store.catalog.indexes!.map((one) => (one.id === index.id ? drop(one) : one)) }])).ok, true, "a dropped index");
      assert.deepEqual(await held(), ["idx-since00000", "idx-town000000"], "the indexes after the drop");
    },
    (graph) => graph().nodes("person").find("town", ["Bern", 7]),
  ),
};
