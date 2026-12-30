// The contract of a delivery, one test for each adapter: the log in memory, the SQLite file and each message broker.
// - A producer sends each event again until the log answers. A consumer does the work of a page, and then acks the page.
// - The faults come from a seed of rigor-generators. A broker gets a plan of rigor-chaos through rigor-proxy, on its TCP
//   connections. An adapter with no connection loses calls and answers at the same rate.
// - The process of the consumer stops one time in each run, between its two steps.
// The rule of the ack is an input of the run. With the ack before the work, the same check finds the loss on each adapter.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { random, seedOf } from "@mark1russell7/rigor-generators";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { afterEach, describe, expect, it } from "vitest";
import { openBrokerLog, type EventBackend, type EventEnvelope } from "../src/index.js";
import { openEventBackend } from "../src/brokers.js";
import { BROKER_TARGETS, type BrokerTarget } from "./broker-targets.js";
import { SITE, START, doc } from "./logs.js";
import { ENTRY } from "./samples.js";

const OPTIONS = { catalog: [ENTRY], now: (): number => START, allowWeaker: true };
const SEEDS: readonly number[] = [1, 2, 3].map((run) => seedOf(`the contract of a delivery ${String(run)}`));
const EVENTS = 40;

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** One log with faults. */
interface Faulty {
  /** This function gives the log as one process sees it, through the faults. */
  connect(): Promise<EventBackend>;
  /** The log with no fault, for the check at the end. */
  readonly direct: EventBackend;
  /** This function gives the count of the faults that occurred. */
  faults(): number;
}

/** This function opens an adapter with no connection. A lost call does nothing, and a lost answer comes after the call did its work. */
async function openInProcess(address: string, seed: number): Promise<Faulty> {
  const { log, close } = await openEventBackend({ ...OPTIONS, address });
  stops.push(close);
  const draw = random(seed);
  let faults = 0;
  const call = async <T>(work: () => T): Promise<Awaited<T>> => {
    const kind = draw.weighted([8, 1, 1]);
    if (kind > 0) faults += 1;
    if (kind === 1) throw new Error("the call did not reach the log");
    const answer = await work();
    if (kind === 2) throw new Error("the answer of the log got lost");
    return answer;
  };
  const connection = {
    append: (...input: Parameters<EventBackend["append"]>) => call(() => log.append(...input)),
    read: (request: Parameters<EventBackend["read"]>[0]) => call(() => log.read(request)),
    ack: (...input: Parameters<EventBackend["ack"]>) => call(() => log.ack(...input)),
    position: (consumer: string) => call(() => log.position(consumer)),
  } as EventBackend;
  return { connect: () => Promise.resolve(connection), direct: log, faults: () => faults };
}

/** This function opens a log on a broker, with a proxy between the broker and each process. */
async function openBroker(target: BrokerTarget, seed: number): Promise<Faulty> {
  const server = await target.start();
  stops.push(server.close);
  const connectTo = async (port: number): Promise<EventBackend> => {
    const broker = await target.connect({ host: "127.0.0.1", port, log: server.log, timeoutMs: 1_000 });
    stops.push(() => broker.close());
    return openBrokerLog({ ...OPTIONS, broker });
  };
  const direct = await connectTo(server.port);
  const plan = faultPlan({ connections: 60, perConnection: 1, kinds: { delay: 1, cut: 3, reset: 3, split: 3 }, within: { frame: 40 } }, seed);
  const proxy = await startFaultProxy({ target: { port: server.port }, plan, protocol: "tcp" });
  stops.push(() => proxy.close());
  return { connect: () => connectTo(proxy.port), direct, faults: () => proxy.records.length };
}

/** The rule of the ack: after the work, as the contract says, or before the work. */
type AckRule = "work first" | "ack first";

/** This function starts a call again until it ends. Each new try can use a new connection. */
async function until<T>(step: () => T): Promise<Awaited<T>> {
  for (let tries = 0; ; tries += 1) {
    try {
      return await step();
    } catch (error) {
      if (tries > 200) throw error;
    }
  }
}

/** This function sends events, does the work of one consumer, and gives each break of the contract. */
async function contractBreaks({ connect, direct }: Faulty, seed: number, rule: AckRule): Promise<readonly string[]> {
  const events = Array.from({ length: EVENTS }, (_, index) => doc(index + 1));
  const producer = await until(connect);
  for (let at = 0; at < events.length; at += 4) await until(() => producer.append(events.slice(at, at + 4), SITE));

  const done: string[] = [];
  const work = (page: readonly EventEnvelope[]): void => void done.push(...page.map((event) => event.id));
  let consumer = await until(connect);
  const stopAt = random(seed).int(1, 4);
  for (let page = 1, more = true; more; page += 1) {
    const read = await until(async () => {
      const position = await consumer.position("indexer");
      return consumer.read({ topic: { types: ["*"] }, readable: "all", cursor: position?.cursor, limit: 7 });
    });
    if (read.tag === "err") throw new Error(read.error);
    const { events: found, next, head } = read.value;
    const steps = [() => work(found), async () => void (await until(() => consumer.ack("indexer", next)))];
    if (rule === "ack first") steps.reverse();
    await steps[0]!();
    if (page === stopAt) {
      // The process stops between its two steps. The next process continues from the position in the log.
      consumer = await until(connect);
      continue;
    }
    await steps[1]!();
    more = next !== head;
  }

  const stored = await direct.read({ topic: { types: ["*"] }, readable: "all", limit: 1000 });
  const ids = events.map((event) => event.id);
  const inLog = stored.tag === "ok" ? stored.value.events.map((event) => event.id) : [];
  const first = [...new Set(done)];
  return [
    ...ids.filter((id) => !inLog.includes(id)).map((id) => `loss: the log does not have ${id}`),
    ...(new Set(inLog).size === inLog.length ? [] : ["duplicate: the log has one event two times"]),
    ...ids.filter((id) => !first.includes(id)).map((id) => `loss: the consumer did not do ${id}`),
    ...(JSON.stringify(first) === JSON.stringify(inLog.filter((id) => first.includes(id))) ? [] : ["order: the consumer did the events in another order"]),
    ...((await direct.position("indexer"))?.cursor === (await direct.head()) ? [] : ["ack: the position of the consumer is not the head"]),
  ];
}

const sqliteAddress = (): string => {
  const folder = mkdtempSync(join(tmpdir(), "eventlog-contract-"));
  stops.push(() => rmSync(folder, { recursive: true, force: true }));
  return `sqlite:${join(folder, "log.db")}`;
};

const ADAPTERS: readonly (readonly [string, (seed: number) => Promise<Faulty>])[] = [
  ["memory", (seed) => openInProcess("memory:", seed)],
  ["sqlite", (seed) => openInProcess(sqliteAddress(), seed)],
  ...BROKER_TARGETS.map((target) => [target.name, (seed: number) => openBroker(target, seed)] as const),
];

/** This function makes the tests of the contract: two for each adapter. A test file starts it, so the workflow with the real brokers starts it too. */
export function deliveryContractTests(): void {
  describe.each(ADAPTERS)("the contract of a delivery on the adapter %s", (_, open) => {
    it("holds with faults: no loss, the order of the log, and a position at the head", async () => {
      let faults = 0;
      for (const seed of SEEDS) {
        const log = await open(seed);
        expect(await contractBreaks(log, seed, "work first"), `the seed ${String(seed)}`).toEqual([]);
        faults += log.faults();
      }
      expect(faults).toBeGreaterThan(0);
    }, 120_000);

    it("breaks when the ack comes before the work", async () => {
      for (const seed of SEEDS) {
        const breaks = await contractBreaks(await open(seed), seed, "ack first");
        expect(breaks.length, `the seed ${String(seed)}`).toBeGreaterThan(0);
        expect(breaks.every((one) => one.startsWith("loss: the consumer did not do"))).toBe(true);
      }
    }, 120_000);
  });
}
