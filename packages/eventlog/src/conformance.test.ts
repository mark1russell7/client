// The promises of each set of switches, on each backend. fast-check draws the switches, the plan and the faults. The
// matrix of each pair of switches is in matrix.test.ts.
import { openDatabase } from "@mark1russell7/sqlite";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { encodeCursor, promiseBreaks, promisesOf, optionsSettings, simulate, type AppendResult, type Broker, type BrokerTopic, type CallFault, type ConformanceAdapter, type EventBackend, type EventEnvelope, type EventOptions, type History, type PlanStep } from "./index.js";
import { brokerAdapter, brokerAdapters, memoryAdapter, memoryBrokerAdapter, replicatedAdapter, sampleOptions, smallOptions, sqliteAdapter, threadAdapter } from "../test/backends.js";
import { BROKER_TARGETS } from "../test/broker-targets.js";

/** The count of the runs of a long search, for example `CONFORMANCE_RUNS=5000`. A normal run has one seed, so its coverage is the same at each start. */
const RUNS: number | undefined = process.env["CONFORMANCE_RUNS"] === undefined ? undefined : Number(process.env["CONFORMANCE_RUNS"]);

const database = (): ReturnType<typeof openDatabase> => openDatabase(":memory:");

const event = fc.record({ type: fc.nat({ max: 1 }), workspace: fc.nat({ max: 1 }), subject: fc.nat({ max: 2 }) });
const planStep: fc.Arbitrary<PlanStep> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ do: fc.constant("append" as const), events: fc.array(event, { minLength: 1, maxLength: 6 }) }) },
  { weight: 5, arbitrary: fc.record({ do: fc.constant("work" as const), worker: fc.nat({ max: 1 }), steps: fc.integer({ min: 1, max: 6 }) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("fail" as const), times: fc.integer({ min: 1, max: 4 }) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constant("stop" as const), at: fc.constantFrom("before" as const, "after" as const) }) },
  { weight: 1, arbitrary: fc.constant<PlanStep>({ do: "restart" }) },
  { weight: 1, arbitrary: fc.constant<PlanStep>({ do: "failover" }) },
  { weight: 2, arbitrary: fc.record({ do: fc.constant("tick" as const), ms: fc.constantFrom(5, 25, 100, 600, 1_500) }) },
);
const plan = fc.array(planStep, { minLength: 4, maxLength: 16 });
const fault: fc.Arbitrary<CallFault | undefined> = fc.oneof({ weight: 12, arbitrary: fc.constant(undefined) }, { weight: 3, arbitrary: fc.constantFrom<CallFault>("before", "after", "twice", { ms: 15 }) });
const faults = fc.array(fault, { maxLength: 40 });

const ADAPTERS: readonly (readonly [string, ConformanceAdapter])[] = [...[memoryAdapter, sqliteAdapter, threadAdapter, replicatedAdapter(), memoryBrokerAdapter].map((adapter) => [adapter.support.name, adapter] as const), ...brokerAdapters];

describe.each(ADAPTERS)("the backend %s", (_, adapter) => {
  it("holds each promise of each set of switches that it supports, with faults, failures, stops and lost hosts", async () => {
    await fc.assert(
      fc.asyncProperty(fc.nat({ max: 1_000_000 }), plan, faults, async (seed, steps, drawn) => {
        const options = sampleOptions(adapter, seed);
        const history = await simulate({ adapter, options, plan: steps, database, faults: (call) => drawn[call] });
        expect(promiseBreaks(history)).toEqual([]);
      }),
      RUNS === undefined ? { numRuns: adapter.support.name === "memory" ? 150 : 40, seed: 1221 } : { numRuns: RUNS },
    );
  }, 600_000);
});

/** A plan with each kind of trouble. */
const TROUBLE: readonly PlanStep[] = [
  { do: "append", events: Array.from({ length: 6 }, (_, n) => ({ type: n % 2, workspace: 0, subject: n % 3 })) },
  { do: "work", worker: 0, steps: 1 },
  { do: "stop", at: "after" },
  { do: "work", worker: 0, steps: 1 },
  { do: "tick", ms: 5 },
  { do: "stop", at: "before" },
  { do: "work", worker: 1, steps: 2 },
  { do: "fail", times: 1 },
  { do: "work", worker: 0, steps: 4 },
];

describe("the suite can fail", () => {
  /** This function runs weak switches, and compares the history with the promises of stronger ones. */
  const breaksOf = async (weak: EventOptions, strong: EventOptions, adapter = sqliteAdapter, steps = TROUBLE): Promise<readonly string[]> =>
    promiseBreaks(await simulate({ adapter, options: weak, plan: steps, database }), promisesOf(optionsSettings(strong)));

  it("finds the duplicate of at least once", async () => {
    const breaks = await breaksOf({}, smallOptions({ delivery: "effectively-once" }));
    expect(breaks.some((one) => one.startsWith("duplicate: "))).toBe(true);
  });

  it("finds the loss of at most once", async () => {
    const breaks = await breaksOf(smallOptions({ delivery: "at-most-once", retry: "none", failure: "skip" }), {});
    expect(breaks.some((one) => one.startsWith("loss: consumer-"))).toBe(true);
  });

  it("finds the wrong order of no order, after a failure", async () => {
    const breaks = await breaksOf(smallOptions({ order: "none", retry: "backoff" }), smallOptions({ order: "total" }), sqliteAdapter, [TROUBLE[0]!, { do: "fail", times: 1 }, { do: "work", worker: 0, steps: 6 }]);
    expect(breaks.some((one) => one.startsWith("order: "))).toBe(true);
  });

  it("finds an early and a late event", async () => {
    const late: readonly PlanStep[] = [TROUBLE[0]!, { do: "tick", ms: 600 }];
    expect((await breaksOf({}, smallOptions({ delay: "after" }))).some((one) => one.startsWith("time: "))).toBe(true);
    expect((await breaksOf({}, smallOptions({ expiry: "after" }), sqliteAdapter, late)).some((one) => one.endsWith("too late"))).toBe(true);
  });

  it("finds an event that a restart of the memory loses", async () => {
    const steps: readonly PlanStep[] = [TROUBLE[0]!, { do: "restart" }];
    const weak = smallOptions({ durability: "memory", delivery: "at-most-once", retry: "none", failure: "skip" });
    expect((await breaksOf(weak, weak, memoryAdapter, steps)).length).toBe(0);
    expect((await breaksOf(weak, {}, memoryAdapter, steps)).some((one) => one.startsWith("loss: the log"))).toBe(true);
  });

  /** This function changes the functions of the memory backend, for a backend with a fault of its own. */
  const broken = (change: (log: EventBackend) => Partial<EventBackend>): ConformanceAdapter => ({
    support: memoryAdapter.support,
    open: async (options) => {
      const target = await memoryAdapter.open(options);
      const log = target.backend();
      return { ...target, backend: () => ({ ...log, ...change(log) }) };
    },
  });
  const WEAK = smallOptions({ durability: "memory", delivery: "at-most-once", retry: "none", failure: "skip" });
  const runBroken = (change: (log: EventBackend) => Partial<EventBackend>, steps: readonly PlanStep[] = [TROUBLE[0]!, { do: "work", worker: 0, steps: 2 }]): Promise<History> =>
    simulate({ adapter: broken(change), options: WEAK, plan: steps, database });

  /** This function changes the events of each page of a backend. */
  const pages = (change: (events: readonly EventEnvelope[]) => readonly EventEnvelope[]) => (log: EventBackend): Partial<EventBackend> => ({
    read: async (request) => {
      const page = await log.read(request);
      return page.tag === "err" ? page : { ...page, value: { ...page.value, events: change(page.value.events) } };
    },
  });

  it("finds one position of two events, and an event that the log did not accept", async () => {
    const same = pages((events) => events.map((one) => ({ ...one, sequence: "0000000000000001" })));
    // Only the last read of the run asks for each type, so the consumers get the good positions.
    const breaks = promiseBreaks(await runBroken((log) => ({ read: (request) => (request.topic.types.includes("*") ? same(log).read!(request) : log.read(request)) })));
    expect(breaks).toContain("position: two events have one position");
    let changed: EventEnvelope | undefined;
    const rename = pages((events) => events.map((one, index) => (index === 1 ? (changed = { ...one, id: "e1-strange" }) : one)));
    const strange = promiseBreaks(await runBroken((log) => ({ ...rename(log), get: (id) => (id === "e1-strange" ? changed : log.get(id)) })));
    expect(strange.some((one) => one.startsWith("unknown: "))).toBe(true);
  });

  it("reads a log of many pages", async () => {
    expect(promiseBreaks(await runBroken((log) => ({ read: (request) => log.read({ ...request, limit: 2 }) })))).toEqual([]);
  });

  it("stops at a backend that refuses, forgets, throws or does not end", async () => {
    const conflicts = async (log: EventBackend, ...input: Parameters<EventBackend["append"]>): Promise<readonly AppendResult[]> => (await log.append(...input)).map((one) => ({ ...one, kind: "conflict" }) as AppendResult);
    await expect(runBroken((log) => ({ append: (...input) => conflicts(log, ...input) }))).rejects.toThrow(/gave conflict for a new event, and an event/u);
    await expect(runBroken(() => ({ get: () => undefined }))).rejects.toThrow(/gave added for a new event, and no event/u);
    const away = (): never => {
      throw new Error("the log is away");
    };
    await expect(runBroken(() => ({ append: away }))).rejects.toThrow("the log is away");
    await expect(runBroken(() => ({ read: away }))).rejects.toThrow("the log is away");
    await expect(runBroken((log) => ({ read: (request) => log.read({ ...request, cursor: "x" }) }))).rejects.toThrow();
    // Only the last read of the run asks for each type.
    await expect(runBroken((log) => ({ read: (request) => log.read({ ...request, cursor: request.topic.types.includes("*") ? "x" : request.cursor }) }))).rejects.toThrow(/an error for a good call/u);
    let position = 6;
    const endless = (log: EventBackend): Partial<EventBackend> => ({ read: () => ({ tag: "ok", value: { events: [], next: encodeCursor({ log: log.id, position: (position += 1) }), head: encodeCursor({ log: log.id, position: position + 9 }) } }) as never });
    await expect(runBroken(endless)).rejects.toThrow(/does not end its work/u);
  });

  it("finds a group that is too large, and too many events that wait", async () => {
    const quiet: readonly PlanStep[] = [TROUBLE[0]!, TROUBLE[0]!, { do: "work", worker: 0, steps: 1 }];
    const history = await simulate({ adapter: sqliteAdapter, options: smallOptions({ batch: "group", backpressure: "spill" }), plan: quiet, database });
    expect(promiseBreaks(history)).toEqual([]);
    const strict = { ...history, settings: optionsSettings(smallOptions({ backpressure: "credit" })) };
    const breaks = promiseBreaks(strict);
    expect(breaks.some((one) => one.startsWith("group: "))).toBe(true);
    expect(breaks.some((one) => one.startsWith("credit: "))).toBe(true);
  });
});

describe.each(BROKER_TARGETS.map((target) => [target.name, target] as const))("the suite can fail on the broker %s", (_, target) => {
  /** This function runs the suite on an adapter that states the support of the broker, and has a fault of its own. */
  const breaksOf = async (fault: { readonly topic?: (events: BrokerTopic) => Partial<BrokerTopic>; readonly logOf?: (log: string, start: number) => string }, steps: readonly PlanStep[]): Promise<readonly string[]> => {
    const adapter = brokerAdapter(target.support, async () => {
      const { port, log, close } = await target.start();
      let starts = 0;
      const connect = async (): Promise<Broker> => {
        const broker = await target.connect({ host: "127.0.0.1", port, log: fault.logOf?.(log, (starts += 1)) ?? log });
        return {
          ...broker,
          topic: async (name, options) => {
            const topic = await broker.topic(name, options);
            return name === "events" ? { ...topic, ...fault.topic?.(topic) } : topic;
          },
        };
      };
      return { connect, close };
    });
    return promiseBreaks(await simulate({ adapter, options: smallOptions({ durability: "file", order: "total" }), plan: steps, database }));
  };
  const APPEND = TROUBLE[0]!;
  const WORK: PlanStep = { do: "work", worker: 0, steps: 6 };

  it("passes with no fault", async () => {
    expect(await breaksOf({}, [APPEND, { do: "restart" }, WORK])).toEqual([]);
  });

  it("finds the events that a restart loses, when the support states the durability file", async () => {
    const breaks = await breaksOf({ logOf: (log, start) => `${log}-${String(start)}` }, [APPEND, { do: "restart" }]);
    expect(breaks.filter((one) => one.startsWith("loss: the log does not have"))).toHaveLength(6);
  });

  it("finds an event that no read gives", async () => {
    let lost: string | undefined;
    const breaks = await breaksOf({ topic: (events) => ({ read: async (after, limit) => (await events.read(after, limit)).filter(({ key }) => key !== (lost ??= key)) }) }, [APPEND, WORK]);
    expect(breaks).toContain(`loss: the log does not have ${String(lost)}, which it accepted`);
    expect(breaks.some((one) => one.startsWith("loss: consumer-"))).toBe(true);
  });

  it("finds two events that change their places", async () => {
    const swap: (events: BrokerTopic) => Partial<BrokerTopic> = (events) => ({
      read: async (after, limit) => {
        const [first, second, ...rest] = await events.read(after, limit);
        return first === undefined ? [] : second === undefined ? [first] : [{ ...second, position: first.position }, { ...first, position: second.position }, ...rest];
      },
    });
    expect((await breaksOf({ topic: swap }, [APPEND, WORK])).some((one) => one.startsWith("order: "))).toBe(true);
  });
});
