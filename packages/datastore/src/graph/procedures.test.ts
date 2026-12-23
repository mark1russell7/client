/** The tests of `datastore.graph.*`: the steps of a person on `sqliteGraph`, the access, the inputs and the telemetry of an answer. */

import { describeRegistry } from "@procedures/client";
import { describe, expect, it } from "vitest";
import { schemaAlgebra, type Catalog } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import type { OpenStoreUse } from "../document/procedures.js";
import { callIn, makeGraphAndRefuse, openStoreHost } from "../../test/open-store.js";
import { GRAPH_CATALOG } from "../testing/graph-proofs.js";
import { memoryAdapter } from "../memory/index.js";
import { graphAdapter, sqliteGraph } from "./index.js";

const EMPTY: Catalog = { workspace: "garden", tables: [], columns: [], links: [] };
const open = async (catalog: Catalog) => openDatastore({ catalog, adapter: await graphAdapter({ catalog, store: sqliteGraph() }), changes: schemaAlgebra("garden") });

const PLACE = { store: "garden", container: "family" };
const NODE = { ...PLACE, part: "node", kind: "person" };
const INPUTS = {
  "datastore.graph.get": { ...NODE, id: "a" },
  "datastore.graph.list": NODE,
  "datastore.graph.find": { ...NODE, index: "town", values: ["Bern", 1] },
  "datastore.graph.indexes": PLACE,
  "datastore.graph.set": { ...NODE, id: "a", value: { s_name: "Ada" } },
  "datastore.graph.delete": { ...NODE, id: "a" },
};

describe("a graph through the procedures", () => {
  it("gets its kinds, its rules and its data, and refuses an edge between wrong kinds", async () => {
    const store = await open(EMPTY);
    await makeGraphAndRefuse(store);
    await store.close();
  });

  it("gives a page, and a refusal with its code", async () => {
    const store = await open(GRAPH_CATALOG);
    const host = openStoreHost(() => store);
    for (const id of ["a", "b", "c"]) await callIn(host, "datastore.graph.set", { ...NODE, id, value: { s_name: id, s_home: { s_town: "Bern" }, s_age: 1 }, expectedVersion: null });
    expect(await callIn(host, "datastore.graph.list", { ...NODE, after: "a", limit: 1 })).toMatchObject({ ok: true, entries: [{ id: "b" }] });
    expect(await callIn(host, "datastore.graph.find", { ...INPUTS["datastore.graph.find"], after: "a", limit: 1 })).toMatchObject({ ok: true, entries: [{ id: "b" }] });
    expect(await callIn(host, "datastore.graph.set", { ...INPUTS["datastore.graph.set"], expectedVersion: null })).toMatchObject({ ok: false, code: "VERSION_CONFLICT" });
    expect(await callIn(host, "datastore.graph.get", { ...NODE, kind: "nothing", id: "a" })).toMatchObject({ ok: false, code: "NO_TABLE" });
    await store.close();
    const plain = openDatastore({ catalog: GRAPH_CATALOG, adapter: memoryAdapter() });
    expect(await callIn(openStoreHost(() => plain), "datastore.graph.list", NODE)).toMatchObject({ ok: false, code: "NO_CAPABILITY", capability: "graph-value" });
  });

  it("refuses an edge with one end, and a node with an end", async () => {
    const store = await open(GRAPH_CATALOG);
    const [host, end] = [openStoreHost(() => store), { kind: "person", id: "a" }];
    for (const input of [{ part: "edge", from: end }, { part: "edge", to: end }, { part: "edge" }, { part: "node", from: end }, { part: "node", to: end }]) {
      await expect(callIn(host, "datastore.graph.set", { ...PLACE, kind: "knows", id: "1", value: {}, ...input })).rejects.toBeDefined();
    }
    await store.close();
  });
});

describe("the access to a graph", () => {
  it("is a decision of the host for each use, and a write is a different use", async () => {
    const uses: OpenStoreUse[] = [];
    const host = openStoreHost((use) => void uses.push(use) as undefined);
    for (const [path, input] of Object.entries(INPUTS)) expect(await callIn(host, path, input)).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(uses).toEqual([...["read", "read", "read", "read"], "write", "write"].map((use) => ({ ...PLACE, use })));
    const own = describeRegistry(host).procedures.filter(({ path }) => path.join(".") in INPUTS);
    expect(Object.fromEntries(own.map(({ path, effects }) => [path.at(-1), [effects?.writes, effects?.destructive]]))).toEqual({ get: [[], false], list: [[], false], find: [[], false], indexes: [[], false], set: [["datastore"], false], delete: [["datastore"], true] });
  });
});
