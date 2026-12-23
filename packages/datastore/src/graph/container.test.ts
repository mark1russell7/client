/**
 * The tests of a graph container on `sqliteGraph`. The contract suite has the cases that each graph store passes. Here is the
 * comparison with a model, a store that a second program opens, and the catalogs that no graph store can hold.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { seedOf } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { byCodePoint } from "../code-points.js";
import { CORE_ROWS, openDatastore, type Datastore, type EdgeInput } from "../contract/index.js";
import { TO_CATALOG } from "../testing/fixtures.js";
import { GRAPH_CATALOG } from "../testing/graph-proofs.js";
import { graphHistoryProblems } from "./form.js";
import { graphAdapter, sqliteGraph, type GraphStore } from "./index.js";

const folder = mkdtempSync(join(tmpdir(), "datastore-graph-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const openOn = async (store: GraphStore, catalog: Catalog = GRAPH_CATALOG): Promise<Datastore<Catalog>> => openDatastore({ catalog, adapter: await graphAdapter({ catalog, store }), changes: TO_CATALOG });
const edge = (from: string, to: string, value: EdgeInput["value"] = {}): EdgeInput => ({ from: { kind: "person", id: from }, to: { kind: "person", id: to }, value });
const byId = <T extends { readonly id: string }>(list: readonly T[]): T[] => [...list].sort((a, b) => byCodePoint(a.id, b.id));

/** One call of the model test. */
type Call =
  | { readonly type: "node"; readonly id: string; readonly mail?: string | undefined; readonly town?: string | undefined }
  | { readonly type: "edge"; readonly id: string; readonly from: string; readonly to: string; readonly since: number }
  | { readonly type: "drop-node" | "drop-edge"; readonly id: string };

const id = fc.constantFrom("a", "b", "a b", "\u{FF5E}", "\u{1F600}");
const call: fc.Arbitrary<Call> = fc.oneof(
  fc.record({ type: fc.constant("node" as const), id, mail: fc.option(fc.constantFrom("x", "y"), { nil: undefined }), town: fc.option(fc.constantFrom("Bern", "Bern\u0000", "Rome"), { nil: undefined }) }),
  fc.record({ type: fc.constant("edge" as const), id, from: id, to: id, since: fc.constantFrom(1, 11) }),
  fc.record({ type: fc.constantFrom("drop-node" as const, "drop-edge" as const), id }),
);

describe("a graph container", () => {
  it("gives after random writes the same nodes, edges and index pages as a model", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(call, { maxLength: 24 }), async (calls) => {
        const store = await openOn(sqliteGraph());
        const [persons, knows] = [store.graph("family").nodes("person"), store.graph("family").edges("knows")];
        const nodes = new Map<string, Extract<Call, { type: "node" }>>();
        const edges = new Map<string, Extract<Call, { type: "edge" }>>();
        for (const one of calls) {
          if (one.type === "node") {
            const isTaken = one.mail !== undefined && [...nodes.values()].some((other) => other.id !== one.id && other.mail === one.mail);
            const value = { s_name: one.id, ...(one.mail === undefined ? {} : { s_mail: one.mail }), ...(one.town === undefined ? {} : { s_home: { s_town: one.town }, s_age: 1 }) };
            const done = await persons.set(one.id, value).then(() => true, () => false);
            expect(done).toBe(!isTaken);
            if (done) nodes.set(one.id, one);
          } else if (one.type === "edge") {
            const done = await knows.set(one.id, edge(one.from, one.to, { s_since: one.since })).then(() => true, () => false);
            expect(done).toBe(nodes.has(one.from) && nodes.has(one.to));
            if (done) edges.set(one.id, one);
          } else if (one.type === "drop-edge") {
            expect(await knows.delete(one.id)).toBe(edges.delete(one.id));
          } else {
            const isHeld = nodes.has(one.id) && [...edges.values()].some(({ from, to }) => from === one.id || to === one.id);
            const answer = await persons.delete(one.id).catch(() => "refused");
            expect(answer).toBe(isHeld ? "refused" : nodes.delete(one.id));
          }
        }
        expect((await persons.list()).map((node) => node.id)).toEqual(byId([...nodes.values()]).map((node) => node.id));
        expect((await knows.list()).map(({ id: own, from, to, value }) => [own, from.id, to.id, value["s_since"]])).toEqual(byId([...edges.values()]).map(({ id: own, from, to, since }) => [own, from, to, since]));
        for (const town of ["Bern", "Bern\u0000", "Rome"]) expect((await persons.find("town", [town, 1])).map((node) => node.id)).toEqual(byId([...nodes.values()].filter((node) => node.town === town)).map((node) => node.id));
        for (const since of [1, 11]) expect((await knows.find("since", [since])).map((one) => one.id)).toEqual(byId([...edges.values()].filter((one) => one.since === since)).map((one) => one.id));
        await store.close();
      }),
      { seed: seedOf("datastore: a graph container has the data of a model"), numRuns: 60 },
    );
  });

  it("has its data, its keys and its indexes after a second program opens it with a different catalog", async () => {
    const file = join(folder, "second.db");
    const first = await openOn(sqliteGraph({ path: file }));
    await first.graph("family").nodes("person").set("a", { s_name: "Ada", s_mail: "a@x", s_home: { s_town: "Bern" }, s_age: 1 });
    await first.graph("family").nodes("person").set("b", { s_name: "Bob" });
    await first.graph("family").edges("knows").set("1", edge("a", "b", { s_since: 1 }));
    await first.close();

    // The definitions of the index and the key are different, so the store makes their entries again.
    const names = GRAPH_CATALOG.fields!.find((one) => one.stored === "s_name" && one.parent === GRAPH_CATALOG.fields![0]!.id)!.id;
    const catalog: Catalog = { ...GRAPH_CATALOG, keys: GRAPH_CATALOG.keys!.map((one) => (one.name === "mail" ? { ...one, fields: [names] } : one)), indexes: GRAPH_CATALOG.indexes!.map((one) => (one.name === "town" ? { ...one, fields: [names] } : one)) };
    const second = await openOn(sqliteGraph({ path: file }), catalog);
    const graph = second.graph("family");
    expect((await graph.nodes("person").find("town", ["Ada"])).map((one) => one.id)).toEqual(["a"]);
    expect(await rejects(() => graph.nodes("person").set("c", { s_name: "Ada" }), "the name of a different node")).toMatchObject({ code: "BAD_ROWS" });
    await graph.nodes("person").set("c", { s_name: "Cem", s_mail: "a@x" });
    expect((await graph.edges("knows").get("1"))?.to.id).toBe("b");
    expect((await graph.indexes()).map((one) => one.id).sort()).toEqual(["idx-since00000", "idx-town000000", "key-code000000", "key-mail000000"]);
    await second.close();
  });

  it("holds a rule of a full kind, and a relation with one node next to a relation with many nodes", async () => {
    const [person] = GRAPH_CATALOG.fields!;
    const next: Catalog = {
      ...GRAPH_CATALOG,
      rules: [...GRAPH_CATALOG.rules!, { id: "rul-small00000", container: person!.container, name: "small", field: person!.id, schema: { maxProperties: 2 } }],
      relations: GRAPH_CATALOG.relations!.map((one) => (one.name === "picks" ? { ...one, cardinality: "one-to-one" as const } : one)),
    };
    const store = await openOn(sqliteGraph());
    const graph = store.graph("family");
    const [persons, likes, firm] = [graph.nodes("person"), graph.edges("likes"), { from: { kind: "person", id: "a" }, to: { kind: "firm", id: "f" } }];
    for (const name of ["a", "b"]) await persons.set(name, { s_name: name });
    await graph.nodes("firm").set("f", {});
    await likes.set("1", edge("a", "b"));
    await likes.set("2", firm);
    expect((await store.change([next])).ok).toBe(true);
    expect(await rejects(() => persons.set("c", { s_name: "c", s_mail: "c", s_age: 1 }), "a node with three fields")).toMatchObject({ code: "BAD_ROWS" });
    await likes.set("3", edge("a", "b"));
    expect(await rejects(() => likes.set("4", firm), "a second edge to the firm")).toMatchObject({ code: "BAD_ROWS" });
    // An edge that moves to the other relation leaves its place.
    await likes.set("2", edge("b", "a"));
    await likes.set("4", firm);
    expect((await likes.list()).map(({ id: own, to }) => [own, to.id])).toEqual([["1", "b"], ["2", "a"], ["3", "b"], ["4", "f"]]);
    await store.close();
  });

  it("does no commit when its catalog did not change", async () => {
    const file = join(folder, "same.db");
    await (await openOn(sqliteGraph({ path: file }))).close();
    const store = sqliteGraph({ path: file });
    let commits = 0;
    const counted: GraphStore = { ...store, commit: (...work) => ((commits += 1), store.commit(...work)) };
    await (await openOn(counted)).close();
    expect(commits).toBe(0);
  });

  it("refuses the names, the ids and the versions that are not good, with no value in the message", async () => {
    const store = await openOn(sqliteGraph());
    const graph = store.graph("family");
    const calls: readonly [string, () => unknown, string][] = [
      ["a kind that is not there", () => graph.nodes("nothing"), "NO_TABLE"],
      ["a kind of edges as a kind of nodes", () => graph.nodes("knows"), "NO_TABLE"],
      ["a kind of nodes as a kind of edges", () => graph.edges("person"), "NO_TABLE"],
      ["an empty id", () => graph.nodes("firm").set("", {}), "BAD_ROWS"],
      ["an index that is not there", () => graph.nodes("firm").find("nothing", []), "NO_TABLE"],
      ["a container of a different shape", () => store.documents("family"), "NO_CAPABILITY"],
      ["a container that is not there", () => store.graph("other"), "NO_TABLE"],
    ];
    for (const [what, run, code] of calls) expect(await rejects(async () => run(), what)).toMatchObject({ code });
    const error = await rejects(() => graph.nodes("person").set("a", { s_name: "secret", s_age: "secret" }), "a wrong type");
    expect(String(error)).not.toContain("secret");
    await store.close();
    expect(await rejects(() => graph.indexes(), "a call after the close")).toMatchObject({ name: "DatastoreClosedError" });
  });
});

describe("a change of a graph container", () => {
  it("names each kind, each problem and the count of the records", async () => {
    const store = await openOn(sqliteGraph());
    const graph = store.graph("family");
    for (const name of ["a", "b"]) await graph.nodes("person").set(name, { s_name: "same" });
    for (const name of ["1", "2"]) await graph.edges("knows").set(name, edge("a", "b", { s_since: 1 }));
    const [person] = GRAPH_CATALOG.fields!;
    const names = GRAPH_CATALOG.fields!.find((one) => one.stored === "s_name" && one.parent === person!.id)!.id;
    const next: Catalog = {
      ...GRAPH_CATALOG,
      keys: [...GRAPH_CATALOG.keys!, { id: "key-name000000", container: person!.container, name: "names", fields: [names] }],
      rules: [...GRAPH_CATALOG.rules!, { id: "rul-short00000", container: person!.container, name: "short", field: names, schema: { maxLength: 2 } }],
      // The store does not have the new relation of the kind when the core reads its edges.
      relations: GRAPH_CATALOG.relations!.flatMap((one) => (one.name === "knows" ? [{ ...one, cardinality: "one-to-many" as const }, { ...one, id: "rel-fresh00000", name: "fresh", right: { container: person!.container, part: GRAPH_CATALOG.fields![1]!.id } }] : [one])),
    };
    const answer = await store.change([next]);
    expect(answer).toMatchObject({ ok: false });
    expect(answer.ok ? [] : answer.problems).toEqual([
      'The field "name" of the container "family": the value breaks a rule "short" (2 rows)',
      'The field "person" of the container "family": two nodes have the values of a key (1 row)',
      'The field "knows" of the container "family": two edges have one node, and the relation permits one edge (1 row)',
    ]);
    expect(store.catalog).toBe(GRAPH_CATALOG);
    await store.close();
  });

  it("is refused when the core cannot read each node of a changed kind", async () => {
    const adapter = await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() });
    const page = Array.from({ length: 1_000 }, (_none, n) => ({ id: String(n), value: { s_name: "a" }, version: "1" }));
    const store = openDatastore({ catalog: GRAPH_CATALOG, adapter: { ...adapter, graph: (...of) => ({ ...adapter.graph!(...of), list: async (_kind, { limit }) => page.slice(0, limit) }) }, changes: TO_CATALOG });
    const [rule] = GRAPH_CATALOG.rules!;
    const next: Catalog = { ...GRAPH_CATALOG, rules: [{ ...rule!, schema: { minimum: 1 } }] };
    expect(await rejects(() => store.change([next]), "the change")).toMatchObject({ code: "TOO_MANY_ROWS", capability: "define-rule", message: expect.stringContaining(`${CORE_ROWS} nodes`) });
    await store.close();
  });

  it("reads no node when the new catalog permits more", async () => {
    const adapter = await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() });
    let lists = 0;
    const store = openDatastore({ catalog: GRAPH_CATALOG, adapter: { ...adapter, graph: (...of) => ({ ...adapter.graph!(...of), list: async () => ((lists += 1), []) }) }, changes: TO_CATALOG });
    const [relation] = GRAPH_CATALOG.relations!;
    const next: Catalog = { ...GRAPH_CATALOG, rules: [], relations: [...GRAPH_CATALOG.relations!, { ...relation!, id: "rel-fresh00000", name: "fresh", left: relation!.left, right: GRAPH_CATALOG.relations!.find(({ name }) => name === "picks")!.right }] };
    // A drop keeps the record of the rule.
    const kept: Catalog = { ...next, rules: GRAPH_CATALOG.rules!.map((one) => ({ ...one, dropped: true })) };
    expect((await store.change([kept])).ok).toBe(true);
    expect(lists).toBe(0);
    await store.close();
  });
});

describe("a catalog that no graph store can hold", () => {
  const [container, person, firm] = ["ctr-family0000", GRAPH_CATALOG.fields![0]!, GRAPH_CATALOG.fields![1]!];
  const fieldIn = (parent: string, stored: string): string => GRAPH_CATALOG.fields!.find((one) => one.parent === parent && one.stored === stored)!.id;
  const [names, firms, home] = [fieldIn(person.id, "s_name"), fieldIn(firm.id, "s_name"), fieldIn(person.id, "s_home")];
  const index = { id: "idx-new0000000", container, name: "new", kind: "value" as const };
  const withIndex = (more: object): Catalog => ({ ...GRAPH_CATALOG, indexes: [{ ...index, ...more } as never] });

  it.each<[string, Catalog, string]>([
    ["an index over two kinds", withIndex({ fields: [names, firms] }), "are not in one kind of nodes or edges"],
    ["an index on an object", withIndex({ fields: [home] }), "is not one text, one number or one yes-no value"],
    ["an index of the words", withIndex({ fields: [names], kind: "text" }), "is an index of the words"],
    ["an index of vectors", withIndex({ fields: [names], kind: "vector", model: { name: "small-1", dimensions: 2 } }), "only a table has a search by vectors"],
    ["a rule with no field", { ...GRAPH_CATALOG, rules: [{ id: "rul-new0000000", container, name: "new", schema: {} }] }, "names no kind of nodes or edges"],
    ["a field with a name of the store", { ...GRAPH_CATALOG, fields: GRAPH_CATALOG.fields!.map((one) => (one.id === names ? { ...one, stored: "_from" } : one)) }, "starts with _"],
  ])("has %s. The open and the change are refused", async (_what, catalog, words) => {
    const adapter = await graphAdapter({ catalog: GRAPH_CATALOG, store: sqliteGraph() });
    expect(() => openDatastore({ catalog, adapter })).toThrow(expect.objectContaining({ code: "BAD_CATALOG", message: expect.stringContaining(words) }));
    if (!words.startsWith("starts")) {
      const store = openDatastore({ catalog: GRAPH_CATALOG, adapter, changes: TO_CATALOG });
      const kept: Catalog = { ...catalog, indexes: [...GRAPH_CATALOG.indexes!, ...catalog.indexes!.filter((one) => one.id === index.id)], rules: [...GRAPH_CATALOG.rules!, ...catalog.rules!.filter((one) => one.id === "rul-new0000000")] };
      expect(await store.change([kept])).toMatchObject({ ok: false, problems: [expect.stringContaining(words)] });
    }
    await adapter.close();
  });

  it("has a relation with a different side. A new cardinality and a new relation are permitted", async () => {
    const [knows, ...others] = GRAPH_CATALOG.relations!;
    const moved: Catalog = { ...GRAPH_CATALOG, relations: [{ ...knows!, right: { container, part: firm.id } }, ...others] };
    const store = await openOn(sqliteGraph());
    expect(await store.change([moved])).toMatchObject({ ok: false, problems: [expect.stringContaining("keeps its two sides and its kind of edges")] });
    await store.close();
    expect(graphHistoryProblems(GRAPH_CATALOG, { ...GRAPH_CATALOG, relations: [{ ...knows!, cardinality: "one-to-one" }, ...others, { ...knows!, id: "rel-new0000000", name: "new" }] })).toEqual([]);
  });
});
