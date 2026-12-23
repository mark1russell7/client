/**
 * The contract tests of the Redis adapter on a real server. Set `REDIS_TEST_URL` to the address of a Redis or a Valkey,
 * for example `redis://localhost:6379`. Without it, the tests do not start. The scripts of the adapter have their proof
 * here, because the server in memory does not read them.
 *
 * Each adapter gets its own start of the keys. The tests turn on the keyspace events of the server.
 */

import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { tableOf } from "../../test/capability-table.js";
import { followsModel } from "../../test/key-records.js";
import { REDIS_VALUES } from "../../test/redis-values.js";
import { respConnection, type RespConnection } from "../../test/resp.js";
import { textOfValue } from "../key/family.js";
import { describeAdapterContract } from "../testing/index.js";
import { REDIS_KINDS, redisAdapter, redisRecords, type RedisKind } from "./index.js";

const url = process.env["REDIS_TEST_URL"];
const live = url !== undefined && url !== "";
const isLive = { describe: describe.runIf(live), it };

/** The start of each key of this run. */
const run = `ds-${randomBytes(6).toString("hex")}`;
let count = 0;
const nextStart = (): string => `${run}:${(count += 1)}:`;

let server: RespConnection;

beforeAll(async () => {
  if (!live) return;
  server = await respConnection(url!);
  await server.send(["CONFIG", "SET", "notify-keyspace-events", "KEA"]);
});

afterAll(async () => {
  if (!live) return;
  let cursor = "0";
  do {
    const [next, keys] = (await server.send(["SCAN", cursor, "MATCH", `${run}:*`, "COUNT", "1000"])) as [string, string[]];
    cursor = next;
    if (keys.length > 0) await server.send(["UNLINK", ...keys]);
  } while (cursor !== "0");
  await server.close();
});

describeAdapterContract(
  "redisAdapter on a real server",
  {
    create: () => {
      const start = nextStart();
      return redisAdapter({ send: server.send, subscribe: server.subscribe, prefixOf: ({ id }) => `${start}${id}:` });
    },
    table: tableOf("Redis"),
  },
  isLive,
);

describe.runIf(live)("the Redis adapter on a real server", () => {
  it("gives the answers of the model", { timeout: 60_000 }, async () => {
    await followsModel(() => ({ records: redisRecords(server, nextStart(), "string") }), { runs: 40, expiry: false });
  });

  it.each(Object.keys(REDIS_KINDS) as RedisKind[])("keeps each good value of the kind %s, with a version of the content", async (kind) => {
    const records = redisRecords(server, nextStart(), kind);
    for (const [n, value] of REDIS_VALUES[kind].good.entries()) {
      const { commandsOf } = REDIS_KINDS[kind];
      const text = kind === "string" ? textOfValue(value) : JSON.stringify(value);
      expect(commandsOf(text)).toBeDefined();
      expect(await records.write(`a${n}`, text, { expected: null })).toBe(true);
      const found = (await records.read(`a${n}`))!;
      if (kind === "string") expect(found.text).toBe(text);
      else expect(JSON.parse(found.text)).toEqual(value);
      expect(await records.write(`a${n}`, text, { expected: null })).toBe("conflict");
      expect(await records.write(`a${n}`, text, { expected: found.version })).toBe(true);
      expect((await records.read(`a${n}`))!.version).toBe(found.version);
      expect(await records.write(`a${n}`, undefined, { expected: found.version })).toBe(true);
      expect(await records.read(`a${n}`)).toBeUndefined();
    }
  });

  it("writes a hash with more fields than one command takes", async () => {
    const records = redisRecords(server, nextStart(), "hash");
    const value = Object.fromEntries(Array.from({ length: 5_000 }, (_none, n) => [`f${n}`, n]));
    await records.write("a", JSON.stringify(value), {});
    expect(JSON.parse((await records.read("a"))!.text)).toEqual(value);
  });

  it("answers a second client during the list of a large key space", { timeout: 120_000 }, async () => {
    const start = nextStart();
    const size = 200_000;
    // The server makes the keys in steps, so one step does not stop it for a long time.
    const make = "for n = ARGV[1], ARGV[2] do redis.call('SET', KEYS[1] .. string.format('%07d', n), n) end";
    for (let from = 0; from < size; from += 10_000) await server.send(["EVAL", make, "1", start, String(from), String(from + 9_999)]);
    const other = await respConnection(url!);
    try {
      let isDone = false;
      let pings = 0;
      const list = redisRecords(server, start, "string").names!({ limit: 5, after: "0000009" }).finally(() => (isDone = true));
      while (!isDone) {
        expect(await other.send(["PING"])).toBe("PONG");
        pings += 1;
      }
      expect(await list).toEqual(["0000010", "0000011", "0000012", "0000013", "0000014"]);
      // One command for all keys gives a second client one or two answers. A list in small steps gives many.
      expect(pings).toBeGreaterThan(50);
    } finally {
      await other.close();
    }
  });
});
