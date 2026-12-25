/** The tests of the edges of the graph adapter: the data of a link, a change of a link, a file, and a bad question. */

import { openDatabase } from "@mark1russell7/sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkCatalog } from "../catalog/index.js";
import type { StoreWrite } from "../contract/index.js";
import { CONTRACT_CATALOG, PEOPLE, row, TASKS } from "../testing/fixtures.js";
import { HAS_AUTHORIZER, withoutAuthorizer } from "../../test/authorizer.js";
import { NO_OWNER_CATALOG, NO_TEAMS_CATALOG, ROLE_CATALOG, TREE_CATALOG } from "../../test/graph-catalogs.js";
import { graphAdapter, MAX_PATH_STEPS, sqliteGraph, type GraphPathStep } from "./index.js";

let folder: string;
let file: string;
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "datastore-graph-"));
  file = join(folder, "store.db");
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const set = (collection: string, value: ReturnType<typeof row>): StoreWrite => ({ type: "set", collection, id: value.id, row: value });
const MEMBER = row("m1", { left: "p1", right: "g1", role: "lead" });
const ROWS: readonly StoreWrite[] = [...PEOPLE.map((one) => set("s-people", one)), ...TASKS.map((one) => set("s-tasks", one)), set("s-teams", row("g1", {})), set("s-members", MEMBER)];
const TEAM: GraphPathStep = { link: "lnk-teams00000", toward: "right" };
const OWNER: GraphPathStep = { link: "lnk-owned00000", toward: "left" };

/** This function reads the count of the nodes and the edges of a table in the file. */
function countsOf(label: string): { nodes: number; edges: number } {
  const db = openDatabase(file);
  try {
    const nodes = db.prepare("SELECT count(*) AS n FROM graph_nodes WHERE label = ?").get(label) as { n: number };
    const edges = db.prepare("SELECT count(*) AS n FROM graph_edges WHERE json_extract(type, '$[0]') = ?").get(label) as { n: number };
    return { nodes: nodes.n, edges: edges.n };
  } finally {
    db.close();
  }
}

describe("the graph adapter", () => {
  it("has good catalogs in its tests", () => {
    for (const catalog of [TREE_CATALOG, ROLE_CATALOG, NO_TEAMS_CATALOG, NO_OWNER_CATALOG]) expect(checkCatalog(catalog).problems).toEqual([]);
  });

  it("gives the fault of a lost connection in the search of a path, as in each other read", async () => {
    const store = sqliteGraph({ path: file });
    const cut = Object.assign(new Error("read ECONNRESET"), { code: "ECONNRESET" });
    const adapter = await graphAdapter({ catalog: ROLE_CATALOG, store: { ...store, walk: () => Promise.reject(cut) } });
    await expect(adapter.path({ from: ["p1"], steps: [TEAM] })).rejects.toMatchObject({ name: "StoreFault", code: "STORE_CUT", work: "read", retryable: true, cause: cut });
    await adapter.close();
  });

  it("keeps a row as a node, and a link as an edge with its data as properties", async () => {
    const adapter = await graphAdapter({ catalog: ROLE_CATALOG, store: sqliteGraph({ path: file }) });
    await adapter.write(ROWS);
    expect([countsOf("s-people"), countsOf("s-tasks"), countsOf("s-members")]).toEqual([{ nodes: 4, edges: 0 }, { nodes: 4, edges: 4 }, { nodes: 0, edges: 1 }]);
    expect(await adapter.path({ from: ["p1", "p2"], steps: [TEAM] })).toEqual([{ nodes: ["p1", "g1"], edges: [{ id: "m1", properties: { s_role: "lead" } }] }]);
    expect(await adapter.path({ steps: [OWNER] })).toEqual([
      { nodes: ["t1", "p1"], edges: [{ id: "t1", properties: {} }] },
      { nodes: ["t2", "p1"], edges: [{ id: "t2", properties: {} }] },
      { nodes: ["t3", "p4"], edges: [{ id: "t3", properties: {} }] },
    ]);
    // Two rows can link the same two rows, for example through a different column.
    await adapter.write([set("s-tasks", row("t1", { helper: "p1" })), { type: "delete", collection: "s-members", id: "m1" }, { type: "delete", collection: "s-members", id: "m1" }]);
    expect(await adapter.collection("s-tasks").get("t1")).toEqual(row("t1", { helper: "p1" }));
    expect(countsOf("s-members")).toEqual({ nodes: 0, edges: 0 });
    await adapter.close();
    await adapter.close();
  });

  it("gives the same rows after a start on the same file", async () => {
    const first = await graphAdapter({ catalog: ROLE_CATALOG, store: sqliteGraph({ path: file }) });
    await first.write(ROWS);
    await first.close();
    const second = await graphAdapter({ catalog: ROLE_CATALOG, store: sqliteGraph({ path: file }) });
    expect(await second.collection("s-people").getAll()).toEqual(PEOPLE);
    expect(await second.collection("s-tasks").getEntries!()).toEqual(TASKS.map((one) => [one.id, one]));
    expect(await second.collection("s-members").find(() => true)).toEqual([MEMBER]);
    expect([...(await second.collection("s-people").getBatch(["p2", "p9"]))]).toEqual([["p2", PEOPLE[1]]]);
    expect([await second.collection("s-members").getIds!(), await second.collection("s-people").size(), await second.collection("s-people").has("p9")]).toEqual([["m1"], 4, false]);
    await second.close();
  });

  it("gives an empty collection for a table that the catalog does not have, and refuses a write to it", async () => {
    const adapter = await graphAdapter({ catalog: CONTRACT_CATALOG, store: sqliteGraph() });
    const missing = adapter.collection("s-nothing");
    expect([await missing.get("a"), await missing.getAll(), await missing.getIds!(), await missing.size(), await missing.has("a")]).toEqual([undefined, [], [], 0, false]);
    await expect(adapter.write([set("s-nothing", row("a", {}))])).rejects.toMatchObject({ code: "NO_TABLE" });
    await adapter.close();
  });

  it("refuses an edge with no node at an end, and keeps each row", async () => {
    const adapter = await graphAdapter({ catalog: CONTRACT_CATALOG, store: sqliteGraph() });
    await adapter.write([set("s-people", PEOPLE[0]!), set("s-tasks", TASKS[0]!)]);
    for (const batch of [
      [set("s-people", PEOPLE[1]!), set("s-tasks", row("t2", { owner: "nobody" }))],
      [{ type: "delete", collection: "s-people", id: "p1" }],
      [set("s-tasks", row("t2", { owner: 7 }))],
      [set("s-members", row("m1", { left: "p1" }))],
    ] as StoreWrite[][]) {
      await expect(adapter.write(batch)).rejects.toMatchObject({ code: "BAD_ROWS" });
      expect([await adapter.collection("s-people").getAll(), await adapter.collection("s-tasks").getAll()]).toEqual([[PEOPLE[0]], [TASKS[0]]]);
    }
    await adapter.close();
  });

  it("changes the edges of a dropped column to properties, and an undo changes them back", async () => {
    const adapter = await graphAdapter({ catalog: ROLE_CATALOG, store: sqliteGraph({ path: file }) });
    await adapter.write(ROWS);
    const change = { before: ROLE_CATALOG, after: NO_OWNER_CATALOG };
    await adapter.reshape!(change);
    await adapter.reshape!(change);
    expect(countsOf("s-tasks")).toEqual({ nodes: 4, edges: 1 });
    expect(await adapter.collection("s-tasks").getAll()).toEqual(TASKS);
    await expect(adapter.path({ steps: [OWNER] })).rejects.toThrow(/not live: lnk-owned00000/);
    await adapter.reshape!({ before: NO_OWNER_CATALOG, after: ROLE_CATALOG });
    expect(countsOf("s-tasks")).toEqual({ nodes: 4, edges: 4 });
    expect(await adapter.path({ from: ["t1"], steps: [OWNER] })).toHaveLength(1);
    await adapter.close();
  });

  it("changes the edges of a dropped join table to nodes, so they do not hold a row, and refuses an undo with a missing row", async () => {
    const adapter = await graphAdapter({ catalog: ROLE_CATALOG, store: sqliteGraph({ path: file }) });
    await adapter.write(ROWS);
    await adapter.reshape!({ before: ROLE_CATALOG, after: NO_TEAMS_CATALOG });
    expect(countsOf("s-members")).toEqual({ nodes: 1, edges: 0 });
    expect(await adapter.collection("s-members").getAll()).toEqual([MEMBER]);
    await adapter.reshape!({ before: NO_TEAMS_CATALOG, after: ROLE_CATALOG });
    expect(countsOf("s-members")).toEqual({ nodes: 0, edges: 1 });
    await adapter.reshape!({ before: ROLE_CATALOG, after: NO_TEAMS_CATALOG });
    await adapter.write([{ type: "delete", collection: "s-teams", id: "g1" }]);
    await expect(adapter.reshape!({ before: NO_TEAMS_CATALOG, after: ROLE_CATALOG })).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect(await adapter.collection("s-members").getAll()).toEqual([MEMBER]);
    await adapter.close();
    // The start does the same change, so it is refused too, and it closes the store.
    const store = sqliteGraph({ path: file });
    await expect(graphAdapter({ catalog: ROLE_CATALOG, store })).rejects.toMatchObject({ code: "BAD_ROWS" });
    await expect(store.shapes()).rejects.toThrow(/not open/);
  });

  it("refuses a file of a newer version, and closes it", () => {
    const db = openDatabase(file);
    db.exec("CREATE TABLE schema_versions (part TEXT PRIMARY KEY, version INTEGER NOT NULL) STRICT; INSERT INTO schema_versions VALUES ('datastore-graph', 99)");
    db.close();
    expect(() => sqliteGraph({ path: file })).toThrow(/99/);
  });

  it("tells a question with bad steps, and a question with too many paths", async () => {
    const adapter = await graphAdapter({ catalog: CONTRACT_CATALOG, store: sqliteGraph() });
    await adapter.write([...PEOPLE.map((one) => set("s-people", one)), ...TASKS.map((one) => set("s-tasks", one))]);
    const bad: readonly (readonly [steps: readonly GraphPathStep[], problem: RegExp])[] = [
      [[], /one step at least/],
      [[OWNER, { link: "lnk-none", toward: "left" }], /Step 2 .* not live/],
      [[{ ...OWNER, min: 0 }], /1 <= min <= max/],
      [[{ ...OWNER, min: 3, max: 2 }], /1 <= min <= max/],
      [[{ ...OWNER, max: 1.5 }], /whole numbers/],
      [[{ ...OWNER, max: 2 }], /goes to a different table/],
      [[OWNER, OWNER], /Step 2 .* does not start/],
      [[{ ...OWNER, max: MAX_PATH_STEPS + 1 }], /64 steps at most/],
    ];
    for (const [steps, problem] of bad) await expect(adapter.path({ steps })).rejects.toThrow(problem);
    await expect(adapter.path({ steps: [OWNER] }, { maxPaths: 2 })).rejects.toMatchObject({ code: "TOO_MANY_ROWS", capability: "path" });
    expect(await adapter.path({ steps: [OWNER] }, { maxPaths: 3 })).toHaveLength(3);
    await adapter.close();
  });
});

describe("a text in the language of the graph store", () => {
  it.runIf(HAS_AUTHORIZER)("reads the nodes and the edges, and keeps the rule of the ends in a write", async () => {
    const { native, ...adapter } = await graphAdapter({ catalog: ROLE_CATALOG, store: sqliteGraph() });
    await adapter.write(ROWS);
    const members = "SELECT from_id, to_id, properties ->> 's_role' AS role FROM graph_edges WHERE json_extract(type, '$[0]') = ?";
    expect(await native!.read(members, ["s-members"], 5)).toEqual({ rows: [{ from_id: "p1", to_id: "g1", role: "lead" }], changes: 0 });
    await expect(native!.read("DELETE FROM graph_nodes", [], 5)).rejects.toMatchObject({ code: "READ_ONLY" });
    // An edge names the node, so the store refuses the write, and its transaction has no commit.
    await expect(native!.write("DELETE FROM graph_nodes WHERE id = 'p1'", [], 5)).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect(await adapter.collection("s-people").has("p1")).toBe(true);
    await adapter.close();
  });

  it("is not there for a store with no session, and on a Node.js with no authorizer", async () => {
    const levels = async (store: ReturnType<typeof sqliteGraph>): Promise<unknown> => {
      const { native, capabilities, close } = await graphAdapter({ catalog: ROLE_CATALOG, store });
      await close();
      return [native, capabilities["native-read"].level, capabilities["native-write"].level];
    };
    const { native: _native, ...plain } = sqliteGraph();
    expect(await levels(plain)).toEqual([undefined, "none", "none"]);
    await withoutAuthorizer(async () => expect(await levels(sqliteGraph())).toEqual([undefined, "none", "none"]));
  });
});
