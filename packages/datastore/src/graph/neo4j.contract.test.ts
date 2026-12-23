/**
 * The contract tests of a store adapter, on the graph adapter, against a real graph server. Set `GRAPH_TEST_URL`: a job of CI starts
 * Neo4j Community Edition, and the variable has the address of its HTTP API. Without the variable, the tests of the server do not start.
 *
 * The store of the server is in the folder `test`, because the package does not ship it. The tests of its calls use a false server,
 * so they always start.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { describeAdapterContract } from "../testing/index.js";
import { PEOPLE, row } from "../testing/fixtures.js";
import { NO_TEAMS_CATALOG, ROLE_CATALOG } from "../../test/graph-catalogs.js";
import { comparePaths, pathRows } from "../../test/graph-paths.js";
import { clearNeo4j, neo4jGraph } from "../../test/neo4j-graph.js";
import { schemaAlgebra, type Catalog } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { makeGraphAndRefuse } from "../../test/open-store.js";
import { graphAdapter } from "./index.js";

const url = process.env["GRAPH_TEST_URL"] ?? "";
const live = url !== "";
const prefix = `ds${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
let count = 0;

/** This function makes a store with a new, empty namespace. */
const create = () => neo4jGraph({ url, namespace: `${prefix}n${(count += 1)}` });

afterAll(async () => {
  if (live) await clearNeo4j(url, prefix);
});

describeAdapterContract("graphAdapter on Neo4j", { create: async (catalog) => graphAdapter({ catalog, store: await create() }), table: tableOf("Nodes and edges") }, { describe: describe.runIf(live), it });

describe.runIf(live)("the graph adapter on a real server", () => {
  it("gives for a path of five steps the same rows as the SQLite adapter", async () => {
    let paths = 0;
    await fc.assert(
      fc.asyncProperty(pathRows, async (rows) => {
        paths += await comparePaths(await create(), rows);
      }),
      {
        seed: seedOf("datastore: a path of five steps on a server gives the rows of SQLite"),
        numRuns: 20,
        // 20 random cases can hold only a few paths, so the first case has 60 paths by itself.
        examples: [[{
          tasks: Array.from({ length: 6 }, () => ({ owner: "p0", helper: "p1" })),
          pairs: [["p1", "g0"], ["p2", "g0"], ["p1", "g1"], ["p2", "g1"]],
          notes: ["p1", "p1", "p2", "p2", "p2"],
        }]],
      },
    );
    // A test with no path proves nothing.
    expect(paths).toBeGreaterThanOrEqual(60);
  });

  it("gets a graph through the procedures, and refuses an edge between wrong kinds", async () => {
    const catalog: Catalog = { workspace: "garden", tables: [], columns: [], links: [] };
    const store = openDatastore({ catalog, adapter: await graphAdapter({ catalog, store: await create() }), changes: schemaAlgebra("garden") });
    await makeGraphAndRefuse(store);
    await store.close();
  });

  it("keeps the data of a link on its edge, also after a drop and an undo", async () => {
    const adapter = await graphAdapter({ catalog: ROLE_CATALOG, store: await create() });
    const member = row("m1", { left: "p1", right: "g1", role: "lead" });
    // The edge comes before its nodes.
    await adapter.write([
      { type: "set", collection: "s-members", id: "m1", row: member },
      { type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! },
      { type: "set", collection: "s-teams", id: "g1", row: row("g1", {}) },
    ]);
    const steps = [{ link: "lnk-teams00000", toward: "right" }] as const;
    const path = { nodes: ["p1", "g1"], edges: [{ id: "m1", properties: { s_role: "lead" } }] };
    expect(await adapter.path({ steps })).toEqual([path]);
    await adapter.reshape!({ before: ROLE_CATALOG, after: NO_TEAMS_CATALOG });
    expect(await adapter.collection("s-members").getAll()).toEqual([member]);
    await adapter.reshape!({ before: NO_TEAMS_CATALOG, after: ROLE_CATALOG });
    expect(await adapter.path({ steps })).toEqual([path]);
    await adapter.close();
  });
});

describe("the calls of the store on a server", () => {
  /** This function makes a false server that gives answers in their order, and keeps each call. */
  const server = (...answers: readonly unknown[]) => {
    const calls: string[] = [];
    const send = (async (address: string, { method }: RequestInit) => {
      calls.push(`${method} ${address}`);
      const answer = answers[calls.length - 1];
      return typeof answer === "number" ? new Response(null, { status: answer }) : Response.json(answer);
    }) as typeof fetch;
    return { calls, store: neo4jGraph({ url: "http://server.test/", namespace: "a", fetch: send }) };
  };
  const rows = (...values: readonly unknown[]) => ({ results: values.map((value) => ({ data: [{ row: [value] }] })), errors: [] });
  const begun = { ...rows(1), commit: "http://server.test/db/neo4j/tx/7/commit" };
  const TX = "http://server.test/db/neo4j/tx";
  const shape = { kind: "node", label: "t", refs: [] } as const;

  it("ends a commit with a rollback when the plan throws, a node is missing, or a statement has an error", async () => {
    const planned = server(rows(), begun, rows(), rows());
    await expect((await planned.store).commit([], () => { throw new Error("stop"); })).rejects.toThrow("stop");
    expect(planned.calls).toEqual([`POST ${TX}/commit`, `POST ${TX}`, `POST ${TX}/7`, `DELETE ${TX}/7`]);

    const missing = server(rows(), begun, rows(), rows(1, 0, 1), rows());
    await expect((await missing.store).commit([], () => [{ type: "clear", shape }])).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect(missing.calls.at(-1)).toBe(`DELETE ${TX}/7`);

    // The server ended the transaction, so it does not know it. The first error is the one that the caller sees.
    const broken = server(rows(), begun, { results: [], errors: [{ code: "Neo.ClientError", message: "bad text" }] }, 404);
    await expect((await broken.store).commit([], () => [])).rejects.toThrow(/Neo\.ClientError: bad text/);
  });

  it("gives the result of each step after the commit, and refuses a call after its close", async () => {
    const { calls, store: opening } = server(rows(), begun, rows(), rows(0, 2, 0, 0), rows());
    const store = await opening;
    expect(await store.commit([], () => [{ type: "clear", shape }, { type: "clear", shape }])).toEqual([false, true]);
    expect(calls.at(-1)).toBe(`POST ${TX}/7/commit`);
    await store.close();
    await expect(store.ids(shape)).rejects.toThrow(/closed/);
  });
});
