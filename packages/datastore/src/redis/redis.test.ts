/** The tests of the Redis adapter on a server in memory: the contract, the model, the kinds of the values, the list and the feed. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { fakeRedis } from "../../test/fake-redis.js";
import { followsModel } from "../../test/key-records.js";
import { REDIS_VALUES } from "../../test/redis-values.js";
import type { ContainerRecord } from "../catalog/index.js";
import { storeFaultCode } from "../contract/faults.js";
import { openDatastore, type EntryChange } from "../contract/index.js";
import { describeAdapterContract } from "../testing/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { REDIS_KINDS, redisAdapter, redisRecords, type RedisAdapterOptions, type RedisKind } from "./index.js";

/** The clock of the servers of this file. A case moves it. */
let time = 0;

describeAdapterContract(
  "redisAdapter",
  {
    create: () => redisAdapter(fakeRedis(() => time)),
    pass: async (ms) => void (time += ms),
    table: tableOf("Redis"),
  },
  { describe, it },
);

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

/** This function opens a datastore on a server in memory. */
function open(options: Partial<RedisAdapterOptions> = {}, server = fakeRedis(() => time)) {
  return { server, store: openDatastore({ catalog: SHAPES_CATALOG, adapter: redisAdapter({ ...server, ...options }) }) };
}

describe("a script of a person", () => {
  const { native } = redisAdapter(fakeRedis(() => 0));

  it("gets each value as a text, and its reply gives the rows", async () => {
    expect(await native!.read("return {ARGV[1], ARGV[2]}", [true, null], 10)).toEqual({ rows: [{ value: "true" }, { value: "" }], changes: 0 });
    expect(await native!.write("return redis.call('SET', 'a', ARGV[1])", ["x"], 10)).toEqual({ rows: [{ value: "OK" }], changes: 0 });
    const silent = redisAdapter({ send: async () => null });
    expect(await silent.native!.read("return nil", [], 10)).toEqual({ rows: [], changes: 0 });
  });

  it("gets its session of reads from the command EVAL_RO, with no key", async () => {
    const server = fakeRedis(() => 0);
    await redisAdapter(server).native!.read("return {ARGV[1], ARGV[2]}", ["a", "b"], 10);
    expect(server.log).toEqual([["EVAL_RO", "return {ARGV[1], ARGV[2]}", "0", "a", "b"]]);
  });

  it("gives an error of the server its first word as the code, and a fault stays a fault", async () => {
    const error = await rejects(() => native!.read("retur 1", [], 10), "a wrong script");
    expect(error).toMatchObject({ code: "ERR", message: expect.stringContaining("syntax error") });
    const fault = Object.assign(new Error("The connection ended"), { code: "ECONNRESET" });
    const cut = redisAdapter({ send: () => Promise.reject(fault) });
    expect(await rejects(() => cut.native!.read("return 1", [], 10), "a cut connection")).toBe(fault);
    // A server that a long script holds is busy, and the reason must stay with the new error.
    const busy = redisAdapter({ send: () => Promise.reject(new Error("BUSY Redis is busy running a script")) });
    expect(storeFaultCode(await rejects(() => busy.native!.read("return 1", [], 10), "a busy server"))).toBe("STORE_BUSY");
  });
});

describe("the keys in Redis", () => {
  it("give the answers of the model", async () => {
    await followsModel(() => {
      let now = 0;
      return { records: redisRecords(fakeRedis(() => now), "k:", "string"), pass: (ms) => void (now += ms) };
    });
  });

  it("have the id of their container at the start, or the text of the option, so the store reads the keys of a different program", async () => {
    const { server, store } = open();
    await store.keySpace("cache").set("a", { n: 1 });
    expect(await server.send(["SCAN", "0", "MATCH", "*", "COUNT", "9", "TYPE", "string"])).toEqual(["0", ["ctr-cache00000:a"]]);
    await server.send(["SET", "shop:cart:9", "plain text"]);
    const other = open({ prefixOf: ({ stored }) => (stored === "s-cache" ? "shop:" : "none:") }, server);
    expect(await other.store.keySpace("cache").entries()).toMatchObject([{ key: "cart:9", value: "plain text" }]);
  });

  it("have a list that takes the special characters of a pattern as they are, and that never sends KEYS", async () => {
    const { server, store } = open({ prefixOf: ({ id }) => `[${id}]*:` });
    const keys = store.keySpace("cache");
    const names = Array.from({ length: 40 }, (_none, n) => `n${String(n).padStart(2, "0")}`);
    for (const name of names) await keys.set(name, 1);
    await store.keySpace("other").set("n99", 1);
    server.log.length = 0;
    expect(await keys.keys({ after: "n04", limit: 3 })).toEqual(["n05", "n06", "n07"]);
    const commands = server.log.map(([name]) => name);
    expect(new Set(commands)).toEqual(new Set(["SCAN"]));
    expect(commands.length).toBeGreaterThan(10);
    expect(server.log.every((words) => words[words.indexOf("COUNT") + 1] === "1000")).toBe(true);
  });

  it("have no feed without the option subscribe, and the reason is in the list", async () => {
    const { store } = open({ subscribe: undefined });
    expect(store.capabilities["key-feed"]).toMatchObject({ level: "none", how: "The adapter is open without the option subscribe." });
    expect(await rejects(() => store.keySpace("cache").observe(() => undefined), "the feed")).toMatchObject({ code: "NO_CAPABILITY" });
  });

  it("refuse a write when the store is open for reads only, and refuse each table", async () => {
    let isClosed = false;
    const { server, store } = open({ readOnly: "A different team has the server.", close: async () => void (isClosed = true) });
    await server.send(["SET", "ctr-cache00000:a", "1"]);
    expect((await store.keySpace("cache").get("a"))?.value).toBe(1);
    expect(await rejects(() => store.keySpace("cache").set("a", 2), "a write")).toMatchObject({ code: "READ_ONLY", message: expect.stringContaining("A different team has the server.") });
    for (const call of [() => store.collection("people").getAll(), () => store.query({ format: "query/1", from: { table: "people" } })]) expect(await rejects(call, "a table")).toMatchObject({ code: "NO_CAPABILITY" });
    const adapter = redisAdapter(server);
    expect(await rejects(() => adapter.write([]), "a write of rows")).toMatchObject({ code: "NO_CAPABILITY", message: expect.stringContaining("The adapter keeps no tables.") });
    await adapter.close();
    await store.close();
    expect(isClosed).toBe(true);
  });
});

describe("the kinds of the values", () => {
  const kinds = Object.keys(REDIS_KINDS) as RedisKind[];

  it.each(kinds)("keep each good value of the kind %s, refuse a value with a different form, and have a version of the content", async (kind) => {
    const containers = SHAPES_CATALOG.containers!.map((one): ContainerRecord => (one.name === "cache" ? { ...one, valueType: REDIS_KINDS[kind].valueType } : one));
    const server = fakeRedis(() => time);
    const store = openDatastore({ catalog: { ...SHAPES_CATALOG, containers }, adapter: redisAdapter({ ...server, kinds: { "ctr-cache00000": kind } }) });
    const keys = store.keySpace("cache");
    for (const value of REDIS_VALUES[kind].good) {
      await keys.set("a", value);
      const first = (await keys.get("a"))!;
      expect(first.value).toEqual(value);
      expect((await keys.entries())[0]).toMatchObject({ key: "a", value, version: first.version });
      await keys.set("a", value, { expectedVersion: first.version, seconds: 1 });
      expect((await keys.get("a"))!.version).toBe(first.version);
      time += 1_000;
      expect(await keys.get("a")).toBeUndefined();
    }
    for (const value of REDIS_VALUES[kind].bad) expect(await rejects(() => keys.set("a", value), JSON.stringify(value))).toMatchObject({ code: "BAD_ROWS" });
    expect(await keys.get("a")).toBeUndefined();
    if (kind === "string") return;
    // The step of a number needs a string, and the text of the refusal has no value.
    expect(String(await rejects(() => keys.add("a", 73), "a step"))).not.toContain("73");
    await server.send(["SET", "ctr-cache00000:text", "1"]);
    expect(await rejects(() => keys.get("text"), "a key of a different kind")).toMatchObject({ message: expect.stringContaining("WRONGTYPE") });
    expect(await keys.keys()).toEqual([]);
  });

  it("write a large value with many commands", async () => {
    const server = fakeRedis(() => time);
    const records = redisRecords(server, "k:", "hash");
    const value = Object.fromEntries(Array.from({ length: 1_200 }, (_none, n) => [`f${n}`, n]));
    await records.write("a", JSON.stringify(value), {});
    expect(JSON.parse((await records.read("a"))!.text)).toEqual(value);
    expect(server.log[0]!.filter((word) => word === "HSET")).toHaveLength(3);
  });

  it("have a feed that tells a write of a hash as a write, and the end of a time as a delete", async () => {
    const server = fakeRedis(() => time);
    const store = openDatastore({ catalog: SHAPES_CATALOG, adapter: redisAdapter({ ...server, kinds: { "ctr-cache00000": "hash" } }) });
    const keys = store.keySpace("cache");
    const seen: EntryChange[] = [];
    await keys.observe((change) => seen.push(change));
    await keys.set("a", { n: 1 });
    await settle();
    await keys.set("a", { n: 2 }, { seconds: 1 });
    await settle();
    time += 1_000;
    expect(await keys.get("a")).toBeUndefined();
    await settle();
    expect(seen).toEqual([{ type: "set", name: "a" }, { type: "set", name: "a" }, { type: "delete", name: "a" }]);
  });

  it("have a feed that goes on after a fault of the server", async () => {
    const server = fakeRedis(() => time);
    let isBroken = true;
    const send: RedisAdapterOptions["send"] = async (words) => {
      if (words[0] === "EXISTS" && isBroken) throw new Error("The connection is closed");
      return server.send(words);
    };
    const { store } = open({ send }, server);
    const keys = store.keySpace("cache");
    const seen: EntryChange[] = [];
    await keys.observe((change) => seen.push(change));
    await keys.set("a", 1);
    await keys.delete("a");
    await settle();
    isBroken = false;
    await keys.set("b", 1);
    await keys.delete("b");
    await settle();
    expect(seen).toEqual([{ type: "set", name: "a" }, { type: "set", name: "b" }, { type: "delete", name: "b" }]);
  });

  it("refuse a text of a different form at the records too", async () => {
    for (const [kind, text] of [["hash", "[1]"], ["list", "1"], ["set", '"a"'], ["zset", "{}"], ["stream", "1"]] as const) {
      expect(await rejects(() => redisRecords(fakeRedis(() => time), "k:", kind).write("a", text, {}), kind)).toMatchObject({ code: "BAD_ROWS" });
    }
  });
});
