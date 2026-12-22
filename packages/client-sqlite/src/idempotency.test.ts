/**
 * The store of keyed calls in SQLite. The first block runs a host on HTTP with a database file,
 * and starts it again between two sends of one key. The other blocks test the table: its time to
 * live, its limit, its transactions and its faults.
 */

import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as z from "zod";
import { openDatabase } from "@mark1russell7/sqlite";
import { HttpTransport, IDEMPOTENCY_KEY_METADATA, ProcedureServer, createProcedure, createRegistry, durableResults, pathToMethod, type IdempotencyStore } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import { sqliteIdempotencyStore } from "./idempotency.js";

type Database = ReturnType<typeof openDatabase>;

const cleanups: Array<() => unknown> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function tempFile(): string {
  const dir = mkdtempSync(join(tmpdir(), "client-sqlite-idempotency-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return join(dir, "host.db");
}

/** An open database that the end of the test closes. */
function databaseOf(path = ":memory:"): Database {
  const db = openDatabase(path);
  cleanups.push(() => db.isOpen && db.close());
  return db;
}

const keysOf = (db: Database, table = "idempotency_keys"): unknown[] => db.prepare(`SELECT key FROM "${table}" ORDER BY key`).all().map((row) => row["key"]);

/** A host process: its database, its server and its HTTP listener. `stop` ends all three. */
async function startHost(file: string, stored: boolean) {
  const db = databaseOf(file);
  db.exec("CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY, item TEXT NOT NULL) STRICT");
  const create = createProcedure()
    .path(["orders", "create"])
    .input(z.object({ item: z.string() }))
    .output(z.object({ id: z.number(), item: z.string() }))
    .meta({ effects: { writes: ["orders"] } })
    .handler(async ({ item }) => ({ id: Number(db.prepare("INSERT INTO orders (item) VALUES (?)").run(item).lastInsertRowid), item }))
    .build();
  const server = new ProcedureServer({
    registry: createRegistry({ name: "orders", procedures: [create] }),
    idempotency: stored ? { store: durableResults(sqliteIdempotencyStore(db)) } : {},
  });
  server.registerFromRegistry();
  await server.start();
  const handle = procedureHandler(server);
  const http = createServer((request, response) => {
    if (!handle(request, response)) response.writeHead(404).end();
  });
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  let running = true;
  const stop = async (): Promise<void> => {
    if (!running) return;
    running = false;
    http.closeAllConnections();
    await new Promise((resolve) => http.close(resolve));
    await server.stop();
    db.close();
  };
  cleanups.push(stop);
  const baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
  return { db, stop, baseUrl };
}

/** One try of a call with a key, as the retry middleware sends it. */
async function send(baseUrl: string, key: string): Promise<unknown> {
  const items: unknown[] = [];
  for await (const item of new HttpTransport({ baseUrl }).send({
    id: "call",
    method: pathToMethod(["orders", "create"]),
    payload: { item: "tea" },
    metadata: { [IDEMPOTENCY_KEY_METADATA]: key },
  })) {
    items.push(item.status.type === "error" ? item.status : item.payload);
  }
  return items[0];
}

describe("a restart of a host between two sends of one key", () => {
  /** This function sends one key before and after a restart, and gives the two answers and the orders. */
  async function acrossRestart(stored: boolean) {
    const file = tempFile();
    const before = await startHost(file, stored);
    const first = await send(before.baseUrl, "key-1");
    await before.stop();
    const after = await startHost(file, stored);
    const second = await send(after.baseUrl, "key-1");
    return { first, second, orders: after.db.prepare("SELECT count(*) AS n FROM orders").get()!["n"], after };
  }

  it("does one write, and the second send gets the first answer", async () => {
    const { first, second, orders, after } = await acrossRestart(true);
    expect(first).toEqual({ id: 1, item: "tea" });
    expect(second).toEqual(first);
    expect(orders).toBe(1);
    // A new key is a new call
    expect(await send(after.baseUrl, "key-2")).toEqual({ id: 2, item: "tea" });
  });

  it("does two writes without the store, so the store makes the difference", async () => {
    const { second, orders } = await acrossRestart(false);
    expect(second).toEqual({ id: 2, item: "tea" });
    expect(orders).toBe(2);
  });
});

describe("the table of the store", () => {
  const kept = (text: string, settledAt: number) => ({ text, settledAt });

  it("gives the result of a key, replaces it and removes it", () => {
    const store = sqliteIdempotencyStore(databaseOf());
    expect(store.get("a")).toBeUndefined();
    store.set("a", kept("1", 10.5), 100);
    expect(store.get("a")).toEqual(kept("1", 10.5));
    store.set("a", kept("2", 20), 110);
    expect(store.get("a")).toEqual(kept("2", 20));
    store.delete("a");
    expect(store.get("a")).toBeUndefined();
  });

  it("removes the expired results at a write", () => {
    const db = databaseOf();
    const store = sqliteIdempotencyStore(db);
    store.set("old", kept("1", 0), 100);
    store.set("new", kept("2", 99), 199);
    expect(keysOf(db)).toEqual(["new", "old"]);
    store.set("newer", kept("3", 100), 200);
    expect(keysOf(db)).toEqual(["new", "newer"]);
  });

  it("keeps maxEntries results: the result that expires first goes first", () => {
    const db = databaseOf();
    const store = sqliteIdempotencyStore(db, { maxEntries: 2 });
    for (const [index, key] of ["a", "b", "c"].entries()) store.set(key, kept(key, index), 100 + index);
    expect(keysOf(db)).toEqual(["b", "c"]);
    // A new result of a key that the table has takes no more place
    store.set("b", kept("b2", 3), 103);
    expect(keysOf(db)).toEqual(["b", "c"]);
    store.set("d", kept("d", 4), 104);
    expect(keysOf(db)).toEqual(["b", "d"]);
  });

  it.each([0, -1, 1.5, Number.NaN])("refuses the limit %s", (maxEntries) => {
    expect(() => sqliteIdempotencyStore(databaseOf(), { maxEntries })).toThrow(RangeError);
  });

  it("keeps two tables of one file apart, and refuses a name that is not a table name", () => {
    const db = databaseOf();
    const one = sqliteIdempotencyStore(db, { table: "one" });
    const two = sqliteIdempotencyStore(db, { table: "two" });
    one.set("a", kept("1", 0), 100);
    expect(two.get("a")).toBeUndefined();
    expect(keysOf(db, "one")).toEqual(["a"]);
    expect(() => sqliteIdempotencyStore(db, { table: 'x" (y); --' })).toThrow(TypeError);
  });

  it("writes in a transaction of the caller, and the rollback of the caller removes the result", () => {
    const db = databaseOf();
    const store = sqliteIdempotencyStore(db);
    db.exec("BEGIN");
    store.set("a", kept("1", 0), 100);
    db.exec("ROLLBACK");
    expect(store.get("a")).toBeUndefined();
  });

  it("changes nothing when one statement of a write fails", () => {
    const db = databaseOf();
    const store = sqliteIdempotencyStore(db);
    store.set("old", kept("1", 0), 100);
    db.exec("CREATE TRIGGER no_delete BEFORE DELETE ON idempotency_keys BEGIN SELECT RAISE(ABORT, 'no'); END");
    expect(() => store.set("new", kept("2", 100), 200)).toThrow("no");
    expect(keysOf(db)).toEqual(["old"]);
  });
});

describe("a fault of the database", () => {
  it("does not fail the call: the host answers as without a store", async () => {
    const db = databaseOf();
    const store: IdempotencyStore = sqliteIdempotencyStore(db);
    db.close();
    let runs = 0;
    const lines: unknown[] = [];
    const server = new ProcedureServer({
      registry: createRegistry({
        name: "orders",
        procedures: [
          createProcedure()
            .path(["orders", "create"])
            .input(z.object({}))
            .output(z.number())
            .meta({ effects: { writes: ["orders"] } })
            .handler(async () => ++runs)
            .build(),
        ],
      }),
      idempotency: { store: durableResults(store) },
      logger: { log: (_level, _message, fields) => void lines.push(fields) },
    });
    server.registerFromRegistry();
    const call = () => server.handle({ id: "1", method: pathToMethod(["orders", "create"]), payload: {}, metadata: { [IDEMPOTENCY_KEY_METADATA]: "key-1" } });
    expect((await call()).payload).toBe(1);
    // The memory of the process still has the result
    expect((await call()).payload).toBe(1);
    expect(lines).toEqual([expect.objectContaining({ operation: "get" }), expect.objectContaining({ operation: "set" })]);
  });
});
