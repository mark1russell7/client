/**
 * The Postgres adapter with a pool of the tests: the statements of its connections, the end of a lost connection, the codes of its
 * faults, and the feed with a fake clock. The file `postgres.contract.test.ts` has the tests with a real server.
 */

import { fakeClock } from "@mark1russell7/service/testing";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { read, write, type SqlNote } from "../sql/index.js";
import { DATASTORE_WATCH_EVENT } from "../telemetry.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { channelOf } from "./dialect.js";
import { listenTo } from "./feed.js";
import { POSTGRES_CAPABILITIES, postgresAdapter, postgresDialect, type PostgresClient, type PostgresPool } from "./index.js";
import { connectionOf } from "./pool.js";

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
beforeAll(() => {
  unregister = capture.register();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

type Query = Parameters<PostgresClient["query"]>[0];
type Answer = Awaited<ReturnType<PostgresClient["query"]>>;

/** A connection of the tests. A test starts its events. */
class FakeClient implements PostgresClient {
  readonly listeners = new Map<string, Set<(value: never) => void>>();
  readonly released: (boolean | undefined)[] = [];
  readonly query: (query: Query) => Promise<Answer>;
  constructor(answer: (query: Query) => Partial<Answer>) {
    this.query = async (query) => ({ rows: [], rowCount: null, ...answer(query) });
  }
  on(event: string, listener: (value: never) => void): this {
    this.listeners.set(event, (this.listeners.get(event) ?? new Set()).add(listener));
    return this;
  }
  removeListener(event: string, listener: (value: never) => void): this {
    this.listeners.get(event)?.delete(listener);
    return this;
  }
  release(isBroken?: boolean): void {
    this.released.push(isBroken);
  }
  /** This method calls each listener of an event. */
  emit(event: string, value?: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) listener(value as never);
  }
}

/** This function makes a pool that keeps its connections and its queries. */
function fakePool(answer: (query: Query) => Partial<Answer> = () => ({})) {
  const clients: FakeClient[] = [];
  const queries: Query[] = [];
  const faults: Error[] = [];
  const pool: PostgresPool = {
    connect: async () => {
      const fault = faults.shift();
      if (fault !== undefined) throw fault;
      const client = new FakeClient((query) => {
        queries.push(query);
        return answer(query);
      });
      clients.push(client);
      return client;
    },
  };
  return { pool, clients, queries, faults, texts: () => queries.map(({ text }) => text) };
}

/** This function waits until the work of now is done. */
const settle = (): Promise<void> => new Promise((resolve) => void setTimeout(resolve, 0));

describe("a connection", () => {
  it("sends the values next to the text, and gives the rows and the count", async () => {
    const { pool, queries } = fakePool(({ text }) => (text === "SELECT 1" ? { rows: [{ a: 1 }] } : { rowCount: 3 }));
    const connection = await connectionOf(pool);
    expect(await connection.run(read("SELECT 1"))).toEqual({ rows: [{ a: 1 }], changes: 0 });
    expect(await connection.run(write("DELETE $1", ["x"]))).toEqual({ rows: [], changes: 3 });
    expect(queries).toEqual([{ text: "SELECT 1" }, { text: "DELETE $1", values: ["x"] }]);
  });

  it("goes back to the pool with no listener, and the pool closes a lost one", async () => {
    const { pool, clients } = fakePool();
    (await connectionOf(pool)).release(false);
    (await connectionOf(pool)).release(true);
    const lost = await connectionOf(pool);
    clients[2]!.emit("error", new Error("the server went away"));
    lost.release(false);
    expect(clients.map(({ released }) => released)).toEqual([[false], [true], [true]]);
    expect(clients.map(({ listeners }) => listeners.get("error")!.size)).toEqual([0, 0, 0]);
  });
});

describe("the adapter", () => {
  it("makes the schema, the tables, the keys and the triggers in one transaction behind a lock", async () => {
    const { pool, texts, queries, clients } = fakePool();
    const adapter = await postgresAdapter({ catalog: CONTRACT_CATALOG, pool, schema: "gar\"den" });
    const all = texts();
    expect(all[0]).toBe("BEGIN");
    expect(queries[1]).toEqual({ text: "SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", values: [channelOf("gar\"den")] });
    expect(all[2]).toMatch(/^WITH own AS \(.*\) SELECT 'column' AS kind/);
    expect(all[3]).toBe('CREATE SCHEMA "gar""den"');
    expect(all[4]).toMatch(/^CREATE FUNCTION "gar""den"."tell:/);
    expect(all.at(-1)).toBe("COMMIT");
    const people = all.find((text) => text.startsWith('CREATE TABLE "gar""den"."s-people"'));
    expect(people).toContain('"_seq" bigint GENERATED BY DEFAULT AS IDENTITY');
    expect(people).toContain('text COLLATE "C" PRIMARY KEY NOT NULL');
    const tables = all.filter((text) => text.startsWith("CREATE TABLE")).length;
    expect(all.filter((text) => text.startsWith("CREATE TRIGGER"))).toHaveLength(tables);
    // A key comes after each table, so two tables can link to one another.
    const keys = all.flatMap((text, index) => (text.includes("FOREIGN KEY") ? [index] : []));
    expect(Math.min(...keys)).toBeGreaterThan(all.findLastIndex((text) => text.startsWith("CREATE TABLE")));
    for (const index of keys) expect(all[index]).toMatch(/DEFERRABLE INITIALLY DEFERRED$/);
    expect(clients.map(({ released }) => released)).toEqual([[false]]);
    expect(adapter.capabilities).toBe(POSTGRES_CAPABILITIES);
    await adapter.close();
  });

  it("reads the features and does the text of a person with its schema as the place of each name", async () => {
    const { pool, texts, queries, clients } = fakePool(({ text }) => (text === "UPDATE a" ? { rowCount: 2 } : text.includes("pg_get_viewdef") ? { rows: [{ text: "CREATE VIEW names AS SELECT 1" }] } : {}));
    const adapter = await postgresAdapter({ catalog: CONTRACT_CATALOG, pool, schema: "garden" });
    queries.length = 0;
    expect(await adapter.features!()).toEqual([{ kind: "view", stored: "names", text: "AS SELECT 1" }]);
    const placeAt = (all: readonly string[]): number => all.findIndex((text) => text.includes("garden"));
    expect([texts()[0], texts().at(-1)]).toEqual([expect.stringMatching(/^BEGIN/), "COMMIT"]);
    expect(placeAt(texts())).toBeGreaterThan(0);
    expect(placeAt(texts())).toBeLessThan(texts().findIndex((text) => text.includes("pg_get_viewdef")));
    queries.length = 0;
    expect(await adapter.native!.write("UPDATE a", [], 11)).toEqual({ rows: [], changes: 2 });
    expect(texts()).toEqual(["BEGIN", expect.stringContaining("garden"), "UPDATE a", "COMMIT"]);
    // The text can change the settings of its session, so the pool does not get the connection back.
    expect(clients.at(-1)!.released).toEqual([true]);
    await adapter.close();
  });

  it("closes the connection of a read that got no answer in time, because the answer can come later", async () => {
    let error: Error | undefined;
    const { pool, clients } = fakePool(() => {
      if (error !== undefined) throw error;
      return {};
    });
    const adapter = await postgresAdapter({ catalog: CONTRACT_CATALOG, pool });
    // The next line is the text of `pg`. An error of a statement leaves the connection good.
    for (const [reason, isBroken] of [[new Error("Query read timeout"), true], [Object.assign(new Error("no table"), { code: "42P01" }), false]] as const) {
      error = reason;
      await expect(adapter.collection("s-people").get("p1")).rejects.toBe(reason);
      expect(clients.at(-1)!.released).toEqual([isBroken]);
    }
    await adapter.close();
  });

  it("uses the schema public, and names its writer in each transaction of rows", async () => {
    const { pool, queries } = fakePool();
    const adapter = await postgresAdapter({ catalog: CONTRACT_CATALOG, pool });
    queries.length = 0;
    await adapter.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }]);
    await adapter.write([{ type: "delete", collection: "s-people", id: "p1" }]);
    expect(queries.filter(({ text }) => text.startsWith("BEGIN")).map(({ text }) => text)).toEqual(Array.from({ length: 2 }, () => "BEGIN ISOLATION LEVEL REPEATABLE READ"));
    const writers = queries.filter(({ text }) => text.startsWith("SELECT set_config")).map(({ values }) => values);
    expect(writers).toHaveLength(2);
    expect(writers[0]).toEqual([expect.stringMatching(/^[0-9a-f-]{36}$/)]);
    expect(writers[1]).toEqual(writers[0]);
    expect(queries.some(({ text }) => text.includes('INSERT INTO "public"."s-people"'))).toBe(true);
    await adapter.close();
  });

  it("reads a JSON cell as its text, so the pool cannot change a number or the word null", async () => {
    const { pool, queries } = fakePool(({ text }) => (text.includes('FROM "public"."s-documents"') ? { rows: [{ _id: "d1", _rest: null, s_body: "null" }] } : {}));
    const adapter = await postgresAdapter({ catalog: CONTRACT_CATALOG, pool });
    expect(await adapter.collection("s-documents").getAll()).toEqual([{ id: "d1", values: { s_body: null } }]);
    expect(queries.at(-1)!.text).toContain('CAST("s_body" AS text)');
    await adapter.close();
  });

  it("starts the feed with the first listener, and ends it at the close", async () => {
    const { pool, clients, texts } = fakePool();
    const adapter = await postgresAdapter({ catalog: CONTRACT_CATALOG, pool });
    adapter.observe!(() => undefined);
    await settle();
    expect(texts().at(-1)).toBe(`LISTEN "${channelOf("public")}"`);
    expect(clients.at(-1)!.released).toEqual([]);
    await adapter.close();
    await settle();
    expect(clients.at(-1)!.released).toEqual([true]);
  });
});

describe("the dialect", () => {
  const dialect = postgresDialect({ schema: "public", writer: "w" });

  it.each([
    ["23503", "link"],
    ["23505", "unique"],
    ["40001", "retry"],
    ["40P01", "retry"],
    ["22021", "value"],
    ["22003", "range"],
    ["42P01", undefined],
  ])("gives the code %s the fault %s", (code, fault) => {
    expect(dialect.faultOf({ code })).toBe(fault);
  });

  it("gives no fault for an error with no code", () => {
    expect(dialect.faultOf(new Error("lost"))).toBeUndefined();
    expect(dialect.faultOf(null)).toBeUndefined();
  });

  it("gives each schema its own channel, with a name that Postgres does not cut", () => {
    const channels = ["public", "Public", "a".repeat(200)].map(channelOf);
    expect(new Set(channels).size).toBe(3);
    for (const channel of channels) expect(channel.length).toBeLessThanOrEqual(63);
  });
});

describe("the feed", () => {
  /** This function starts a feed with a pool and a clock of the tests. */
  async function listen(faults: readonly Error[] = []) {
    const made = fakePool();
    made.faults.push(...faults);
    const clock = fakeClock(0);
    const told: SqlNote[][] = [];
    const stop = listenTo({ pool: made.pool, channel: "datastore:x", writer: "own", clock, tell: (notes) => told.push([...notes]) });
    await settle();
    /** This function sends messages on the last connection. */
    const send = (...messages: unknown[]): void => {
      for (const message of messages) made.clients.at(-1)!.emit("notification", { payload: typeof message === "string" ? message : JSON.stringify(message) });
    };
    return { ...made, clock, told, stop, send };
  }
  /** This function gives the kind and the count of tries of each log record. */
  const records = async () => (await capture.logRecords()).filter(({ eventName }) => eventName === DATASTORE_WATCH_EVENT).map(({ attributes }) => [attributes["procedures.datastore.watch.operation"], attributes["procedures.datastore.watch.attempt"]]);

  it("tells the changes of one commit with one call, and not the changes of its own adapter", async () => {
    const { told, stop, send } = await listen();
    send(["set", "other", "s-people", "p1"], ["set", "own", "s-people", "p2"], ["delete", null, "s-tasks", "t1"]);
    await settle();
    send(["set", "other", "s-people", "p3"]);
    await settle();
    expect(told).toEqual([[{ kind: "set", collection: "s-people", id: "p1" }, { kind: "delete", collection: "s-tasks", id: "t1" }], [{ kind: "set", collection: "s-people", id: "p3" }]]);
    expect(await records()).toEqual([]);
    stop();
  });

  it("gives a log record for a message with an id that is too long, and for a message of a different kind", async () => {
    const { told, stop, send, clients } = await listen();
    send(["long", "other", "s-people"], "no list", ["set", "other", 5, "p1"], { kind: "set" });
    clients[0]!.emit("notification", {});
    await settle();
    expect(told).toEqual([]);
    expect(await records()).toEqual([["long", undefined], ["unknown", undefined], ["unknown", undefined], ["unknown", undefined], ["unknown", undefined]]);
    stop();
  });

  it("opens a new connection after a longer wait each time, and tells the gap with a log record", async () => {
    // The random part of each wait is zero.
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { clients, clock, faults, told, stop, send } = await listen([new Error("the server starts")]);
    expect(clients).toHaveLength(0);
    faults.push(new Error("the server starts"));
    await clock.advance(250);
    await settle();
    expect(clients).toHaveLength(0);
    await clock.advance(499);
    await settle();
    expect(clients).toHaveLength(0);
    await clock.advance(1);
    await settle();
    expect(clients).toHaveLength(1);
    expect(await records()).toEqual([[undefined, 1], [undefined, 2], ["reset", 2]]);
    // The count of the tries starts again after a connection that listens.
    clients[0]!.emit("end");
    await settle();
    expect(clients[0]!.released).toEqual([true]);
    await clock.advance(250);
    await settle();
    expect(clients).toHaveLength(2);
    clients[1]!.emit("error", new Error("lost"));
    await settle();
    await clock.advance(250);
    await settle();
    send(["set", "other", "s-people", "p1"]);
    await settle();
    expect(told).toEqual([[{ kind: "set", collection: "s-people", id: "p1" }]]);
    stop();
  });

  it("stops during a wait, during a listen, and before the connection comes", async () => {
    const waiting = await listen([new Error("the server starts")]);
    expect(waiting.clock.pending).toBe(1);
    waiting.stop();
    await settle();
    expect(waiting.clock.pending).toBe(0);
    expect(waiting.clients).toHaveLength(0);

    const listening = await listen();
    listening.send(["set", "other", "s-people", "p1"]);
    listening.stop();
    await settle();
    expect(listening.told).toEqual([]);
    expect(listening.clients.map(({ released }) => released)).toEqual([[true]]);
    expect(listening.clock.pending).toBe(0);

    const { pool, clients, texts } = fakePool();
    listenTo({ pool, channel: "x", writer: "own", clock: fakeClock(0), tell: () => undefined })();
    await settle();
    expect(clients.map(({ released }) => released)).toEqual([[true]]);
    expect(texts()).toEqual([]);

    const failing = fakePool();
    failing.faults.push(new Error("the server starts"));
    const clock = fakeClock(0);
    listenTo({ pool: failing.pool, channel: "x", writer: "own", clock, tell: () => undefined })();
    await settle();
    expect(clock.pending).toBe(0);
  });
});
