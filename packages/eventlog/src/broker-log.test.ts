// The log on a broker. Each broker gives the same answers as the log on SQLite, for a random list of calls. Then the
// rules that two processes can race for, the faults of the network between the log and the broker, and the telemetry.
import { createServer, type AddressInfo } from "node:net";
import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase } from "@mark1russell7/sqlite";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import {
  BROKER_DURATION,
  MAX_DEAD_LETTERS,
  OPERATION_FAILURE_EVENT,
  buildEvent,
  createMemoryBroker,
  decodeCatalogEntry,
  openBrokerLog,
  openLog,
  type Broker,
  type BrokerTopic,
  type EventBackend,
  type EventEnvelope,
  type EventTypeEntry,
} from "./index.js";
import { connectKafka, connectNats, connectRedis } from "./brokers.js";
import { BROKER_TARGETS, type BrokerTarget } from "../test/broker-targets.js";
import { DAY_MS, SITE, START, doc } from "../test/logs.js";
import { startFakeNats, startFakeRedis } from "../test/fake-brokers.js";
import { startFakeKafka } from "../test/fake-kafka.js";
import { ENTRY, entryInput, valueOf } from "../test/samples.js";

const SHORT: EventTypeEntry = { ...ENTRY, retention: { maxAgeDays: 1 } };
const NOTE: EventTypeEntry = valueOf(decodeCatalogEntry({ ...entryInput(), type: "note.added" }));
const CATALOG: readonly EventTypeEntry[] = [SHORT, NOTE];

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** The options of a log of the tests. The sample types ask for the durability `sync`, which only one broker holds. */
const options = (clock: { now: number }) => ({ catalog: CATALOG, now: () => clock.now, allowWeaker: true });

/** This function gives an event of the second type. */
const note = (n: number, workspace = "example"): EventEnvelope =>
  valueOf(buildEvent(NOTE, { source: "/example/site", schemaversion: 2, time: new Date(START).toISOString(), workspace, subject: `note/${String(n)}`, data: { id: String(n), version: 1 } }));

type Call =
  | { readonly do: "append"; readonly events: readonly { readonly n: number; readonly title: number; readonly late: boolean; readonly note: boolean }[] }
  | { readonly do: "read"; readonly limit: number; readonly types: readonly string[]; readonly prefix: string | undefined }
  | { readonly do: "ack" | "redact" | "retry" | "drop" | "get"; readonly n: number }
  | { readonly do: "letter"; readonly n: number; readonly tries: number }
  | { readonly do: "sweep" }
  | { readonly do: "tick"; readonly hours: number };

const small = fc.nat({ max: 6 });
const call: fc.Arbitrary<Call> = fc.oneof(
  { weight: 5, arbitrary: fc.record({ do: fc.constant("append" as const), events: fc.array(fc.record({ n: small, title: fc.nat({ max: 1 }), late: fc.boolean(), note: fc.boolean() }), { minLength: 1, maxLength: 5 }) }) },
  { weight: 4, arbitrary: fc.record({ do: fc.constant("read" as const), limit: fc.integer({ min: 1, max: 4 }), types: fc.constantFrom(["*"], ["document.*"], ["note.added"]), prefix: fc.constantFrom(undefined, "document/1") }) },
  { weight: 4, arbitrary: fc.record({ do: fc.constantFrom("ack" as const, "redact" as const, "retry" as const, "drop" as const, "get" as const), n: small }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant("letter" as const), n: small, tries: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.constant<Call>({ do: "sweep" }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant("tick" as const), hours: fc.integer({ min: 1, max: 30 }) }) },
);

/** This function does the calls on a log, and gives each answer with no position, because a redaction moves the positions of a broker. */
async function transcript(log: EventBackend, clock: { now: number }, calls: readonly Call[]): Promise<readonly unknown[]> {
  const answers: unknown[] = [];
  const cursors: (string | undefined)[] = [undefined];
  // The stub of a redaction is a record after the last event, so a full page can end before the head.
  let redacted = false;
  let fresh = 100;
  for (const one of calls) {
    clock.now += 1_000;
    if (one.do === "append") {
      const events = one.events.map(({ n, title, late, note: other }) => (other ? note(n) : doc(n, { title: `Title ${String(title)}`, ...(late ? { time: clock.now } : {}) })));
      answers.push((await log.append(events, SITE)).map((result) => (result.kind === "refused" ? [result.id, result.code] : [result.id, result.kind])));
    } else if (one.do === "read") {
      const page = await log.read({ topic: { types: one.types, subjectPrefix: one.prefix }, readable: "all", cursor: cursors.at(-1), limit: one.limit });
      if (page.tag === "err") throw new Error(page.error);
      cursors.push(page.value.next);
      answers.push([page.value.events.map((event) => [event.id, event.recordedtime]), redacted || page.value.next === page.value.head, redacted ? "" : page.value.pruned]);
    } else if (one.do === "ack") {
      // A cursor from before moves no consumer back.
      const consumer = `consumer-${String(one.n % 2)}`;
      await log.ack(consumer, cursors[one.n % cursors.length] ?? (await log.head()));
      const rest = await log.read({ topic: { types: ["*"] }, readable: "all", cursor: (await log.position(consumer))!.cursor });
      answers.push([(await log.positions()).map((position) => [position.consumer, position.at]), rest.tag === "ok" && rest.value.events.map((event) => event.id)]);
    } else if (one.do === "redact") {
      redacted = true;
      answers.push(((await log.redact(doc(one.n).id, "a request")) as { readonly id: string } | undefined)?.id);
    } else if (one.do === "get") answers.push((await log.get(doc(one.n).id))?.data);
    else if (one.do === "letter") answers.push(await log.deadLetters.add("consumer", `consumer-${String(one.n % 2)}`, { id: doc(one.n).id, error: `error ${String(one.tries)}`, tries: one.tries, ...(one.n > 3 ? { sequence: "0000000000000001" } : {}) }));
    else if (one.do === "retry") answers.push(await log.deadLetters.requestRetry(`consumer-${String(one.n % 2)}`, doc(one.n).id));
    else if (one.do === "drop") answers.push(await log.deadLetters.remove("consumer", `consumer-${String(one.n % 2)}`, doc(one.n).id));
    else if (one.do === "tick") clock.now += one.hours * 3_600_000;
    else if (!redacted) {
      // The last event of a log always stays. The sweep of a stub has its own test.
      await log.append([doc((fresh += 1), { time: clock.now })], SITE);
      answers.push((await log.sweep()).records.map((record) => [record.types, record.through, record.count, record.complete]));
    }
    // Two dead letters of one time have no order of their own.
    const letters = [...(await log.deadLetters.list())].sort((a, b) => (JSON.stringify([a.firstAt, a.actor, a.id]) < JSON.stringify([b.firstAt, b.actor, b.id]) ? -1 : 1));
    answers.push(letters.map((letter) => ({ ...letter, sequence: letter.sequence === undefined ? undefined : "kept" })));
  }
  return answers;
}

/** This function opens a log on a target, and stops the two at the end of the test. */
async function openTarget(target: BrokerTarget, clock: { now: number }): Promise<{ readonly log: EventBackend; readonly port: number; readonly name: string }> {
  const server = await target.start();
  const broker = await target.connect({ host: "127.0.0.1", port: server.port, log: server.log });
  stops.push(server.close, () => broker.close());
  return { log: await openBrokerLog({ ...options(clock), broker }), port: server.port, name: server.log };
}

const MEMORY: BrokerTarget = { name: "memory", support: createMemoryBroker(), start: () => Promise.resolve({ port: 0, log: "probe", close: () => Promise.resolve() }), connect: () => Promise.resolve(createMemoryBroker()) };

describe.each([MEMORY, ...BROKER_TARGETS].map((target) => [target.name, target] as const))("the log on the broker %s", (_, target) => {
  it("gives the answers of the log on SQLite for each list of calls", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(call, { minLength: 5, maxLength: 25 }), async (calls) => {
        const db = openDatabase(":memory:");
        const clocks = [{ now: START }, { now: START }] as const;
        const expected = await transcript(openLog({ db, catalog: CATALOG, now: () => clocks[0].now }), clocks[0], calls);
        db.close();
        const { log } = await openTarget(target, clocks[1]);
        expect(await transcript(log, clocks[1], calls)).toEqual(expected);
        for (const stop of stops.splice(0).reverse()) await stop();
      }),
      { numRuns: target.name === "memory" ? 200 : 30, seed: 316 },
    );
  }, 120_000);

  it("removes old events in steps, and then refuses them", async () => {
    const clock = { now: START };
    const { log } = await openTarget(target, clock);
    await log.append([1, 2, 3, 4].map((n) => doc(n)), SITE);
    clock.now += 2 * DAY_MS;
    await log.append([doc(5, { time: clock.now })], SITE);
    const first = await log.sweep({ limit: 3 });
    expect(first).toMatchObject({ more: true, records: [{ n: 1, count: 3, complete: false }] });
    expect(await log.sweep({ limit: 3 })).toMatchObject({ more: false, records: [{ n: 2, count: 1, complete: true }] });
    expect(await log.sweep()).toEqual({ records: [], more: false });
    expect((await log.append([doc(1)], SITE))[0]).toMatchObject({ kind: "refused", code: "PRUNED_RANGE" });
  });

  it("removes the stub of a redaction when the age passes from the redaction", async () => {
    const clock = { now: START };
    const { log } = await openTarget(target, clock);
    await log.append([doc(1)], SITE);
    clock.now += DAY_MS + 1;
    await log.append([doc(2, { time: clock.now })], SITE);
    await log.redact(doc(1).id, "a request");
    await log.append([doc(3, { time: clock.now })], SITE);
    expect(await log.sweep()).toEqual({ records: [], more: false });
    expect((await log.append([doc(1)], SITE))[0]!.kind).toBe("redacted");
    clock.now += 2 * DAY_MS;
    await log.append([doc(4, { time: clock.now })], SITE);
    expect(await log.sweep()).toMatchObject({ records: [{ count: 3, complete: true }] });
    expect((await log.append([doc(1)], SITE))[0]).toMatchObject({ kind: "refused", code: "PRUNED_RANGE" });
  });

  it("gives each event one time to a consumer, with a cut in each connection", async () => {
    if (target.name === "memory") return;
    const clock = { now: START };
    const { log, port, name } = await openTarget(target, clock);
    let failures = 0;
    for (const seed of [1, 2, 3]) {
      const plan = faultPlan({ connections: 60, perConnection: 1, kinds: { delay: 1, cut: 3, reset: 3, split: 3 }, within: { frame: 40 } }, seed);
      const proxy = await startFaultProxy({ target: { port }, plan, protocol: "tcp" });
      stops.push(() => proxy.close());
      /** This function starts a call again until it ends. Each new try can use a new connection. */
      const until = async <T>(step: () => Promise<T>): Promise<T> => {
        for (let tries = 0; ; tries += 1) {
          try {
            return await step();
          } catch (error) {
            failures += 1;
            if (tries > 200) throw error;
          }
        }
      };
      const connect = (): Promise<EventBackend> =>
        until(async () => {
          const broker = await target.connect({ host: "127.0.0.1", port: proxy.port, log: name, timeoutMs: 1_000 });
          stops.push(() => broker.close());
          return openBrokerLog({ ...options(clock), broker });
        });
      const producer = await connect();
      const events = Array.from({ length: 40 }, (_unused, index) => doc(seed * 1_000 + index));
      for (let at = 0; at < events.length; at += 4) await until(async () => producer.append(events.slice(at, at + 4), SITE));
      const done = new Set<string>();
      const consumer = await connect();
      for (let more = true; more; ) {
        more = await until(async () => {
          const page = await consumer.read({ topic: { types: ["*"] }, readable: "all", cursor: (await consumer.position("indexer"))?.cursor, limit: 7 });
          if (page.tag === "err") throw new Error(page.error);
          for (const event of page.value.events) done.add(event.id);
          await consumer.ack("indexer", page.value.next);
          return page.value.next !== page.value.head;
        });
      }
      const page = await log.read({ topic: { types: ["*"], subjectPrefix: `document/${String(seed)}` }, readable: "all", limit: 1000 });
      expect(page.tag === "ok" && page.value.events.map((event) => event.id)).toEqual(events.map((event) => event.id));
      expect([...done]).toEqual(events.map((event) => event.id));
    }
    expect(failures).toBeGreaterThan(0);
  }, 120_000);

  it("gives the ring of one process to another process, also after a cut", async () => {
    if (target.name === "memory") return;
    const clock = { now: START };
    const { log, port, name } = await openTarget(target, clock);
    let rings = 0;
    const broker = await target.connect({ host: "127.0.0.1", port, log: name });
    stops.push(() => broker.close());
    const other = await openBrokerLog({ ...options(clock), broker, onAppend: () => (rings += 1) });
    expect(other.id).toBe(log.id);
    await log.append([doc(1)], SITE);
    for (let tries = 0; rings === 0 && tries < 200; tries += 1) await new Promise((resolve) => setTimeout(resolve, 5));
    expect(rings).toBe(1);
  });
});

describe("the rules of an ack and of an append", () => {
  /** This function does the work of a consumer that stops before its work of the second page, and gives the ids that it did. */
  const workOf = async (log: EventBackend, order: "work first" | "ack first"): Promise<readonly string[]> => {
    const done: string[] = [];
    let stop = true;
    for (let more = true; more; ) {
      const page = await log.read({ topic: { types: ["*"] }, readable: "all", cursor: (await log.position("indexer"))?.cursor, limit: 2 });
      if (page.tag === "err") throw new Error(page.error);
      if (order === "ack first") await log.ack("indexer", page.value.next);
      // The process stops here one time, and a new one continues from the position in the log.
      if (done.length > 0 && stop) stop = false;
      else {
        done.push(...page.value.events.map((event) => event.id));
        if (order === "work first") await log.ack("indexer", page.value.next);
        more = page.value.next !== page.value.head;
      }
    }
    return done;
  };

  it("loses no event when the ack comes after the work, and the check finds the changed rule", async () => {
    const events = [1, 2, 3, 4, 5].map((n) => doc(n));
    const open = async (): Promise<EventBackend> => {
      const log = await openBrokerLog({ ...options({ now: START }), broker: createMemoryBroker() });
      await log.append(events, SITE);
      return log;
    };
    expect(await workOf(await open(), "work first")).toEqual(events.map((event) => event.id));
    expect(await workOf(await open(), "ack first")).not.toEqual(events.map((event) => event.id));
  });

  it("refuses a bad consumer and an unknown cursor", async () => {
    const log = await openBrokerLog({ ...options({ now: START }), broker: createMemoryBroker() });
    await expect(log.ack("Not valid", await log.head())).rejects.toThrow(RangeError);
    expect(await log.ack("indexer", "x")).toMatchObject({ tag: "err" });
    expect(await log.read({ topic: { types: ["*"] }, readable: "all", cursor: "x" })).toMatchObject({ tag: "err" });
    expect(await log.position("indexer")).toBeUndefined();
  });

  it("reads only the workspaces of the caller and of the topic, page by page", async () => {
    const log = await openBrokerLog({ ...options({ now: START }), broker: createMemoryBroker() });
    for (let start = 0; start < 300; start += 100) await log.append(Array.from({ length: 100 }, (_unused, index) => note(start + index, index % 2 === 0 ? "example" : "other")), SITE);
    const ids = async (readable: readonly string[] | "all", workspaces?: readonly string[]): Promise<number> => {
      const page = await log.read({ topic: { types: ["*"], workspaces }, readable, limit: 200 });
      return page.tag === "ok" ? page.value.events.length : -1;
    };
    expect([await ids(["example"]), await ids("all", ["other"]), await ids(["example"], ["other"]), await ids("all")]).toEqual([150, 150, 0, 200]);
  });

  it("holds the budget of the day of a producer, and still knows a duplicate", async () => {
    const clock = { now: START };
    const broker = createMemoryBroker();
    let budget = Number.MAX_SAFE_INTEGER;
    const log = await openBrokerLog({ ...options(clock), broker, dailyBytes: () => budget });
    await log.append([doc(1)], SITE);
    const state = await broker.topic("state", { latest: true });
    const used = async (): Promise<number> => (JSON.parse((await state.last("usage:site"))!.body) as { bytes: number }).bytes;
    const one = await used();
    // Two appends of one moment share a write of the budget.
    await Promise.all([log.append([doc(2)], SITE), log.append([doc(3)], SITE), log.append([doc(4)], SITE)]);
    expect(await used()).toBe(4 * one);
    budget = 5 * one;
    expect((await log.append([doc(1), doc(5), doc(6)], SITE)).map((result) => (result.kind === "refused" ? result.code : result.kind))).toEqual(["duplicate", "added", "BUDGET"]);
    clock.now += DAY_MS;
    expect((await log.append([doc(6)], SITE))[0]!.kind).toBe("added");
    expect(await used()).toBe(one);
  });

  it("refuses a bad event, removes nothing for a type that keeps its events, and ends a read after a removed end", async () => {
    const broker = createMemoryBroker();
    const log = await openBrokerLog({ ...options({ now: START }), catalog: [NOTE], broker });
    expect((await log.append([{}, note(1), note(2)], SITE)).map((result) => result.kind)).toEqual(["refused", "added", "added"]);
    expect(await log.sweep()).toEqual({ records: [], more: false });
    const events = await broker.topic("events", { latest: false });
    await events.remove(await events.read(1, 1));
    const page = await log.read({ topic: { types: ["*"] }, readable: "all" });
    if (page.tag === "err") throw new Error(page.error);
    expect(page.value.events).toHaveLength(1);
    expect(page.value.next).toBe(page.value.head);
  });

  it("gives a ring of the memory broker to each log on it", async () => {
    const broker = createMemoryBroker();
    let rings = 0;
    await openBrokerLog({ ...options({ now: START }), broker, onAppend: () => (rings += 1) });
    const other = await openBrokerLog({ ...options({ now: START }), broker });
    await other.append([doc(1)], SITE);
    expect(rings).toBe(1);
    await broker.close();
  });

  it("refuses a type that the broker does not hold", async () => {
    await expect(openBrokerLog({ catalog: [ENTRY], now: () => START, broker: createMemoryBroker() })).rejects.toThrow(/has the durability sync, and the backend memory does not hold it/u);
  });

  it("keeps the newest dead letters of an actor", async () => {
    const clock = { now: START };
    const log = await openBrokerLog({ ...options(clock), broker: createMemoryBroker() });
    for (let n = 0; n <= MAX_DEAD_LETTERS; n += 1) {
      clock.now += 1;
      await log.deadLetters.add("consumer", "indexer", { id: `event-${String(n)}`, error: "x" });
    }
    const kept = await log.deadLetters.list({ kind: "consumer", actor: "indexer" });
    expect([kept.length, kept[0]!.id]).toEqual([MAX_DEAD_LETTERS, "event-1"]);
    expect(await log.deadLetters.list({ kind: "producer", limit: 1 })).toEqual([]);
  }, 30_000);
});

/** This function gives a memory broker whose topic of the events changes. */
function changedBroker(change: (topic: BrokerTopic) => Partial<BrokerTopic>, more: Partial<Broker> = {}): Broker {
  const broker = createMemoryBroker();
  return { ...broker, ...more, topic: async (name, input) => {
    const topic = await broker.topic(name, input);
    return name === "events" ? { ...topic, ...change(topic) } : topic;
  } };
}

describe("the races of two processes", () => {
  it("sends an event again when its record went between the publish and the answer", async () => {
    let tries = 0;
    const broker = changedBroker((topic) => ({ publish: (...input) => ((tries += 1) === 1 ? Promise.resolve({ kind: "held" }) : topic.publish(...input)) }));
    const log = await openBrokerLog({ ...options({ now: START }), broker });
    expect((await log.append([doc(1)], SITE))[0]!.kind).toBe("added");
    expect(tries).toBe(2);
  });

  it("removes the body when two processes redact one event, and when a cut stopped the first redaction", async () => {
    let cut = true;
    const removed: number[] = [];
    let second: EventBackend | undefined;
    const broker = changedBroker((topic) => ({
      // The second process writes its stub between the read and the write of the first one.
      last: async (key) => {
        const record = await topic.last(key);
        const other = second;
        second = undefined;
        if (other !== undefined) await Promise.resolve(other.redact(key, "the second process")).catch(() => undefined);
        return record;
      },
      remove: (records) => {
        if (cut) {
          cut = false;
          return Promise.reject(new Error("a cut"));
        }
        removed.push(...records.map((record) => record.position));
        return topic.remove(records);
      },
    }));
    const log = await openBrokerLog({ ...options({ now: START }), broker });
    await log.append([doc(1)], SITE);
    second = await openBrokerLog({ ...options({ now: START }), broker });
    expect(await log.redact(doc(1).id, "the first process")).toMatchObject({ seq: 1, reason: "the first process" });
    expect(removed).toEqual([1]);
    expect((await (await broker.topic("events", { latest: false })).read(0, 10)).map((record) => record.position)).toEqual([2]);
    expect((await log.append([doc(1)], SITE))[0]).toMatchObject({ kind: "redacted", sequence: "0000000000000001" });
  });

  it("does not give an event that comes after the head of a read", async () => {
    let late: (() => Promise<unknown>) | undefined;
    const broker = changedBroker((topic) => ({
      head: async () => {
        const head = await topic.head();
        const append = late;
        late = undefined;
        await append?.();
        return head;
      },
    }));
    const log = await openBrokerLog({ ...options({ now: START }), broker });
    await log.append([doc(1)], SITE);
    late = async () => log.append([doc(2)], SITE);
    const page = await log.read({ topic: { types: ["*"] }, readable: "all" });
    if (page.tag === "err") throw new Error(page.error);
    expect(page.value.events.map((event) => event.id)).toEqual([doc(1).id]);
    expect(page.value.next).toBe(page.value.head);
    const rest = await log.read({ topic: { types: ["*"] }, readable: "all", cursor: page.value.next });
    expect(rest.tag === "ok" && rest.value.events.map((event) => event.id)).toEqual([doc(2).id]);
  });

  it("clears a dead letter that another process removed at the same time, with no error", async () => {
    const broker = createMemoryBroker();
    const log = await openBrokerLog({
      ...options({ now: START }),
      broker: {
        ...broker,
        topic: async (name, input) => {
          const topic = await broker.topic(name, input);
          return name === "letters" ? { ...topic, read: async (...query) => {
            const page = await topic.read(...query);
            await topic.remove(page);
            return page;
          } } : topic;
        },
      },
    });
    await log.append([doc(1)], SITE);
    await (await broker.topic("letters", { latest: true })).publish(JSON.stringify(["consumer", "indexer", doc(1).id]), JSON.stringify({ kind: "consumer", actor: "indexer", id: doc(1).id }), 0);
    expect(await log.redact(doc(1).id, "a request")).toMatchObject({ seq: 1 });
  });
});

describe("the telemetry of a broker", () => {
  it("gives a span and a point to each call, a record to a failure, and no id", async () => {
    const capture = captureTelemetry();
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    const unregister = capture.register();
    stops.push(async () => {
      unregister();
      context.disable();
      await capture.shutdown();
    });
    let fails = false;
    const broker = changedBroker((topic) => ({ head: () => (fails ? Promise.reject(new TypeError("a secret text")) : topic.head()) }), { ring: () => Promise.reject(new Error("no ring")) });
    const log = await openBrokerLog({ ...options({ now: START }), broker });
    expect((await log.append([doc(1)], SITE))[0]!.kind).toBe("added");
    fails = true;
    await expect(log.head()).rejects.toThrow("a secret text");
    const spans = await capture.spans();
    const append = spans.find((span) => span.name === "eventlog.append")!;
    const publish = spans.find((span) => span.name === "publish events")!;
    expect(publish).toMatchObject({ kind: SpanKind.PRODUCER, attributes: { "messaging.system": "memory", "messaging.operation.name": "publish", "messaging.destination.name": "events" } });
    expect(publish.parentSpanContext?.spanId).toBe(append.spanContext().spanId);
    expect(spans.find((span) => span.name === "head events")).toMatchObject({ kind: SpanKind.CLIENT, attributes: { "error.type": "TypeError" } });
    const points = (await capture.metricPoints()).filter((point) => point.name === BROKER_DURATION);
    expect(points.some((point) => point.attributes["error.type"] === "TypeError")).toBe(true);
    const failures = (await capture.logRecords()).filter((record) => record.eventName === OPERATION_FAILURE_EVENT);
    expect(failures.map((record) => [record.severityText, record.attributes["messaging.operation.name"]])).toEqual([["WARN", "ring"], ["WARN", "head"]]);
    const text = JSON.stringify([spans.map((span) => [span.name, span.attributes]), points, failures.map((record) => [record.body, record.attributes])]);
    for (const secret of [doc(1).id, "a secret text", "example"]) expect(text).not.toContain(secret);
  });
});

describe("the connection of a broker", () => {
  const cases = [
    ["nats", connectNats, startFakeNats],
    ["redis", connectRedis, startFakeRedis],
    ["kafka", connectKafka, startFakeKafka],
  ] as const;

  it.each(cases)("%s gives an error with a code for a login, a name and an address that are not good", async (_, connect, start) => {
    const server = await start({ password: "right" });
    stops.push(server.close);
    const address = { host: "127.0.0.1", port: server.port, log: "probe", user: "site" };
    const good = await connect({ ...address, password: "right" });
    await good.close();
    await expect(good.ring()).rejects.toMatchObject({ code: "DISCONNECTED" });
    const refused = await connect({ ...address, password: "wrong-secret" }).catch((error: unknown) => error);
    expect(refused).toMatchObject({ name: "BrokerError", code: "REFUSED" });
    expect(String(refused)).not.toContain("wrong-secret");
    await expect(connect({ ...address, log: "a.b" })).rejects.toMatchObject({ code: "REFUSED" });
    await server.close();
    await expect(connect({ ...address, password: "right" })).rejects.toMatchObject({ code: "DISCONNECTED" });
  });

  it.each(cases)("%s ends each call at a cut and at the time limit, and connects again", async (_, connect, start) => {
    let silent = false;
    const server = await start({ answer: (input: string | readonly string[]) => (silent && String(input).includes("events") ? "" : undefined) });
    stops.push(server.close);
    const broker = await connect({ host: "127.0.0.1", port: server.port, log: "probe", timeoutMs: 200 });
    stops.push(() => broker.close());
    const topic = await broker.topic("events", { latest: false });
    await topic.publish("a", "1", 0);
    const cut = topic.head();
    for (const socket of server.sockets) socket.destroy();
    await expect(cut).rejects.toMatchObject({ code: "DISCONNECTED" });
    expect(await topic.last("a")).toEqual({ position: 1, key: "a", body: "1" });
    if (start !== startFakeNats) {
      silent = true;
      await expect(topic.head()).rejects.toMatchObject({ code: "TIMEOUT" });
      silent = false;
      expect(await topic.head()).toBe(1);
    }
  });

  it.each(cases)("%s uses the port of its protocol, and gives an error for a host with no address", async (_, connect) => {
    await expect(connect({ host: "broker.invalid", log: "probe" })).rejects.toMatchObject({ name: "BrokerError" });
  });

  it.each(["INFO []", "INFO {x"])("nats refuses a server that sends %s", async (text) => {
    const server = createServer((socket) => void socket.on("error", () => undefined).write(`${text}\r\n`));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    stops.push(() => server.close());
    await expect(connectNats({ host: "127.0.0.1", port: (server.address() as AddressInfo).port, log: "probe" })).rejects.toMatchObject({ code: "PROTOCOL" });
  });

  it.each(cases)("%s closes a connection with bytes that are not its protocol", async (_, connect, start) => {
    const server = await start();
    stops.push(server.close);
    const broker = await connect({ host: "127.0.0.1", port: server.port, log: "probe" });
    stops.push(() => broker.close());
    const topic = await broker.topic("events", { latest: false });
    const [socket] = server.sockets;
    const head = topic.head();
    socket!.write("?what\r\n");
    await expect(head).rejects.toMatchObject({ code: "PROTOCOL" });
  });
});

describe("the protocol of NATS", () => {
  const open = async (...[input]: Parameters<typeof startFakeNats>): Promise<{ readonly server: Awaited<ReturnType<typeof startFakeNats>>; readonly broker: Promise<Broker> }> => {
    const server = await startFakeNats(input);
    stops.push(server.close);
    const broker = connectNats({ host: "127.0.0.1", port: server.port, log: "probe", user: input?.token, timeoutMs: 300 });
    stops.push(() => broker.then((one) => one.close()).catch(() => undefined));
    return { server, broker };
  };

  it("does the login with a token", async () => {
    expect((await (await open({ token: "right" })).broker).name).toBe("nats");
  });

  it.each([
    [{ tls_required: true }, /asks for TLS/u],
    [{ version: "2.10.9" }, /not NATS 2.11 or later/u],
    [{ version: "x" }, /not NATS 2.11 or later/u],
    [{ version: "3" }, undefined],
    [{ jetstream: false }, /with JetStream/u],
  ])("reads the INFO %j of the server", async (info, problem) => {
    const { broker } = await open({ info });
    if (problem === undefined) expect((await broker).name).toBe("nats");
    else await expect(broker).rejects.toThrow(problem);
  });

  it("answers a ping, and ignores a second INFO and a reply that nobody waits for", async () => {
    const { server, broker } = await open();
    const topic = await (await broker).topic("events", { latest: false });
    const [socket] = server.sockets;
    socket!.write("PING\r\nINFO {}\r\nMSG _INBOX.x.99 1 0\r\n\r\n");
    expect(await topic.head()).toBe(0);
  });

  it("refuses a record that is larger than the server accepts", async () => {
    const topic = await (await (await open()).broker).topic("events", { latest: false });
    await expect(topic.publish("a", "x".repeat(1_048_577), 0)).rejects.toThrow(/1048577 bytes, and the server accepts 1048576/u);
  });

  it("refuses a stream of a different configuration", async () => {
    const broker = await (await open()).broker;
    await broker.topic("events", { latest: false });
    await expect(broker.topic("events", { latest: true })).rejects.toThrow(/code 10058/u);
  });

  it.each([
    ["STREAM.INFO", "NATS/1.0 503", /status 503/u],
    ["STREAM.INFO", "[]", /not a record/u],
    ["STREAM.MSG.GET", "{}", /gave no message/u],
    ["STREAM.MSG.GET", '{"error":{"err_code":1,"description":"no"}}', /code 1: no/u],
    ["DIRECT.GET", "NATS/1.0 408 Bad Request", /status 408/u],
    ["STREAM.MSG.DELETE", '{"error":{"err_code":2,"description":"no"}}', /code 2: no/u],
  ])("gives an error for a bad answer of %s: %s", async (subject, answer, problem) => {
    const topic = await (await (await open({ answer: (asked) => (asked.includes(subject) ? answer : undefined) })).broker).topic("events", { latest: false });
    await topic.publish("a", "1", 0);
    const calls: Readonly<Record<string, () => Promise<unknown>>> = { "STREAM.INFO": () => topic.head(), "STREAM.MSG.GET": () => topic.last("a"), "DIRECT.GET": () => topic.read(0, 1), "STREAM.MSG.DELETE": () => topic.remove([{ key: "a", position: 1 }]) };
    await expect(calls[subject]!()).rejects.toThrow(problem);
  });

  it("gives no number for a stream with no state, and refuses an INFO that is not a record", async () => {
    const topic = await (await (await open({ answer: (asked) => (asked.includes("STREAM.INFO") ? "{}" : undefined) })).broker).topic("events", { latest: false });
    expect(await topic.head()).toBeNaN();
  });
});

describe("the protocol of Redis", () => {
  const open = async (...[input]: Parameters<typeof startFakeRedis>): Promise<Broker> => {
    const server = await startFakeRedis(input);
    stops.push(server.close);
    const broker = await connectRedis({ host: "127.0.0.1", port: server.port, log: "probe", timeoutMs: 300 });
    stops.push(() => broker.close());
    return broker;
  };

  it("reads the durability from the settings of the server", async () => {
    expect((await open({ settings: { appendonly: "yes", appendfsync: "always" } })).durability).toEqual(["memory", "file", "sync"]);
    expect((await open({ settings: { appendonly: "yes", appendfsync: "everysec" } })).durability).toEqual(["memory"]);
    expect((await open()).durability).toEqual(["memory"]);
    await expect(open({ answer: (words) => (words[0] === "CONFIG" ? ":1\r\n" : undefined) })).rejects.toMatchObject({ code: "PROTOCOL" });
  });

  it("reads each type of an answer, and an absent record of a refused publish", async () => {
    const broker = await open({ answer: (words) => (words[0] === "PUBLISH" ? "+OK\r\n" : words[0] === "EVAL" ? "*1\r\n:0\r\n" : undefined) });
    await broker.ring();
    const topic = await broker.topic("events", { latest: false });
    expect(await topic.publish("a", "1", 0)).toEqual({ kind: "held", record: undefined });
  });

  it("gives the first word of an error, because the text can quote the data", async () => {
    const broker = await open({ answer: (words) => (words[0] === "EVAL" ? "-ERR with args beginning with: 'a secret'\r\n" : undefined) });
    const topic = await broker.topic("events", { latest: false });
    await expect(topic.publish("a", "a secret", 0)).rejects.toThrow(/^Redis refused the command: ERR$/u);
  });
});
