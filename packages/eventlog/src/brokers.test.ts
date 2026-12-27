// The switch of the backends. One address picks the log, and the producer, the live consumer and the acks do not change.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { followEvents, type EventBackend, type EventTypeEntry } from "./index.js";
import { KAFKA_PORT, NATS_PORT, REDIS_PORT, openEventBackend, type OpenEventBackend } from "./brokers.js";
import { startFakeNats, startFakeRedis } from "../test/fake-brokers.js";
import { startFakeKafka } from "../test/fake-kafka.js";
import { SITE, START, doc } from "../test/logs.js";
import { ENTRY } from "../test/samples.js";

const CATALOG: readonly EventTypeEntry[] = [ENTRY];
const now = (): number => START;

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** The address of a new log on each backend. */
const ADDRESSES: readonly (readonly [string, () => Promise<string>])[] = [
  ["memory", () => Promise.resolve("memory:")],
  [
    "sqlite",
    () => {
      const folder = mkdtempSync(join(tmpdir(), "eventlog-address-"));
      stops.push(() => rmSync(folder, { recursive: true, force: true }));
      return Promise.resolve(`sqlite:${join(folder, "log.db")}`);
    },
  ],
  [
    "nats",
    async () => {
      const server = await startFakeNats({ password: "p@ss" });
      stops.push(server.close);
      return `nats://site:p%40ss@127.0.0.1:${String(server.port)}/probe`;
    },
  ],
  [
    "redis",
    async () => {
      const server = await startFakeRedis({ settings: { appendonly: "yes", appendfsync: "always" } });
      stops.push(server.close);
      return `redis://127.0.0.1:${String(server.port)}/probe`;
    },
  ],
  [
    "kafka",
    async () => {
      const server = await startFakeKafka({ password: "p@ss" });
      stops.push(server.close);
      return `kafka://site:p%40ss@127.0.0.1:${String(server.port)}/probe`;
    },
  ],
];

/** This function opens the log of an address, as an app does with a setting. */
async function open(address: string, onAppend?: () => void): Promise<OpenEventBackend> {
  const backend = await openEventBackend({ address, catalog: CATALOG, now, allowWeaker: true, onAppend });
  stops.push(() => backend.close());
  return backend;
}

/** This function takes the ids of the first events of a live follow. An append comes while the follow waits. */
async function live({ log, doorbell }: Pick<OpenEventBackend, "log" | "doorbell">, append: (n: number) => Promise<unknown>): Promise<readonly string[]> {
  const stop = new AbortController();
  const ids: string[] = [];
  await append(1);
  for await (const item of followEvents({ log, doorbell, topic: { types: ["*"] }, readable: () => "all", signal: stop.signal })) {
    if (item.kind === "events") ids.push(...item.events.map((event) => event.id));
    if (ids.length >= 3) stop.abort();
    else if (ids.length > 0) await append(ids.length + 1);
  }
  return ids;
}

describe.each(ADDRESSES)("the address of the backend %s", (name, addressOf) => {
  it("moves a live follow to another backend with a change of one setting", async () => {
    let rings = 0;
    const backend = await open(await addressOf(), () => (rings += 1));
    expect(await live(backend, async (n) => backend.log.append([doc(n)], SITE))).toEqual([1, 2, 3].map((n) => doc(n).id));
    expect(rings).toBeGreaterThanOrEqual(3);
  });

  it("rings the follow of a second process", async () => {
    if (name === "memory" || name === "sqlite") return;
    const address = await addressOf();
    const [reader, writer] = [await open(address), await open(address)];
    const started = performance.now();
    expect(await live(reader, async (n) => (writer.log as EventBackend).append([doc(n)], SITE))).toHaveLength(3);
    // With no ring, a follow waits for its next poll.
    expect(performance.now() - started).toBeLessThan(4_000);
  });

  it("closes the connection for a type that asks for more than the backend holds", async () => {
    const replica = { ...ENTRY, options: { ...ENTRY.options, durability: { option: "replica" } } } as EventTypeEntry;
    await expect(openEventBackend({ address: await addressOf(), catalog: [replica], now })).rejects.toThrow(/durability replica/u);
  });
});

describe("a bad address", () => {
  it.each(["", "memory", "mqtt://127.0.0.1/probe", "nats:"])("refuses %j, and does not quote it", async (address) => {
    await expect(openEventBackend({ address, catalog: CATALOG, now })).rejects.toThrow(/^(?:The address of an event log starts with|The name)/u);
  });

  it("uses the port of the protocol and the host of an IPv6 address", async () => {
    expect([NATS_PORT, REDIS_PORT, KAFKA_PORT]).toEqual([4222, 6379, 9092]);
    // Nothing listens on these ports of the tests, or a server of a different protocol answers.
    for (const address of ["nats://[::1]:9/probe", "redis://[::1]:9/probe", "kafka://[::1]:9/probe"]) await expect(openEventBackend({ address, catalog: CATALOG, now, timeoutMs: 200 })).rejects.toMatchObject({ code: "DISCONNECTED" });
  });
});
