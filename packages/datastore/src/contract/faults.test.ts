/**
 * The faults of the connection to a store: seeded plans of rigor-chaos cut, reset and delay the calls in reads, in writes
 * and in changes of the definitions. No write is lost with a success answer, and each fault gives a reason and the next
 * step. The tests with a real server and a real network are in `faults.server.test.ts`.
 */

import { mkdtempSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { faultPlan, faultPlanOf, type Fault } from "@mark1russell7/rigor-chaos";
import { canonicalJson, seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase } from "@mark1russell7/sqlite";
import { Client, createProcedure, createRegistry, defineModule, PortTransport, ProcedureServer, REGISTRY_READ_EFFECTS } from "@procedures/client";
import fc from "fast-check";
import { MongoBulkWriteError, MongoClient, MongoNetworkError, MongoServerError, type BulkWriteResult } from "mongodb";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { faultyAdapter, STORE_SECRET } from "../../test/faulty-adapter.js";
import { applyChanges, catalogRows, schemaAlgebra, type Catalog, type SchemaChange } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { CONTRACT_CATALOG, PEOPLE, row, TASKS } from "../testing/fixtures.js";
import { openDatastore, STORE_FAULT_CODES, StoreFault, storeFaultCode, withFaults, type Datastore, type StoreAdapter, type StoreWork } from "./index.js";

const folder = mkdtempSync(join(tmpdir(), "datastore-faults-"));
const open: StoreAdapter[] = [];
afterEach(async () => {
  for (const adapter of open.splice(0)) await adapter.close();
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

let files = 0;
/** The two stores that run with no server. The path of a file stays the same after a restart. */
const STORES: readonly (readonly [string, () => (catalog: Catalog) => StoreAdapter])[] = [
  ["memory", () => { const adapter = memoryAdapter(); return () => adapter; }],
  ["sqlite", () => { const path = join(folder, `${files++}.db`); return (catalog) => sqliteAdapter({ catalog, path }); }],
];
const algebra = schemaAlgebra(CONTRACT_CATALOG.workspace);
const storeOn = (adapter: StoreAdapter, catalog: Catalog = CONTRACT_CATALOG): Datastore<SchemaChange> => {
  open.push(adapter);
  return openDatastore({ catalog, adapter, changes: algebra });
};
const cutAt = (connection: number, direction: Fault["direction"], kind: "cut" | "reset" = "cut"): Fault => ({ connection, direction, at: { frame: 0 }, kind });

/** This function reads the rows of the tables of a store with no fault. */
const rowsOf = async (adapter: StoreAdapter, collections: readonly string[]): Promise<string> =>
  canonicalJson(await Promise.all(collections.map(async (name) => (await adapter.collection(name).getAll()).map(({ id, values }) => ({ id, values })).sort((a, b) => (a.id < b.id ? -1 : 1)))));

describe("the reason of a fault", () => {
  const error = (fields: object, message = STORE_SECRET): Error => Object.assign(new Error(message), fields);

  it.each<[string, unknown, string | undefined]>([
    ["a refused connection", error({ code: "ECONNREFUSED", syscall: "connect" }), "STORE_UNREACHABLE"],
    ["a connection that did not open in time", error({ code: "ETIMEDOUT", syscall: "connect" }), "STORE_UNREACHABLE"],
    ["a fetch with no server", new TypeError("fetch failed", { cause: error({ code: "ECONNREFUSED" }) }), "STORE_UNREACHABLE"],
    ["Postgres that starts", error({ code: "57P03" }), "STORE_UNREACHABLE"],
    ["a reset", error({ code: "ECONNRESET", syscall: "read" }), "STORE_CUT"],
    ["Postgres that stops", error({ code: "57P01" }), "STORE_CUT"],
    ["Postgres with a closed socket", error({}, "Connection terminated unexpectedly"), "STORE_CUT"],
    ["Postgres with no free connection in time", error({}, "timeout exceeded when trying to connect"), "STORE_UNREACHABLE"],
    ["Postgres that opens no connection in time", error({}, "Connection terminated due to connection timeout"), "STORE_UNREACHABLE"],
    ["Postgres with a connection that had an error before", error({}, "Client has encountered a connection error and is not queryable"), "STORE_CUT"],
    ["Postgres with no answer in time", error({}, "Query read timeout"), "STORE_TIMEOUT"],
    ["MySQL that closes the connection", error({ code: "PROTOCOL_CONNECTION_LOST" }), "STORE_CUT"],
    ["MySQL with a closed connection", error({}, "Can't add new command when connection is in closed state"), "STORE_CUT"],
    ["MySQL with a passed time limit", error({ code: "ER_QUERY_TIMEOUT" }), "STORE_TIMEOUT"],
    ["Redis with a closed socket", error({}, "Socket closed unexpectedly"), "STORE_CUT"],
    ["Redis with a closed client", error({}, "Connection is closed."), "STORE_CUT"],
    ["Redis with no answer in time", error({}, "Command timed out"), "STORE_TIMEOUT"],
    ["Redis that reads its file", error({}, "LOADING Redis is loading the dataset in memory"), "STORE_UNREACHABLE"],
    ["Redis with a long script", error({}, "BUSY Redis is busy running a script."), "STORE_BUSY"],
    ["an error of an adapter that states the code of the fault", error({ code: "STORE_TIMEOUT" }), "STORE_TIMEOUT"],
    ["a text of a driver that is not at the start", error({}, "a row has the text Command timed out"), undefined],
    ["a network error of MongoDB", new MongoNetworkError("connection 3 closed"), "STORE_CUT"],
    ["a write of many documents that MongoDB did not answer", new MongoBulkWriteError(new MongoNetworkError("read ECONNRESET", { cause: error({ code: "ECONNRESET", syscall: "read" }) }), {} as BulkWriteResult), "STORE_CUT"],
    ["a write of many documents with a wrong value", new MongoBulkWriteError({ message: "bad", code: 121 }, {} as BulkWriteResult), undefined],
    ["MongoDB with a new primary", new MongoServerError({ message: "not primary", code: 10107 }), "STORE_CUT"],
    ["a commit of MongoDB with no answer", error({ name: "MongoServerSelectionError", errorLabels: ["UnknownTransactionCommitResult"] }), "STORE_CUT"],
    ["a timeout of a fetch", error({ name: "TimeoutError" }), "STORE_TIMEOUT"],
    ["a passed time limit of MongoDB", new MongoServerError({ message: "time", code: 50 }), "STORE_TIMEOUT"],
    ["a lock of MySQL", error({ code: "ER_LOCK_WAIT_TIMEOUT" }), "STORE_BUSY"],
    ["a lock of SQLite", error({ code: "ERR_SQLITE_ERROR", errcode: 517 }), "STORE_BUSY"],
    ["a full disk of SQLite", error({ code: "ERR_SQLITE_ERROR", errcode: 13 }), undefined],
    ["a wrong query of MongoDB", new MongoServerError({ message: "bad", code: 2 }), undefined],
    ["a fault of a program", new RangeError("no"), undefined],
    ["a text", "ECONNRESET", undefined],
    ["nothing", undefined, undefined],
  ])("gives %s its code", (_name, value, code) => expect(storeFaultCode(value)).toBe(code));

  it("ends on a circle of causes", () => {
    const circle = error({});
    circle.cause = circle;
    expect(storeFaultCode(circle)).toBeUndefined();
  });

  it("knows the errors of a real socket and of the real driver with no server", async () => {
    const socket = await new Promise<unknown>((resolve) => connect(1, "127.0.0.1").on("error", resolve));
    expect(storeFaultCode(socket)).toBe("STORE_UNREACHABLE");
    const client = new MongoClient("mongodb://127.0.0.1:1/", { serverSelectionTimeoutMS: 50 });
    expect(storeFaultCode(await client.db("x").command({ ping: 1 }).catch((reason: unknown) => reason))).toBe("STORE_UNREACHABLE");
    await client.close();
  });

  it("does not say that nothing changed when the driver of MongoDB can have sent the write before", async () => {
    // The driver sends a cut write again. When the second try finds no server, the caller gets only the error of the second try.
    const client = new MongoClient("mongodb://127.0.0.1:1/", { serverSelectionTimeoutMS: 50 });
    const selection = await client.db("x").collection("y").insertOne({}).catch((reason: unknown) => reason);
    await client.close();
    expect(new StoreFault("STORE_UNREACHABLE", "write", selection)).toMatchObject({ changed: "unknown", retryable: false });
    expect(new StoreFault("STORE_UNREACHABLE", "write", new Error("in a different error", { cause: selection }))).toMatchObject({ changed: "unknown" });
    expect(new StoreFault("STORE_UNREACHABLE", "read", selection)).toMatchObject({ changed: "nothing", retryable: true });
    // The server or the driver can tell that no write is in the store.
    for (const label of ["NoWritesPerformed", "TransientTransactionError"]) expect(new StoreFault("STORE_BUSY", "write", new MongoServerError({ message: "conflict", code: 112, errorLabels: [label] }))).toMatchObject({ changed: "nothing", retryable: true });
    expect(new StoreFault("STORE_BUSY", "write", new MongoServerError({ message: "conflict", code: 112 }))).toMatchObject({ changed: "unknown" });
  });

  it("tells a person the reason, the effect and the next step, with no text of the store", async () => {
    const words = (code: (typeof STORE_FAULT_CODES)[number], work: StoreWork) => {
      const { message, changed, retryable } = new StoreFault(code, work, new Error(STORE_SECRET));
      return [message, changed, retryable];
    };
    const again = "Nothing changed. Try again.";
    const look = "It is not known if the store has the change. Read the data again, and do the change again only if it is not there.";
    const rest = "The store can have a part of the change. Do the same change again: the store then does only the rest.";
    expect(words("STORE_UNREACHABLE", "write")).toEqual([`The store does not answer, and no connection to it opens. ${again}`, "nothing", true]);
    expect(words("STORE_CUT", "read")).toEqual([`The connection to the store closed before its answer. ${again}`, "nothing", true]);
    expect(words("STORE_CUT", "write")).toEqual([`The connection to the store closed before its answer. ${look}`, "unknown", false]);
    expect(words("STORE_TIMEOUT", "write")).toEqual([`The store gave no answer in time. ${look}`, "unknown", false]);
    expect(words("STORE_BUSY", "write")).toEqual([`A different program holds a lock of the store. ${again}`, "nothing", true]);
    for (const code of STORE_FAULT_CODES) expect(words(code, "definitions")).toEqual([expect.stringContaining(rest), "unknown", true]);
    const first = new StoreFault("STORE_CUT", "read");
    await expect(withFaults("write", () => Promise.reject(first))).rejects.toBe(first);
  });

  it("reaches the caller of a procedure over a transport with the code, the reason and the retry", async () => {
    const adapter = faultyAdapter(memoryAdapter(), faultPlanOf([cutAt(0, "down", "reset")]));
    const store = storeOn(adapter);
    const person = createProcedure().path(["garden", "person"]).input(z.object({ id: z.string() })).output(z.unknown()).meta({ description: "One person", tags: [], args: ["id"], shorts: {}, output: "json", effects: REGISTRY_READ_EFFECTS })
      .handler(async ({ id }: { id: string }) => (await store.collection("people").get(id)) ?? null).build();
    const registry = createRegistry(defineModule("garden", [person]));
    const server = new ProcedureServer({ registry });
    server.registerFromRegistry();
    await server.start();
    const { port1, port2 } = new MessageChannel();
    const [serverSide, clientSide] = [new PortTransport(port1, { serve: server }), new PortTransport(port2)];
    try {
      const call = (): Promise<unknown> => new Client(clientSide).call({ service: "garden", operation: "person" }, { id: "p1" });
      const fault = (await call().catch((reason: unknown) => reason)) as Error;
      expect(fault).toMatchObject({ code: "STORE_CUT", retryable: true, message: "The connection to the store closed before its answer. Nothing changed. Try again." });
      expect(JSON.stringify(fault)).not.toContain(STORE_SECRET);
      // The retry of the person works.
      await expect(call()).resolves.toBeNull();
    } finally {
      clientSide.close();
      serverSide.close();
      port1.close();
      await server.stop();
    }
  });

  it("puts the code into the telemetry, and no text of the store", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const store = storeOn(faultyAdapter(memoryAdapter(), faultPlanOf([cutAt(0, "up"), cutAt(1, "down")])));
      await expect(store.collection("people").get("p1")).rejects.toMatchObject({ code: "STORE_CUT" });
      await expect(store.collection("people").set("p1", PEOPLE[0]!)).rejects.toMatchObject({ code: "STORE_CUT", changed: "unknown" });
      const spans = await capture.spans();
      expect(spans.map(({ name, attributes }) => [name.split(" ")[0], attributes["error.type"]])).toEqual([["get", "STORE_CUT"], ["write", "STORE_CUT"], ["datastore.write", "STORE_CUT"]]);
      const text = JSON.stringify([spans.map(({ name, attributes, events, status }) => [name, attributes, events, status]), (await capture.logRecords()).map(({ body, attributes }) => [body, attributes])]);
      expect(text).toContain("STORE_CUT");
      expect(text).not.toContain(STORE_SECRET);
    } finally {
      unregister();
      await capture.shutdown();
    }
  });

  it("tells a person that a second program holds the lock of a SQLite file, and the retry works after it", async () => {
    const path = join(folder, "locked.db");
    const store = storeOn(sqliteAdapter({ catalog: CONTRACT_CATALOG, path, open: { busyTimeoutMs: 1 } }));
    const other = openDatabase(path, { busyTimeoutMs: 1 });
    other.exec("BEGIN IMMEDIATE");
    await expect(store.collection("people").set("p1", PEOPLE[0]!)).rejects.toMatchObject({ code: "STORE_BUSY", changed: "nothing", retryable: true });
    other.exec("ROLLBACK");
    await store.collection("people").set("p1", PEOPLE[0]!);
    expect(await store.collection("people").get("p1")).toEqual(PEOPLE[0]);
    other.close();
  });
});

describe.each(STORES)("the writes of %s behind faults", (_name, makeStore) => {
  const COLLECTIONS = ["s-people", "s-tasks"];
  /** One batch of writes. A task and its owner are in one batch, so a half batch breaks a link. */
  const batches = fc.array(
    fc.record({ person: fc.constantFrom(...PEOPLE), task: fc.option(fc.constantFrom(...TASKS.slice(0, 2))), age: fc.nat(99), restart: fc.boolean() }),
    { minLength: 1, maxLength: 8 },
  );

  it("lose no write with a success answer, and leave each other batch whole or not there", async () => {
    let cuts = 0;
    let kept = 0;
    await fc.assert(
      fc.asyncProperty(batches, fc.nat(1_000_000), async (list, seed) => {
        const connect = makeStore();
        let raw = connect(CONTRACT_CATALOG);
        const plan = faultPlan({ connections: 80, perConnection: 1, kinds: { cut: 1, reset: 1, delay: 3 }, within: { frame: 1 }, ranges: { delayMs: [1, 2], delayForMs: [1, 2] } }, seed);
        let calls = 0;
        // Each start of the store goes on with the next connections of the plan.
        const start = () => {
          const faulty = faultyAdapter(raw, { ...plan, faults: plan.faults.filter(({ connection }) => connection >= calls).map((fault) => ({ ...fault, connection: fault.connection - calls })) });
          return { faulty, store: openDatastore({ catalog: CONTRACT_CATALOG, adapter: faulty }) };
        };
        let { faulty, store } = start();
        for (const { person, task, age, restart } of list) {
          const before = await rowsOf(raw, COLLECTIONS);
          const next = { ...person, values: { ...person.values, s_age: age } };
          const own = task === null ? [] : [{ type: "set" as const, table: "tasks", id: `t-${person.id}`, row: { id: `t-${person.id}`, values: { ...task.values, s_owner: person.id, s_helper: null } } }];
          const answer = await store.write([{ type: "set", table: "people", id: person.id, row: next }, ...own]).then(() => "ok" as const, (error: unknown) => error);
          const after = await rowsOf(raw, COLLECTIONS);
          const inStore = (await raw.collection("s-people").get(person.id))?.values["s_age"] === age && (own.length === 0 || (await raw.collection("s-tasks").has(`t-${person.id}`)));
          if (answer === "ok") expect(inStore).toBe(true);
          else {
            cuts++;
            expect(answer).toBeInstanceOf(StoreFault);
            if ((answer as StoreFault).changed === "nothing" || !inStore) expect(after).toBe(before);
            else kept++;
          }
          if (!restart) continue;
          calls += faulty.calls.length;
          if (raw.system === "sqlite") await raw.close();
          raw = connect(CONTRACT_CATALOG);
          expect(await rowsOf(raw, COLLECTIONS)).toBe(after);
          ({ faulty, store } = start());
        }
        await raw.close();
      }),
      { seed: seedOf("datastore: faults in writes"), numRuns: 40 },
    );
    // The plans reach the two cases: a write that is not there, and a write that lost only its answer.
    expect([cuts > 20, kept > 5]).toEqual([true, true]);
  });
});

describe.each(STORES)("a change of the definitions of %s behind faults", (_name, makeStore) => {
  const CHANGES: readonly SchemaChange[] = [
    { op: "add-column", id: "col-peoplesize", table: "tbl-people0000", name: "size", type: "number" },
    { op: "rename-table", table: "tbl-tasks00000", name: "jobs" },
    { op: "add-table", id: "tbl-plants0000", name: "plants", title: "Plants" },
  ];
  const next = applyChanges(CONTRACT_CATALOG, CHANGES);
  if (next.tag === "err") throw new Error("the changes of the test do not fit");
  const records = Object.keys(catalogRows(CONTRACT_CATALOG));
  const catalogIn = (adapter: StoreAdapter) => rowsOf(adapter, records);

  /** This function opens a store that has the first catalog and one person, and gives the calls of a change with no fault. */
  const begin = async (connect: (catalog: Catalog) => StoreAdapter): Promise<StoreAdapter> => {
    const raw = connect(CONTRACT_CATALOG);
    await openDatastore({ catalog: CONTRACT_CATALOG, adapter: raw, changes: algebra }).change([]);
    await raw.write([{ type: "set", collection: "s-people", id: "p1", row: row("p1", { name: "Ada", age: 36 }) }]);
    return raw;
  };

  it("leave a stated catalog at each cut, and the same change again does the rest", async () => {
    const clean = await begin(makeStore());
    const before = await catalogIn(clean);
    const counted = faultyAdapter(clean, faultPlanOf([]));
    expect(await openDatastore({ catalog: CONTRACT_CATALOG, adapter: counted, changes: algebra }).change(CHANGES)).toMatchObject({ ok: true });
    const after = await catalogIn(clean);
    const steps = counted.calls.length;
    expect(counted.calls.slice(-2)).toEqual(clean.reshape === undefined ? [expect.stringContaining("getAll"), "write"] : ["reshape", "write"]);
    await clean.close();

    for (let call = 0; call < steps; call++) {
      for (const direction of ["up", "down"] as const) {
        const connect = makeStore();
        const raw = await begin(connect);
        const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: faultyAdapter(raw, faultPlanOf([cutAt(call, direction)])), changes: algebra });
        const answer = await store.change(CHANGES).catch((error: unknown) => error);
        const lostAnswer = call === steps - 1 && direction === "down";
        if (lostAnswer) {
          // The commit is in the store, and only its answer went. A read finds it, so the change is done.
          expect(answer).toMatchObject({ ok: true });
          expect(await catalogIn(raw)).toBe(after);
        } else {
          expect(answer).toMatchObject({ name: "StoreFault", code: "STORE_CUT", retryable: true });
          expect(store.catalog).toEqual(CONTRACT_CATALOG);
          expect(await catalogIn(raw)).toBe(before);
          expect(await store.change(CHANGES)).toMatchObject({ ok: true });
        }
        expect(store.catalog).toEqual(next.value);
        expect(await catalogIn(raw)).toBe(after);
        expect(await store.collection("people").get("p1")).toEqual(row("p1", { name: "Ada", age: 36 }));
        await store.collection("plants").set("x", { id: "x", values: {} });
        await store.close();
      }
    }
  });

  it("tell that the effect is not known when the read after the commit also fails, and the same change again ends well", async () => {
    const raw = await begin(makeStore());
    const probe = faultyAdapter(await begin(makeStore()), faultPlanOf([]));
    await openDatastore({ catalog: CONTRACT_CATALOG, adapter: probe, changes: algebra }).change(CHANGES);
    await probe.close();
    const last = probe.calls.length - 1;
    const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: faultyAdapter(raw, faultPlanOf([cutAt(last, "down"), cutAt(last + 1, "up")])), changes: algebra });
    await expect(store.change(CHANGES)).rejects.toMatchObject({ code: "STORE_CUT", changed: "unknown", retryable: true });
    expect(store.catalog).toEqual(CONTRACT_CATALOG);
    // The records are in the store. The same change finds them, and it is no conflict with a different program.
    expect(await store.change(CHANGES)).toEqual({ ok: true, catalog: next.value, records: 0 });
    await raw.close();
  });
});
