/**
 * The contract tests of a store adapter, on the MongoDB adapter, against a real server. Set `MONGO_TEST_URL`: the job
 * `mongo` of CI starts MongoDB 7 as a single server and as a replica set, and sets `MONGO_TEST_TOPOLOGY`. Without the
 * URL, the tests do not start. Each adapter gets a new database, and the end of the file drops each one.
 */

import { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/records.js";
import { schemaAlgebra } from "../catalog/index.js";
import { openDatastore } from "../contract/index.js";
import { tableOf } from "../../test/capability-table.js";
import { makeAndRefuse } from "../../test/open-store.js";
import { itAgreesWithTheReference } from "../../test/server-differential.js";
import { describeAdapterContract, documentContender } from "../testing/index.js";
import { definitionSteps } from "../document/steps.js";
import { DOCUMENTS_CATALOG } from "../testing/document-proofs.js";
import { CONTRACT_CATALOG, PEOPLE, row } from "../testing/fixtures.js";
import { mongoCollections, readState } from "./definitions.js";
import { MONGO_REPLICA_CAPABILITIES, MONGO_SINGLE_CAPABILITIES, mongoAdapter } from "./index.js";

const url = process.env["MONGO_TEST_URL"];
const topology = process.env["MONGO_TEST_TOPOLOGY"];
const live = url !== undefined && url !== "";
const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const databases: string[] = [];
let client: MongoClient | undefined;

/** This function gives the client of the server. The first call connects it. */
async function clientOf(): Promise<MongoClient> {
  client ??= await new MongoClient(url!).connect();
  return client;
}

/** This function makes an adapter of a new, empty database. */
async function create(catalog: Catalog, options: { readonly topology?: "single-server" } = {}) {
  const database = `ds_${suffix}_${databases.length}`;
  databases.push(database);
  return mongoAdapter({ client: await clientOf(), database, catalog, ...options });
}

beforeAll(async () => {
  if (live) await clientOf();
});

afterAll(async () => {
  if (client === undefined) return;
  for (const database of databases) await client.db(database).dropDatabase().catch(() => undefined);
  await client.close();
});

describeAdapterContract("mongoAdapter", { create: (catalog) => create(catalog), table: tableOf(topology === "single-server" ? "MongoDB, single server" : "MongoDB, replica set") }, { describe: describe.runIf(live), it });

describe.runIf(live)("the MongoDB adapter on a real server", () => {
  itAgreesWithTheReference(documentContender("MongoDB", (catalog) => create(catalog)));

  it("gives the capability list of the topology of the server", async () => {
    const adapter = await create(CONTRACT_CATALOG);
    try {
      if (topology === "replica-set") expect(adapter.capabilities).toBe(MONGO_REPLICA_CAPABILITIES);
      if (topology === "single-server") expect(adapter.capabilities).toBe(MONGO_SINGLE_CAPABILITIES);
    } finally {
      await adapter.close();
    }
  });

  it("refuses a second pair of a join collection and a second value of a link from one to one with the unique index", async () => {
    const adapter = await create(CONTRACT_CATALOG);
    try {
      for (const one of PEOPLE) await adapter.write([{ type: "set", collection: "s-people", id: one.id, row: one }]);
      await adapter.write([{ type: "set", collection: "s-teams", id: "g1", row: row("g1", {}) }]);
      await adapter.write([{ type: "set", collection: "s-members", id: "m1", row: row("m1", { left: "p1", right: "g1" }) }]);
      await expect(adapter.write([{ type: "set", collection: "s-members", id: "m2", row: row("m2", { left: "p1", right: "g1" }) }])).rejects.toMatchObject({ code: "BAD_ROWS" });
      await adapter.write([{ type: "set", collection: "s-badges", id: "b1", row: row("b1", { person: "p1" }) }]);
      await expect(adapter.write([{ type: "set", collection: "s-badges", id: "b2", row: row("b2", { person: "p1" }) }])).rejects.toMatchObject({ code: "BAD_ROWS" });
      // Two rows with an empty cell are not in the index. A deleted pair is a tombstone, and it is not in the index.
      await adapter.write([{ type: "set", collection: "s-badges", id: "b3", row: row("b3", {}) }]);
      await adapter.write([{ type: "set", collection: "s-badges", id: "b4", row: row("b4", { person: null }) }]);
      await adapter.write([{ type: "delete", collection: "s-members", id: "m1" }]);
      await adapter.write([{ type: "set", collection: "s-members", id: "m2", row: row("m2", { left: "p1", right: "g1" }) }]);
      expect((await adapter.collection("s-members").getAll()).map(({ id }) => id)).toEqual(["m2"]);
    } finally {
      await adapter.close();
    }
  });

  it("keeps the definitions of each document container as the adapter wants them, so a second open has no step", async () => {
    const adapter = await create(DOCUMENTS_CATALOG);
    try {
      const db = (await clientOf()).db(databases.at(-1));
      const want = mongoCollections(DOCUMENTS_CATALOG);
      expect(definitionSteps(await readState(db, want), want)).toEqual([]);
    } finally {
      await adapter.close();
    }
  });

  // A change of the definitions writes many collections of the catalog, so it needs a transaction.
  it.runIf(topology === "replica-set")("makes a container with nested fields and indexes through the procedures, and refuses a document that breaks its rules", async () => {
    const catalog: Catalog = { workspace: "docs", tables: [], columns: [], links: [] };
    const store = openDatastore({ catalog, adapter: await create(catalog), changes: schemaAlgebra("docs") });
    try {
      await makeAndRefuse(store);
    } finally {
      await store.close();
    }
  });

  it("finds a document by a nested field of a list through the index of the catalog", async () => {
    const store = openDatastore({ catalog: DOCUMENTS_CATALOG, adapter: await create(DOCUMENTS_CATALOG) });
    try {
      for (let n = 0; n < 20; n += 1) await store.documents("orders").set(`o${n}`, { s_title: "kite", s_lines: [{ s_sku: `k-${n}`, s_n: n }] });
      const found = (await clientOf()).db(databases.at(-1)).collection("s-orders").find({ "s_lines.s_sku": "k-7" });
      expect((await found.clone().toArray()).map(({ _id }) => String(_id))).toEqual(["o7"]);
      expect(JSON.stringify(await found.explain("queryPlanner"))).toContain("dx:value:idx-sku0000000");
    } finally {
      await store.close();
    }
  });

  it.runIf(topology === "replica-set")("tells the commit of a different program through the change stream of each table", async () => {
    const catalog = CONTRACT_CATALOG;
    const watcher = await create(catalog);
    const database = databases[databases.length - 1]!;
    // A second client is a different program: its writes are not the own writes of the client of the watcher.
    const other = await new MongoClient(url!).connect();
    const writer = await mongoAdapter({ client: other, database, catalog });
    const seen: unknown[] = [];
    const stop = watcher.observe!((changes) => seen.push(...changes));
    try {
      // The watchers open their streams after the first listener. A write before the open is not in the stream, so the test writes until it sees one.
      const deadline = Date.now() + 20_000;
      let round = 0;
      while (!seen.some((change) => (change as { id?: string }).id?.startsWith("other")) && Date.now() < deadline) {
        round += 1;
        await writer.write([{ type: "set", collection: "s-teams", id: `other${round}`, row: row(`other${round}`, { title: "Far" }) }]);
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      expect(seen).toContainEqual(expect.objectContaining({ type: "set", collection: "s-teams", value: expect.objectContaining({ values: { s_title: "Far" } }) }));
      // The own commit of the watcher comes one time, at once, and the change stream does not tell it again.
      const before = seen.length;
      await watcher.write([{ type: "set", collection: "s-teams", id: "own", row: row("own", { title: "Near" }) }]);
      expect(seen.slice(before)).toEqual([{ type: "set", collection: "s-teams", id: "own", value: row("own", { title: "Near" }) }]);
      await new Promise((resolve) => setTimeout(resolve, 1_000));
      expect(seen.filter((change) => (change as { id?: string }).id === "own")).toHaveLength(1);
    } finally {
      stop();
      await watcher.close();
      await writer.close();
      await other.close();
    }
  });

  it.runIf(topology === "replica-set")("writes a batch over many collections in one transaction, and a conflict in the last write keeps each row", async () => {
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await create(CONTRACT_CATALOG) });
    try {
      await store.write([{ type: "set", table: "people", id: "p1", row: PEOPLE[0]! }, { type: "set", table: "teams", id: "g1", row: row("g1", { title: "Garden" }) }]);
      const conflict = store.write([
        { type: "set", table: "people", id: "p2", row: PEOPLE[1]! },
        { type: "delete", table: "people", id: "p1" },
        { type: "set", table: "teams", id: "g1", row: row("g1", { title: "New" }), expectedVersion: null },
      ]);
      await expect(conflict).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
      expect(await store.collection("people").getAll()).toEqual([PEOPLE[0]]);
      expect(await store.collection("teams").getAll()).toEqual([row("g1", { title: "Garden" })]);
    } finally {
      await store.close();
    }
  });

  it("gives the list of a single server on any server when the option asks for it, and its writes go through the storage alone", async () => {
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await create(CONTRACT_CATALOG, { topology: "single-server" }) });
    try {
      expect(store.capabilities).toBe(MONGO_SINGLE_CAPABILITIES);
      await store.collection("people").set("p1", PEOPLE[0]!);
      await expect(store.write([{ type: "set", table: "people", id: "p2", row: PEOPLE[1]! }, { type: "delete", table: "people", id: "p1" }])).rejects.toMatchObject({ code: "NO_CAPABILITY", capability: "one-container" });
      expect(await store.collection("people").getAll()).toEqual([PEOPLE[0]]);
    } finally {
      await store.close();
    }
  });
});
