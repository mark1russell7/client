/**
 * The faults of the connections of the stores of documents and of graphs: seeded plans of rigor-chaos cut and reset the calls of the
 * adapter to its server. The servers are in memory, and one call is one connection of the plan. A second store on the same server has no
 * fault, and it tells what the server has. After a cut, the next call has a new connection, as after a restart of the server.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import type { MongoClient } from "mongodb";
import { describe, expect, it } from "vitest";
import { DOCS, documentCatalog, fieldRecord } from "../../test/documents.js";
import { FakeServer, fakeClient } from "../../test/fake-mongo.js";
import { callPlan, checkRead, checkWrite, type Counts } from "../../test/fault-checks.js";
import { behindFaults, faultyAdapter, type BehindFaults } from "../../test/faulty-adapter.js";
import type { Catalog } from "../catalog/index.js";
import { openDatastore, type Documents } from "../contract/index.js";
import { graphAdapter, sqliteGraph, type GraphStore } from "../graph/index.js";
import { memoryAdapter } from "../memory/index.js";
import { mongoAdapter } from "../mongo/index.js";
import { GRAPH_CATALOG } from "../testing/graph-proofs.js";
import { mappedDocuments } from "./mapped.js";
import { documentMapping, withMappedTables } from "./mapping.js";

/** The calls that each store of this test has. `n` is the value of the entry, and `list` is a part of it that is a list. */
interface Entries {
  readonly set: (id: string, n: number, list: readonly number[], expectedVersion?: string | null) => Promise<unknown>;
  readonly delete: (id: string, expectedVersion?: string) => Promise<unknown>;
  readonly get: (id: string) => Promise<{ readonly value: unknown; readonly version?: string | undefined } | undefined>;
  readonly list: () => Promise<readonly { readonly id: string; readonly value: unknown }[]>;
}

/** This function makes a server in memory, and gives the entries through a function that does each call to it. */
type Server = () => Promise<(behind: BehindFaults) => Promise<Entries>>;

const direct: BehindFaults = (run) => run();
const CATALOG: Catalog = documentCatalog({ fields: [fieldRecord("n", { type: "integer" }), fieldRecord("list", { type: "array", items: { type: "integer" } })] });

const entriesOf = (documents: Pick<Documents, "set" | "delete" | "get" | "list">): Entries => ({
  set: (id, n, list, expectedVersion) => documents.set(id, { n, list: [...list] }, expectedVersion === undefined ? {} : { expectedVersion }),
  delete: (id, expectedVersion) => documents.delete(id, expectedVersion === undefined ? {} : { expectedVersion }),
  get: (id) => documents.get(id),
  list: () => documents.list(),
});

/** This function puts each call of the documents of a client behind the faults. */
function faultyClient(client: MongoClient, behind: BehindFaults): MongoClient {
  const wrapped = (target: object, make: (key: string, method: (...input: unknown[]) => unknown) => ((...input: unknown[]) => unknown) | undefined): object =>
    new Proxy(target, {
      get: (own, key) => {
        const method = Reflect.get(own, key) as unknown;
        return typeof method === "function" ? (make(String(key), (method as (...input: unknown[]) => unknown).bind(own)) ?? method) : method;
      },
    });
  const cursor = (own: object): object => wrapped(own, (key, method) => (key === "toArray" ? () => behind(async () => method()) : (...input) => (method(...input), cursor(own))));
  const collection = (own: object): object =>
    wrapped(own, (key, method) => (key === "find" ? (...input) => cursor(method(...input) as object) : /^(?:findOne|insertOne|replaceOne|deleteOne|deleteMany)$/.test(key) ? (...input) => behind(async () => method(...input)) : undefined));
  const db = (own: object): object => wrapped(own, (key, method) => (key === "collection" ? (...input) => collection(method(...input) as object) : undefined));
  return wrapped(client, (key, method) => (key === "db" ? (...input) => db(method(...input) as object) : undefined)) as MongoClient;
}

const mongo: Server = async () => {
  const server = new FakeServer();
  return async (behind) => entriesOf(openDatastore({ catalog: CATALOG, adapter: await mongoAdapter({ client: faultyClient(fakeClient(server), behind), database: "fake", catalog: CATALOG, now: () => 0 }) }).documents(DOCS));
};

/** The documents in the tables of a store. One write of a document is one batch of rows. */
const mapped: Server = async () => {
  const answer = documentMapping(CATALOG, DOCS, {});
  if (!answer.ok) throw new Error(answer.problems.join(". "));
  const catalog = withMappedTables(CATALOG, answer.mapping);
  const rows = memoryAdapter();
  return async (behind) => entriesOf(mappedDocuments(openDatastore({ catalog, adapter: faultyAdapter(rows, behind) }), answer.mapping));
};

/** The nodes of a graph. A node has no version, so a write with an expected version is a write with none. */
const graph: Server = async () => {
  const own = sqliteGraph();
  return async (behind) => {
    const store: GraphStore = { ...own, read: (read) => behind(() => own.read(read)), page: (shape, page) => behind(() => own.page(shape, page)), commit: (reads, plan) => behind(() => own.commit(reads, plan)) };
    const adapter = await graphAdapter({ catalog: GRAPH_CATALOG, store });
    const nodes = openDatastore({ catalog: GRAPH_CATALOG, adapter }).graph("family").nodes("person");
    return {
      set: (id, n, list) => nodes.set(id, { s_name: JSON.stringify([n, list]) }),
      delete: (id) => nodes.delete(id),
      get: (id) => nodes.get(id),
      list: () => nodes.list(),
    };
  };
};

const STORES: readonly (readonly [string, Server, (n: number, list: readonly number[]) => unknown])[] = [
  ["the documents of MongoDB", mongo, (n, list) => ({ n, list })],
  ["the documents in the tables of a store", mapped, (n, list) => ({ n, list })],
  ["the nodes of a graph", graph, (n, list) => ({ s_name: JSON.stringify([n, list]) })],
];

const NAMES = ["a", "b"];
/** One write of an entry: a set or a delete, some of them with the version that the store has. */
const steps = fc.array(
  fc.record({ kind: fc.constantFrom("set" as const, "swap" as const, "delete" as const, "swap-delete" as const), id: fc.constantFrom(...NAMES), n: fc.nat(99), list: fc.array(fc.nat(9), { maxLength: 3 }) }),
  { minLength: 1, maxLength: 12 },
);

describe.each(STORES)("%s behind faults", (_name, makeServer, valueOf) => {
  it("lose no write with a success answer, stay whole, and each fault tells the truth", async () => {
    const count: Counts = { done: 0, none: 0, kept: 0 };
    await fc.assert(
      fc.asyncProperty(steps, fc.nat(1_000_000), async (run, seed) => {
        const connect = await makeServer();
        const clean = await connect(direct);
        const plan = behindFaults(callPlan(seed));
        // The faults start after the open. The tests of the definitions have the faults of an open.
        let isOpen = false;
        const faulty = await connect((call) => (isOpen ? plan(call) : call()));
        isOpen = true;
        const state = async (): Promise<Record<string, unknown>> => Object.fromEntries((await clean.list()).map(({ id, value }) => [id, value]));
        for (const { kind, id, n, list } of run) {
          const version = kind.startsWith("swap") ? ((await clean.get(id))?.version ?? null) : undefined;
          const isDelete = kind.endsWith("delete");
          const wanted = (before: Record<string, unknown>): Record<string, unknown> => {
            const { [id]: _old, ...others } = before;
            return isDelete ? others : { ...others, [id]: valueOf(n, list) };
          };
          await checkWrite(count, state, wanted, () => (isDelete ? faulty.delete(id, version ?? undefined) : faulty.set(id, n, list, version)));
          await checkRead(async (store) => (await store.get(id))?.value, faulty, clean);
          await checkRead((store) => store.list(), faulty, clean);
        }
      }),
      { seed: seedOf("datastore: faults in the calls of the stores of documents and graphs"), numRuns: 60 },
    );
    // The plans reach the three cases: a success, a write that is not there, and a write that lost only its answer.
    expect([count.done > 50, count.none > 10, count.kept > 10]).toEqual([true, true, true]);
  });
});
