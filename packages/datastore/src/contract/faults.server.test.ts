/**
 * The faults of a real network: a proxy of rigor-proxy is between the driver and a real MongoDB server, and a seeded plan of
 * rigor-chaos cuts, resets and delays its connections. The driver opens the next connection, as after a restart of the
 * server. The tests run in CI only: set `MONGO_TEST_URL`.
 */

import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy, type FaultProxy } from "@mark1russell7/rigor-proxy";
import { MongoClient } from "mongodb";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { HAS_MONGO, MONGO_URL, TestDatabases } from "../../test/mongo-server.js";
import { applyChanges, schemaAlgebra, type Catalog, type SchemaChange } from "../catalog/index.js";
import { mongoAdapter } from "../mongo/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { openDatastore, StoreFault, storeFaultCode, type StoreAdapter } from "./index.js";

const databases = new TestDatabases();
const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});
afterAll(() => databases.close());

const SEEDS = [1, 2, 3, 4, 5];
const algebra = schemaAlgebra(CONTRACT_CATALOG.workspace);

/** The id of the column with the name of a person. */
const NAME_COLUMN = CONTRACT_CATALOG.columns.find(({ table, name }) => table === "tbl-people0000" && name === "name")!.id;

/** This function starts a proxy with a seeded plan, and gives a client whose connections go through it. */
async function behindProxy(seed: number): Promise<{ readonly proxy: FaultProxy; readonly client: MongoClient }> {
  const { hostname, port, search } = new URL(MONGO_URL!);
  const plan = faultPlan({ connections: 24, perConnection: 1, kinds: { cut: 2, reset: 2, delay: 1 }, within: { frame: 24 }, ranges: { delayMs: [1, 20], delayForMs: [1, 20] } }, seed);
  const proxy = await startFaultProxy({ target: { host: hostname, port: Number(port || 27017) }, plan });
  const client = new MongoClient(`mongodb://127.0.0.1:${proxy.port}/${search}`, { maxPoolSize: 1, serverSelectionTimeoutMS: 2_000, socketTimeoutMS: 5_000 });
  cleanups.push(() => proxy.close(), () => client.close());
  return { proxy, client };
}

/** This function opens the adapter through the proxy. A fault at the open gives an error of the connection, and a retry. */
async function openThrough(client: MongoClient, database: string, catalog: Catalog): Promise<StoreAdapter> {
  for (let tries = 0; ; tries++) {
    try {
      return await mongoAdapter({ client, database, catalog });
    } catch (error) {
      if (tries === 30 || storeFaultCode(error) === undefined) throw error;
    }
  }
}

describe.runIf(HAS_MONGO)("a real MongoDB behind a network with faults", () => {
  it("loses no write with a success answer, and gives a reason for each other write", async () => {
    let faults = 0;
    for (const seed of SEEDS) {
      const database = databases.next();
      const direct = await mongoAdapter({ client: databases.client, database, catalog: CONTRACT_CATALOG });
      const { client, proxy } = await behindProxy(seed);
      const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await openThrough(client, database, CONTRACT_CATALOG) });
      for (let index = 0; index < 60; index++) {
        const id = `n${index}`;
        const person = { ...PEOPLE[0]!, id };
        const answer = await store.collection("people").set(id, person).then(() => "ok" as const, (error: unknown) => error);
        const stored = await direct.collection("s-people").get(id);
        if (answer === "ok") expect(stored).toEqual(person);
        else {
          expect(answer).toBeInstanceOf(StoreFault);
          if ((answer as StoreFault).changed === "nothing") expect(stored).toBeUndefined();
        }
        const read = await store.collection("people").get(id).catch((error: unknown) => error);
        if (read instanceof Error) expect(read).toMatchObject({ name: "StoreFault", changed: "nothing", retryable: true });
        else expect(read).toEqual(stored);
      }
      faults += proxy.records.length;
      await store.close();
      await direct.close();
    }
    // The plans reach the work: each seed gives some faults.
    expect(faults).toBeGreaterThan(SEEDS.length);
  }, 120_000);

  it.runIf(process.env["MONGO_TEST_TOPOLOGY"] === "replica-set")("ends each change of the definitions when a person tries the same change again", async () => {
    const changes: readonly SchemaChange[] = [
      { op: "add-column", id: "col-peoplesize", table: "tbl-people0000", name: "size", type: "number" },
      { op: "add-record", collection: "keys", record: { id: "key-peoplename", container: "tbl-people0000", name: "one name", fields: [NAME_COLUMN] } },
      { op: "rename-table", table: "tbl-tasks00000", name: "jobs" },
    ];
    const next = applyChanges(CONTRACT_CATALOG, changes);
    if (next.tag === "err") throw new Error(JSON.stringify(next.error));
    for (const seed of SEEDS) {
      const database = databases.next();
      const direct = await mongoAdapter({ client: databases.client, database, catalog: CONTRACT_CATALOG });
      await openDatastore({ catalog: CONTRACT_CATALOG, adapter: direct }).collection("people").set("p1", PEOPLE[0]!);
      const { client } = await behindProxy(seed);
      const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: await openThrough(client, database, CONTRACT_CATALOG), changes: algebra });
      for (let tries = 0; ; tries++) {
        const answer = await store.change(changes).catch((error: unknown) => error);
        if (!(answer instanceof Error)) {
          expect(answer).toMatchObject({ ok: true });
          break;
        }
        expect(answer).toMatchObject({ name: "StoreFault", retryable: true });
        expect(store.catalog).toEqual(CONTRACT_CATALOG);
        expect(tries).toBeLessThan(30);
      }
      expect(store.catalog).toEqual(next.value);
      await store.close();
      // A program that opens the store with the next catalog finds each record, and the rows.
      const after = openDatastore({ catalog: next.value, adapter: await mongoAdapter({ client: databases.client, database, catalog: next.value }), changes: algebra });
      expect(await after.change([])).toMatchObject({ ok: true, records: 0 });
      expect(await after.collection("people").get("p1")).toEqual(PEOPLE[0]);
      await expect(after.collection("people").set("p2", { ...PEOPLE[0]!, id: "p2" })).rejects.toMatchObject({ code: "BAD_ROWS" });
      await after.close();
      await direct.close();
    }
  }, 120_000);
});
