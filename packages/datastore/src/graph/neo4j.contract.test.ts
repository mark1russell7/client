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
import { describeAdapterContract, type NativeTexts } from "../testing/index.js";
import { PEOPLE, row } from "../testing/fixtures.js";
import { NO_TEAMS_CATALOG, ROLE_CATALOG } from "../../test/graph-catalogs.js";
import { comparePaths, pathRows } from "../../test/graph-paths.js";
import { clearNeo4j, neo4jGraph } from "../../test/neo4j-graph.js";
import { schemaAlgebra, type Catalog } from "../catalog/index.js";
import { openDatastore, type StoreAdapter } from "../contract/index.js";
import { makeGraphAndRefuse } from "../../test/open-store.js";
import { graphAdapter, type GraphStep } from "./index.js";

const url = process.env["GRAPH_TEST_URL"] ?? "";
const live = url !== "";
const prefix = `ds${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
let count = 0;

/** This function makes a store with a new, empty namespace. */
const create = () => neo4jGraph({ url, namespace: `${prefix}n${(count += 1)}` });

afterAll(async () => {
  if (live) await clearNeo4j(url, prefix);
});

/** This function gives the texts of the proofs in Cypher. Each label has the namespace of its store. */
function cypherOf(namespace: string): NativeTexts {
  const people = `\`${namespace}:s-people\``;
  return {
    names: `MATCH (n:${people}) WHERE n.s_age >= $v1 RETURN n.s_name AS name ORDER BY name`,
    rename: `MATCH (n:${people} {_id: 'p1'}) SET n.s_name = $v1`,
    writes: [`MATCH (n:${people}) SET n.s_name = 'Bad'`, `MATCH (n:${people}) DETACH DELETE n`, `CREATE (n:${people} {_id: 'bad'})`, `MERGE (n:${people} {_id: 'bad'}) RETURN n`],
  };
}

/** The namespace of each adapter, for the texts of its proofs. */
const namespaces = new WeakMap<StoreAdapter, string>();

describeAdapterContract(
  "graphAdapter on Neo4j",
  {
    create: async (catalog) => {
      const adapter = await graphAdapter({ catalog, store: await create() });
      namespaces.set(adapter, `${prefix}n${count}`);
      return adapter;
    },
    texts: (adapter) => cypherOf(namespaces.get(adapter)!),
    table: tableOf("Nodes and edges"),
  },
  { describe: describe.runIf(live), it },
);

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

describe.runIf(live)("a read during a commit on a real server", () => {
  const shape = { kind: "node", label: "wide", refs: [] } as const;
  /** This function gives a step that sets each cell of one wide row to one number. A mixed row has two numbers. */
  const wide = (value: number): GraphStep => ({ type: "set", shape, record: { id: "w1", ends: {}, properties: Object.fromEntries(Array.from({ length: 100 }, (_, index) => [`s_c${index}`, value])) } });

  it("gives no row with cells of two commits", { timeout: 60_000 }, async () => {
    const store = await create();
    await store.commit([], () => [wide(0)]);
    let isDone = false;
    const writes = (async () => {
      for (let value = 1; value <= 200; value++) await store.commit([], () => [wide(value)]);
    })().finally(() => (isDone = true));
    let [reads, mixed] = [0, 0];
    const readAll = async (): Promise<void> => {
      while (!isDone) {
        const [one] = await store.read({ shape, ids: ["w1"] });
        reads += 1;
        if (new Set(Object.values(one!.properties)).size !== 1) mixed += 1;
      }
    };
    await Promise.all([writes, readAll(), readAll(), readAll(), readAll()]);
    expect({ mixed, hasReads: reads >= 50 }).toEqual({ mixed: 0, hasReads: true });
  });

  it("waits for the end of a commit that is open", async () => {
    const steps: string[] = [];
    let [hold, arrive, go] = [false, (): void => undefined, (): void => undefined];
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    const released = new Promise<void>((resolve) => (go = resolve));
    /** This fetch holds the last call of a commit. */
    const send = (async (address: string, init: RequestInit) => {
      if (hold && /\/tx\/[^/]+\/commit$/.test(address)) {
        arrive();
        await released;
        steps.push("commit");
      }
      return fetch(address, init);
    }) as typeof fetch;
    const store = await neo4jGraph({ url, namespace: `${prefix}held`, fetch: send });
    await store.commit([], () => [wide(0)]);
    hold = true;
    const written = store.commit([], () => [wide(1)]);
    await arrived;
    const read = store.read({ shape, ids: ["w1"] }).finally(() => steps.push("read"));
    // A read that does not wait ends in this time.
    await new Promise((resolve) => void setTimeout(resolve, 500));
    go();
    await written;
    expect((await read)[0]!.properties["s_c0"]).toBe(1);
    expect(steps).toEqual(["commit", "read"]);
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

  it("holds a text that reads with the access mode of the server, and tells its refusal", async () => {
    const seen: { readonly mode: string | null; readonly body: string }[] = [];
    const answers = [
      { results: [], errors: [] },
      { results: [{ columns: ["name", "age"], data: [{ row: ["Ada", 30] }, { row: ["Ben", 7] }], stats: {} }], errors: [] },
      { results: [], errors: [{ code: "Neo.ClientError.Statement.AccessMode", message: "Writing in read access mode not allowed." }] },
      { results: [], errors: [{ code: "Neo.ClientError.Statement.SyntaxError", message: "Invalid input" }] },
      { results: [{ columns: [], data: [], stats: { contains_updates: true, properties_set: 2, nodes_created: 1 } }], errors: [] },
    ];
    const send = (async (_address: string, { headers, body }: RequestInit) => {
      seen.push({ mode: new Headers(headers).get("access-mode"), body: body as string });
      return Response.json(answers[seen.length - 1]);
    }) as typeof fetch;
    const { native } = await neo4jGraph({ url: "http://server.test/", namespace: "a", fetch: send });
    expect(await native!.read("MATCH (n) RETURN n.name AS name, n.age AS age", [30], 1)).toEqual({ rows: [{ name: "Ada", age: 30 }], changes: 0 });
    expect(JSON.parse(seen[1]!.body)).toMatchObject({ statements: [{ parameters: { v1: 30 } }] });
    await expect(native!.read("CREATE (n)", [], 1)).rejects.toMatchObject({ code: "READ_ONLY" });
    await expect(native!.read("MATCH", [], 1)).rejects.toMatchObject({ code: "Neo.ClientError.Statement.SyntaxError" });
    expect(await native!.write("CREATE (n)", [], 1)).toEqual({ rows: [], changes: 3 });
    expect(seen.map(({ mode }) => mode)).toEqual([null, "READ", "READ", "READ", "WRITE"]);
  });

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

  it("reads a full row from a server that shows a commit before its end", async () => {
    const cells: Record<string, unknown> = { _id: "p1", _json: "{}", s_age: 1, s_name: "Old" };
    let [half, arrive] = [(): void => undefined, (): void => undefined];
    const isHalf = new Promise<void>((resolve) => (half = resolve));
    const arrived = new Promise<void>((resolve) => (arrive = resolve));
    let applied = Promise.resolve();
    // The server puts one cell of the commit in its place. Then the read comes, and then the server puts the other cell in its place.
    const send = (async (address: string, { body }: RequestInit) => {
      const { statements } = JSON.parse(body as string) as { statements: { statement: string }[] };
      if (address === `${TX}/7/commit`) {
        applied = (async () => {
          cells["s_name"] = "New";
          half();
          await arrived;
          cells["s_age"] = 2;
        })();
        await applied;
        return Response.json(rows());
      }
      if (statements.some(({ statement }) => statement.includes("properties(n)"))) {
        arrive();
        // A write to the lock node waits for the commit that has the lock.
        if (/^MATCH \(l:`a:lock`\) SET /.test(statements[0]!.statement)) await applied;
      }
      const data = statements.map(({ statement }) => [{ row: statement.includes("properties(n)") ? [{ ...cells }, []] : [statement.endsWith("RETURN count(n)") ? 0 : 1] }]);
      return Response.json({ results: data.map((one) => ({ data: one })), errors: [], commit: begun.commit });
    }) as typeof fetch;
    const store = await neo4jGraph({ url: "http://server.test/", namespace: "a", fetch: send });
    const written = store.commit([], () => [{ type: "set", shape, record: { id: "p1", ends: {}, properties: { s_age: 2, s_name: "New" } } }]);
    await isHalf;
    const read = await store.read({ shape, ids: ["p1"] });
    await written;
    expect(read).toEqual([{ id: "p1", ends: {}, properties: { s_age: 2, s_name: "New" } }]);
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
