/**
 * The batch writes, the change feed and the errors of the MongoDB adapter, with no server. A fake client stands for the
 * driver, so the real `MongoDocumentStorage` and `watchStorageChanges` of `@procedures/mongo` do the work. Two clients
 * on one fake server stand for two programs. The contract tests run against a real server in `mongo.contract.test.ts`.
 * The fake server is in `test/fake-mongo.ts`.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import fc from "fast-check";
import type { MongoClient } from "mongodb";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { FakeServer, fakeClient } from "../../test/fake-mongo.js";
import type { Catalog } from "../catalog/records.js";
import type { StoreAdapter, StoreChange, StoreWrite } from "../contract/adapter.js";
import { memoryAdapter } from "../memory/index.js";
import { DATASTORE_SCOPE } from "../telemetry.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { adapterContract } from "../testing/index.js";
import { mongoAdapter, watchLogger } from "./index.js";

/** The count of the tables of the contract catalog: one change stream for each one. */
const TABLES = CONTRACT_CATALOG.tables.length;

/** This function opens an adapter of the database `fake`. */
const open = (server: FakeServer, options: { replicaSet?: boolean; catalog?: Catalog; prefix?: string; counters?: string; now?: () => number } = {}): Promise<StoreAdapter> => {
  const { replicaSet = true, catalog = CONTRACT_CATALOG, ...rest } = options;
  return mongoAdapter({ client: fakeClient(server, { replicaSet }), database: "fake", catalog, ...rest });
};

/** This function collects the batches of the feed of an adapter. */
function listen(adapter: StoreAdapter): StoreChange[][] {
  const told: StoreChange[][] = [];
  adapter.observe!((changes) => told.push([...changes]));
  return told;
}

/** This function makes the write of a row of a person. */
const person = (id: string, name: string, expectedVersion?: string | null): StoreWrite & { type: "set" } => ({ type: "set", collection: "s-people", id, row: row(id, { name }), ...(expectedVersion === undefined ? {} : { expectedVersion }) });

/** This function makes the write of a badge: a person has one badge at most. */
const badge = (id: string, owner: string): StoreWrite => ({ type: "set", collection: "s-badges", id, row: row(id, { code: id, person: owner }) });

/** This function gives the rows of a table in the order of their ids. */
const rowsOf = async (adapter: StoreAdapter, stored: string) => (await adapter.collection(stored).getEntries!()).sort(([a], [b]) => a.localeCompare(b));

const idsOf = async (adapter: StoreAdapter, stored: string) => (await rowsOf(adapter, stored)).map(([id]) => id);

/** The catalog of the contract tests with no unique link from one to one. */
const NO_UNIQUE: Catalog = { ...CONTRACT_CATALOG, links: CONTRACT_CATALOG.links.map((link) => (link.cardinality === "one-to-one" ? { ...link, cardinality: "one-to-many" as const } : link)) };

// The fake does not run the aggregation of the change log. The cases of the change log run on a real server only.
describe.each([["MongoDB, replica set", true], ["MongoDB, single server", false]] as const)("the contract of a store adapter on a fake server: %s", (column, replicaSet) => {
  let time = Date.parse("2026-01-01T00:00:00Z");
  const cases = adapterContract({
    create: (catalog) => open(new FakeServer(), { catalog, replicaSet, now: () => time }),
    pass: async (ms) => {
      time += ms;
    },
    table: tableOf(column),
  });
  for (const { name, run } of cases) if (!name.startsWith("collection: ")) it(name, ({ skip }) => run({ skip }));
});

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  unregister = capture.register();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
});

describe("a batch on a replica set", () => {
  it("writes many tables in one commit, and tells the listener one batch of the writes that changed the store", async () => {
    const adapter = await open(new FakeServer(), { prefix: "p_", counters: "counts" });
    await adapter.write([person("p0", "Zed")]);
    const told = listen(adapter);
    const done = await adapter.write(
      [person("p1", "Ada", null), { type: "delete", collection: "s-people", id: "p0" }, { type: "delete", collection: "s-people", id: "none" }, badge("b1", "p1"), { type: "clear", collection: "s-notes" }],
      { origin: "test" },
    );
    expect(done).toEqual([true, true, false, true, false]);
    expect(told).toHaveLength(1);
    expect(told[0]!.map(({ type, collection, origin }) => [type, collection, origin])).toEqual([["set", "s-people", "test"], ["delete", "s-people", "test"], ["set", "s-badges", "test"]]);
    expect(await idsOf(adapter, "s-people")).toEqual(["p1"]);
    expect((await adapter.collection("s-badges").getBatch(["b1"])).get("b1")).toEqual(row("b1", { code: "b1", person: "p1" }));
    // A clear of a table with rows is a change. A batch with no change tells nothing.
    expect(await adapter.write([{ type: "clear", collection: "s-people" }])).toEqual([true]);
    expect(told.at(-1)).toEqual([{ type: "clear", collection: "s-people" }]);
    expect(await adapter.write([])).toEqual([]);
    expect(await adapter.write([{ type: "delete", collection: "s-people", id: "p1" }])).toEqual([false]);
    expect(told).toHaveLength(2);
    await adapter.close();
  });

  it("keeps each table when a later write has a wrong version, and tells nothing", async () => {
    const adapter = await open(new FakeServer());
    await adapter.write([person("p1", "Ada")]);
    const told = listen(adapter);
    await expect(adapter.write([badge("b1", "p1"), person("p1", "Eve", "stale")])).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect([await idsOf(adapter, "s-badges"), await rowsOf(adapter, "s-people"), told]).toEqual([[], [["p1", row("p1", { name: "Ada" })]], []]);
    await adapter.close();
  });

  it("checks each expected version of one row against the row before the batch", async () => {
    const adapter = await open(new FakeServer());
    await adapter.write([person("p1", "Ada")]);
    const version = adapter.versionOf!(row("p1", { name: "Ada" }));
    await expect(adapter.write([person("p1", "Ben", version), person("p1", "Cleo", "stale")])).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await rowsOf(adapter, "s-people")).toEqual([["p1", row("p1", { name: "Ada" })]]);
    expect(await adapter.write([person("p1", "Ben", version), person("p1", "Cleo", version)])).toEqual([true, true]);
    expect(await rowsOf(adapter, "s-people")).toEqual([["p1", row("p1", { name: "Cleo" })]]);
    await adapter.close();
  });

  it("refuses a batch that breaks a unique index, and keeps each table", async () => {
    const adapter = await open(new FakeServer());
    await adapter.write([badge("b1", "p1")]);
    await expect(adapter.write([person("p1", "Ada"), badge("b2", "p1")])).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect([await idsOf(adapter, "s-people"), await idsOf(adapter, "s-badges")]).toEqual([[], ["b1"]]);
    await adapter.close();
  });

  it("does the same batches as the memory adapter", async () => {
    const id = fc.constantFrom("a", "b", "c");
    const collection = fc.constantFrom("s-people", "s-tasks");
    /** The expected version of a write: none, no row, the version of the row before the batch, or a wrong one. */
    const expected = fc.constantFrom("none", "absent", "current", "current", "stale");
    const write = fc.oneof(
      { weight: 5, arbitrary: fc.record({ type: fc.constant("set" as const), collection, id, name: fc.constantFrom("x", "y"), expected }) },
      { weight: 2, arbitrary: fc.record({ type: fc.constant("delete" as const), collection, id, expected }) },
      { weight: 1, arbitrary: fc.record({ type: fc.constant("clear" as const), collection }) },
    );
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(write, { maxLength: 5 }), { minLength: 1, maxLength: 5 }), async (batches) => {
        const [memory, mongo] = [memoryAdapter(), await open(new FakeServer())];
        const [fromMemory, fromMongo] = [listen(memory), listen(mongo)];
        for (const batch of batches) {
          const writes: StoreWrite[] = [];
          for (const step of batch) {
            if (step.type === "clear") {
              writes.push(step);
              continue;
            }
            const current = await memory.collection(step.collection).get(step.id);
            const version = { none: undefined, absent: null, current: current === undefined ? null : memory.versionOf!(current), stale: "stale" }[step.expected];
            const tag = version === undefined ? {} : { expectedVersion: version };
            writes.push(
              step.type === "set"
                ? { type: "set", collection: step.collection, id: step.id, row: row(step.id, { name: step.name }), ...tag }
                : { type: "delete", collection: step.collection, id: step.id, ...tag },
            );
          }
          const outcome = (adapter: StoreAdapter) => adapter.write(writes).then((done) => ({ done }), (error: unknown) => ({ code: (error as { code?: unknown }).code }));
          expect(await outcome(mongo)).toEqual(await outcome(memory));
          for (const stored of ["s-people", "s-tasks"]) expect(await rowsOf(mongo, stored)).toEqual(await rowsOf(memory, stored));
        }
        expect(fromMongo).toEqual(fromMemory);
        await Promise.all([memory.close(), mongo.close()]);
      }),
      { seed: seedOf("datastore: the MongoDB adapter and memory do the same batches"), numRuns: 60 },
    );
  });
});

describe("a write on a single server", () => {
  it("does each kind of write alone, with its expected version", async () => {
    const adapter = await open(new FakeServer(), { replicaSet: false });
    const version = (name: string): string => adapter.versionOf!(row("p1", { name }))!;
    expect(await adapter.write([])).toEqual([]);
    expect(await adapter.write([person("p1", "Ada", null)])).toEqual([true]);
    expect(await adapter.write([person("p1", "Ben")])).toEqual([true]);
    await expect(adapter.write([person("p1", "Eve", version("Ada"))])).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(adapter.write([{ type: "delete", collection: "s-people", id: "p1", expectedVersion: version("Ada") }])).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await rowsOf(adapter, "s-people")).toEqual([["p1", row("p1", { name: "Ben" })]]);
    expect(await adapter.write([{ type: "delete", collection: "s-people", id: "p1", expectedVersion: version("Ben") }])).toEqual([true]);
    expect(await adapter.write([{ type: "delete", collection: "s-people", id: "p1" }])).toEqual([false]);
    expect(await adapter.write([{ type: "clear", collection: "s-people" }])).toEqual([false]);
    await adapter.write([person("p2", "Cleo")]);
    expect(await adapter.write([{ type: "clear", collection: "s-people" }])).toEqual([true]);
    expect(await idsOf(adapter, "s-people")).toEqual([]);
    await adapter.close();
  });

  it("refuses a row that breaks a unique index", async () => {
    const adapter = await open(new FakeServer(), { replicaSet: false });
    await adapter.write([badge("b1", "p1")]);
    await expect(adapter.write([badge("b2", "p1")])).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect(await idsOf(adapter, "s-badges")).toEqual(["b1"]);
    await adapter.close();
  });
});

describe("the unique indexes of rows that are in the database", () => {
  it("refuse an open and a reshape when two rows break one", async () => {
    const server = new FakeServer();
    const adapter = await open(server, { catalog: NO_UNIQUE });
    await adapter.write([badge("b1", "p1"), badge("b2", "p1")]);
    await expect(open(server)).rejects.toMatchObject({ code: "BAD_ROWS" });
    await expect(adapter.reshape!({ before: NO_UNIQUE, after: CONTRACT_CATALOG })).rejects.toMatchObject({ code: "BAD_ROWS" });
    await adapter.reshape!({ before: NO_UNIQUE, after: NO_UNIQUE });
    await adapter.close();
  });

  it.each([Object.assign(new Error("not authorized"), { code: 13 }), undefined])("give the error %s of the server as it is", async (failure) => {
    const client = { db: () => ({ databaseName: "fake", admin: () => ({ command: async () => ({}) }), collection: () => ({ listIndexes: () => ({ toArray: () => Promise.reject(failure) }) }) }) };
    await expect(mongoAdapter({ client: client as unknown as MongoClient, database: "fake", catalog: CONTRACT_CATALOG })).rejects.toBe(failure);
  });
});

describe("the feed of the MongoDB adapter", () => {
  /** This function opens an adapter with a listener, and waits for the change stream of each table. */
  const watching = async (server: FakeServer) => {
    const adapter = await open(server);
    const told = listen(adapter);
    await vi.waitFor(() => expect(server.streams.size).toBe(TABLES));
    return { adapter, told };
  };

  it("tells the writes of a different program, and its own writes one time", async () => {
    const server = new FakeServer();
    const { adapter, told } = await watching(server);
    const other = await open(server);
    await adapter.write([person("p1", "Ada")]);
    await other.write([person("p2", "Ben")]);
    await vi.waitFor(() => expect(told).toHaveLength(2));
    await other.write([{ type: "delete", collection: "s-people", id: "p2" }]);
    await vi.waitFor(() => expect(told).toHaveLength(3));
    expect(told).toEqual([
      [{ type: "set", collection: "s-people", id: "p1", value: row("p1", { name: "Ada" }) }],
      [{ type: "set", collection: "s-people", id: "p2", value: row("p2", { name: "Ben" }) }],
      [{ type: "delete", collection: "s-people", id: "p2" }],
    ]);
    await Promise.all([adapter.close(), other.close()]);
    expect(server.streams.size).toBe(0);
  });

  it("tells a delete when the row of a change is gone at the read", async () => {
    const server = new FakeServer();
    const { adapter, told } = await watching(server);
    server.emit("fake/s-people", { operationType: "insert", documentKey: { _id: "p9" }, fullDocument: { _id: "p9", _seq: 90, id: "p9", values: {} } });
    await vi.waitFor(() => expect(told).toEqual([[{ type: "delete", collection: "s-people", id: "p9" }]]));
    await adapter.close();
  });

  it("gives a dropped collection two log records and no change", async () => {
    await capture.reset();
    const server = new FakeServer();
    const { adapter, told } = await watching(server);
    server.emit("fake/s-people", { operationType: "drop" });
    const operations = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === DATASTORE_SCOPE).map((record) => record.attributes["procedures.datastore.watch.operation"]);
    await vi.waitFor(async () => expect(await operations()).toEqual(["drop", "reset"]));
    expect(JSON.stringify((await capture.logRecords()).map((record) => record.attributes))).not.toContain("s-people");
    expect(told).toEqual([]);
    await adapter.close();
  });

  it("gives a change stream that cannot open an error record, and no rejection with no handler", async () => {
    await capture.reset();
    const server = new FakeServer();
    server.watchError = Object.assign(new Error("not authorized"), { code: 13 });
    const adapter = await open(server);
    listen(adapter);
    await vi.waitFor(async () => expect((await capture.logRecords()).filter((record) => record.severityText === "ERROR")).toHaveLength(TABLES));
    await adapter.close();
  });

  it("tells nothing after a close", async () => {
    const server = new FakeServer();
    const { adapter, told } = await watching(server);
    // The change comes before the close, and the read of its row ends after it.
    server.emit("fake/s-people", { operationType: "insert", documentKey: { _id: "p9" }, fullDocument: { _id: "p9", _seq: 90 } });
    await adapter.close();
    await adapter.close();
    await new Promise((resolve) => setImmediate(resolve));
    expect([server.streams.size, told]).toEqual([0, []]);
  });

  it("starts no watcher for a listener that comes after the close", async () => {
    const server = new FakeServer();
    const adapter = await open(server);
    await adapter.close();
    listen(adapter);
    await new Promise((resolve) => setImmediate(resolve));
    await new Promise((resolve) => setImmediate(resolve));
    expect(server.streams.size).toBe(0);
  });

  it("gives a line with no class of an error no error.type", async () => {
    await capture.reset();
    watchLogger().log("info", "a line", {});
    const [record] = await capture.logRecords();
    expect(Object.keys(record!.attributes).sort()).toEqual(["db.system.name", "procedures.datastore.watch.level"]);
  });
});
