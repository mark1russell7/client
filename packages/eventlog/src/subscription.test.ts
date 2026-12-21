// The parts of a subscription that the simulation does not examine: the lanes, the state of a stopped consumer, the
// versions, the dead letters that come again, the run and its waits, the reset and the telemetry.
import type { DatabaseSync } from "node:sqlite";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { openDatabase } from "@mark1russell7/sqlite";
import { afterEach, describe, expect, it } from "vitest";
import {
  DELIVERIES,
  FollowError,
  buildEvent,
  createDoorbell,
  decodeCatalogEntry,
  encodeCursor,
  openLog,
  openSubscription,
  type Appender,
  type EventBackend,
  type EventEnvelope,
  type EventTypeEntry,
  type FollowItem,
  type StepReport,
  type Subscription,
  type SubscriptionOptions,
} from "./index.js";
import { valueOf } from "../test/samples.js";

const NOW = Date.parse("2026-03-04T05:06:07.089Z");
const JOBS: Appender = { producer: "jobs", authtype: "service", authid: "jobs" };
const opened: DatabaseSync[] = [];

afterEach(() => {
  for (const db of opened.splice(0)) db.close();
});

const memory = (): DatabaseSync => {
  const db = openDatabase(":memory:");
  opened.push(db);
  return db;
};

function entry(type: string, options: Record<string, unknown> = {}, versions = 1): EventTypeEntry {
  return valueOf(
    decodeCatalogEntry({
      type,
      title: "A job",
      description: "A job of the tests.",
      owner: "jobs",
      key: ["data.n"],
      versions: Array.from({ length: versions }, (_, index) => ({ version: index + 1, started: "2026-01-02", schema: { type: "object" } })),
      scope: { rule: "workspace" },
      producers: [{ id: "jobs", sources: ["/jobs"] }],
      options,
    }),
  );
}

interface Bench {
  readonly db: DatabaseSync;
  readonly log: ReturnType<typeof openLog>;
  readonly clock: { now: number };
  readonly doorbell: ReturnType<typeof createDoorbell>;
  /** The numbers of the events of each call. */
  readonly calls: number[][];
  add(type: string, n: number, options?: { readonly version?: number; readonly subject?: string }): EventEnvelope;
  open(options?: Partial<SubscriptionOptions>): Subscription;
}

function bench(catalog: readonly EventTypeEntry[]): Bench {
  const clock = { now: NOW };
  const doorbell = createDoorbell();
  const log = openLog({ db: memory(), catalog, now: () => clock.now, onAppend: doorbell.ring });
  const db = memory();
  const calls: number[][] = [];
  return {
    db,
    log,
    clock,
    doorbell,
    calls,
    add(type, n, { version = 1, subject } = {}) {
      const one = catalog.find((each) => each.type === type)!;
      const event = valueOf(buildEvent(one, { source: "/jobs", schemaversion: version, time: new Date(clock.now).toISOString(), workspace: "w", ...(subject === undefined ? {} : { subject }), data: { n } }));
      expect(log.append([event], JOBS)[0]).toMatchObject({ kind: "added" });
      return event;
    },
    open: (options = {}) =>
      openSubscription(db, {
        log,
        catalog,
        consumer: "worker",
        topic: { types: ["*"] },
        readable: "all",
        now: () => clock.now,
        handle: (events) => void calls.push(events.map((event) => (event.data as { n: number }).n)),
        ...options,
      }),
  };
}

describe("the order of the work", () => {
  it("does the lane 0 first, then the middle lane, then the lane 9", async () => {
    const one = bench([entry("job.slow", { priority: { option: "lane", params: { lane: 9 } } }), entry("job.plain"), entry("job.fast", { priority: "lane" })]);
    one.add("job.slow", 1);
    one.add("job.plain", 2);
    one.add("job.fast", 3);
    one.add("job.plain", 4);
    one.add("job.fast", 5);
    const report = await one.open().drain();
    expect(one.calls).toEqual([[3], [5], [2], [4], [1]]);
    expect(report).toMatchObject({ counts: { done: 5 }, read: 5, idle: true, stopped: false, nextAt: undefined });
  });

  it("lets a slow subject stop only its own events, with the order of the key", async () => {
    const one = bench([entry("job.run", { order: "key", retry: { option: "backoff", params: { tries: 3, baseMs: 100, capMs: 100 } } })]);
    ["a", "b", "a", "b"].forEach((subject, index) => one.add("job.run", index + 1, { subject }));
    let failures = 1;
    const subscription = one.open({
      handle: (events) => {
        const { n } = events[0]!.data as { n: number };
        if (n === 1 && failures-- > 0) throw new Error("busy");
        one.calls.push([n]);
      },
    });
    const report = await subscription.drain();
    expect(one.calls).toEqual([[2], [4]]);
    expect(report).toMatchObject({ counts: { done: 2, retried: 1 }, nextAt: NOW + 100 });
    one.clock.now += 100;
    await subscription.drain();
    expect(one.calls).toEqual([[2], [4], [1], [3]]);
    expect(subscription.totals()).toMatchObject({ done: 4, retried: 1 });
  });

  it("waits for a full group, and gives a small group after its wait", async () => {
    const one = bench([entry("job.run", { batch: { option: "group", params: { events: 3, waitMs: 50 } } })]);
    [1, 2, 3, 4].forEach((n) => one.add("job.run", n));
    const subscription = one.open();
    expect(await subscription.drain()).toMatchObject({ counts: { done: 3 }, nextAt: NOW + 50 });
    one.clock.now += 50;
    await subscription.drain();
    expect(one.calls).toEqual([[1, 2, 3], [4]]);
  });

  it("gives the events of a group one by one after a failure, so one bad event is the only dead letter", async () => {
    const one = bench([entry("job.run", { batch: { option: "group", params: { events: 3, waitMs: 50 } }, retry: { option: "backoff", params: { tries: 2, baseMs: 1, capMs: 1 } } })]);
    [1, 2, 3].forEach((n) => one.add("job.run", n));
    const subscription = one.open({
      handle: (events) => {
        const ns = events.map((event) => (event.data as { n: number }).n);
        if (ns.includes(2)) throw new Error("a bad job");
        one.calls.push(ns);
      },
    });
    await subscription.drain();
    expect(one.calls).toEqual([[1], [3]]);
    expect(one.log.deadLetters.list()).toMatchObject([{ kind: "consumer", actor: "worker", error: "a bad job", tries: 2 }]);
  });

  it("leaves out a group of at most once after a failure", async () => {
    const one = bench([entry("job.run", { delivery: "at-most-once", retry: "none", failure: "skip", batch: { option: "group", params: { events: 2, waitMs: 50 } } })]);
    [1, 2].forEach((n) => one.add("job.run", n));
    const report = await one.open({ handle: () => Promise.reject(new Error("no")) }).drain();
    expect(report.counts).toMatchObject({ done: 0, skipped: 2 });
  });
});

describe("a consumer that stops", () => {
  const stop = entry("job.run", { failure: "stop", retry: "none" });
  const failsAt = (one: Bench, bad: { n: number }) => (events: readonly EventEnvelope[]) => {
    const { n } = events[0]!.data as { n: number };
    if (n === bad.n) throw new Error("no");
    one.calls.push([n]);
  };

  it("does no more work until a person lets it try again or leave the event out", async () => {
    const one = bench([stop]);
    [1, 2, 3].forEach((n) => one.add("job.run", n));
    const bad = { n: 2 };
    const subscription = one.open({ handle: failsAt(one, bad) });
    expect(await subscription.drain()).toMatchObject({ stopped: true, counts: { done: 1, stopped: 1 } });
    expect(await subscription.drain()).toMatchObject({ stopped: true, idle: true, counts: { done: 0 } });
    expect(subscription.waiting()).toBe(2);
    expect(subscription.resume("retry")).toBe(1);
    expect(await subscription.drain()).toMatchObject({ stopped: true });
    bad.n = 0;
    subscription.resume("retry");
    await subscription.drain();
    expect(one.calls).toEqual([[1], [2], [3]]);

    one.add("job.run", 4);
    one.add("job.run", 5);
    bad.n = 4;
    await subscription.drain();
    expect(subscription.resume("skip")).toBe(1);
    await subscription.drain();
    expect(one.calls.at(-1)).toEqual([5]);
    expect(subscription.waiting()).toBe(0);
  });
});

describe("the dead letters", () => {
  it("come again one time after a request, and a letter with no event goes", async () => {
    const one = bench([entry("job.run", { retry: { option: "backoff", params: { tries: 2, baseMs: 1, capMs: 1 } } })]);
    const first = one.add("job.run", 1);
    const second = one.add("job.run", 2);
    let broken = true;
    const subscription = one.open({
      handle: (events) => {
        if (broken) throw new Error("the disk is full");
        one.calls.push(events.map((event) => (event.data as { n: number }).n));
      },
    });
    await subscription.drain();
    one.clock.now += 1;
    await subscription.drain();
    one.clock.now += 1;
    await subscription.drain();
    expect(one.log.deadLetters.list().map((letter) => letter.id)).toEqual([first.id, second.id]);
    one.log.deadLetters.requestRetry("worker", first.id);
    await subscription.drain();
    // The one more try failed too, so the letter is there again.
    expect(one.log.deadLetters.list()).toHaveLength(2);
    broken = false;
    one.log.deadLetters.requestRetry("worker", first.id);
    one.log.redact(second.id, "a test");
    one.log.deadLetters.requestRetry("worker", second.id);
    await subscription.drain();
    expect(one.calls).toEqual([[1]]);
    expect(one.log.deadLetters.list()).toEqual([]);
  });
});

describe("the versions of the data", () => {
  it("sends a version that the consumer does not accept to the dead letters at once", async () => {
    const one = bench([entry("job.run", {}, 2)]);
    one.add("job.run", 1, { version: 2 });
    one.add("job.run", 2);
    await one.open({ accepts: { "job.run": [1] } }).drain();
    expect(one.calls).toEqual([[2]]);
    expect(one.log.deadLetters.list()).toMatchObject([{ error: "unknown-version: job.run 2", tries: 1 }]);
  });

  it("changes an old version into the newest one, step by step", async () => {
    const one = bench([entry("job.run", { versions: "upcast" }, 3)]);
    one.add("job.run", 1);
    one.add("job.run", 2, { version: 3 });
    const seen: unknown[] = [];
    const add = (name: string) => (data: unknown) => ({ ...(data as Record<string, number>), [name]: 1 });
    await one.open({ handle: ([event]) => void seen.push([event!.schemaversion, event!.data]), upcasters: { "job.run": { 1: add("a"), 2: add("b") } } }).drain();
    expect(seen).toEqual([[3, { n: 1, a: 1, b: 1 }], [3, { n: 2 }]]);
  });

  it("keeps the event as a dead letter when a function is not there, and permits a function that gives no data", async () => {
    const one = bench([entry("job.run", { versions: "upcast" }, 2)]);
    one.add("job.run", 1);
    await one.open().drain();
    expect(one.log.deadLetters.list()).toMatchObject([{ error: "unknown-version: job.run 1 has no function to the next version" }]);
    const seen: EventEnvelope[] = [];
    await one.open({ consumer: "other", handle: ([event]) => void seen.push(event!), upcasters: { "job.run": { 1: () => undefined } } }).drain();
    expect(seen).toMatchObject([{ schemaversion: 2, data: { n: 1 } }]);
  });
});

describe("effectively once", () => {
  const exact = entry("job.run", { delivery: "effectively-once", retry: "none" });

  it("refuses work that awaits, and rolls its writes back", async () => {
    const one = bench([exact]);
    one.add("job.run", 1);
    one.db.exec("CREATE TABLE effects (n INTEGER) STRICT");
    const subscription = one.open({
      handle: async () => {
        one.db.prepare("INSERT INTO effects (n) VALUES (1)").run();
        await Promise.resolve();
      },
    });
    await subscription.drain();
    expect(one.db.prepare("SELECT count(*) AS n FROM effects").get()).toEqual({ n: 0 });
    expect(one.log.deadLetters.list()[0]?.error).toContain("must not await");
  });

  it("does no event again after a start from the first event, until a person removes the records", async () => {
    const one = bench([exact]);
    [1, 2].forEach((n) => one.add("job.run", n));
    await one.open().drain();
    const again = (): void => void one.db.prepare("UPDATE deliveries_cursors SET position = 0").run();
    again();
    expect((await one.open().drain()).counts).toMatchObject({ done: 0, duplicate: 2 });
    expect(one.calls).toEqual([[1], [2]]);
    expect(one.open().forget(NOW + 1)).toBe(2);
    again();
    expect((await one.open().drain()).counts).toMatchObject({ done: 2, duplicate: 0 });
  });
});

describe("the work of at most once", () => {
  it("starts no work again after a start from the first event", async () => {
    const one = bench([entry("job.run", { delivery: "at-most-once", retry: "none", failure: "skip", order: "key" })]);
    // Each event with no subject is a subject of its own.
    [1, 2].forEach((n) => one.add("job.run", n));
    await one.open().drain();
    one.db.prepare("UPDATE deliveries_cursors SET position = 0").run();
    expect((await one.open().drain()).counts).toMatchObject({ done: 0, duplicate: 2 });
    expect(one.calls).toEqual([[1], [2]]);
  });
});

describe("the start of a consumer", () => {
  it("starts at the head, or at the position that the log has for it", async () => {
    const one = bench([entry("job.run")]);
    one.add("job.run", 1);
    const head = one.log.head();
    const late = one.open({ from: "head" });
    await late.drain();
    one.add("job.run", 2);
    await late.drain();
    expect(one.calls).toEqual([[2]]);
    one.log.ack("other", head);
    await one.open({ consumer: "other" }).drain();
    expect(one.calls).toEqual([[2], [2]]);
    // The position in the log shows the work that ended.
    expect(one.log.position("other")).toMatchObject({ position: 2, lag: 0 });
  });

  it("throws for a log that lost the position, or starts again from the first event", async () => {
    const one = bench([entry("job.run")]);
    one.add("job.run", 1);
    one.add("job.run", 2);
    await one.open({ handle: ([event]) => void one.calls.push([(event!.data as { n: number }).n]) }).drain();
    one.db.prepare("UPDATE deliveries_cursors SET position = 9").run();
    await expect(one.open().step()).rejects.toThrow(FollowError);
    await one.open({ onReset: "start" }).drain();
    expect(one.calls).toEqual([[1], [2], [1], [2]]);
  });

  it("tells the ranges that the log removed, and leaves out an event that goes before its work", async () => {
    const one = bench([entry("job.run", { retention: { option: "age", params: { days: 1 } }, delay: { option: "after", params: { ms: 10 } } })]);
    const first = one.add("job.run", 1);
    const subscription = one.open();
    await subscription.drain();
    one.log.redact(first.id, "a test");
    one.clock.now += 10;
    expect((await subscription.drain()).counts).toMatchObject({ gone: 1, done: 0 });
    one.add("job.run", 2);
    one.clock.now += 3 * 86_400_000;
    one.add("job.run", 3);
    one.log.sweep();
    expect(await subscription.drain()).toMatchObject({ pruned: 1, read: 1 });
  });

  it("refuses a bad table, a topic with no type, and types that receive events in two ways", () => {
    const one = bench([entry("job.run"), entry("job.poll", { receive: "poll" }), entry("job.drop", { delivery: "at-most-once", retry: "none", failure: "skip", backpressure: "drop-oldest" })]);
    expect(() => one.open({ table: "no table" })).toThrow(RangeError);
    expect(() => one.open({ topic: { types: ["other.*"] } })).toThrow("no type of the catalog");
    expect(() => one.open({ topic: { types: ["job.run", "job.poll"] } })).toThrow("another receive");
    expect(() => one.open({ topic: { types: ["job.run", "job.drop"] } })).toThrow("another backpressure");
  });
});

describe("a failure of the backend", () => {
  it("gives the rows back, and a late event does not start", async () => {
    const one = bench([entry("job.run", { expiry: { option: "after", params: { ms: 100 } } })]);
    one.add("job.run", 1);
    let mode: "fail" | "slow" = "fail";
    const log: EventBackend = {
      ...one.log,
      get: (id) => {
        if (mode === "fail") return Promise.reject(new Error("no answer"));
        one.clock.now += 100;
        return one.log.get(id);
      },
    };
    const subscription = one.open({ log });
    await expect(subscription.step()).rejects.toThrow("no answer");
    expect(subscription.waiting()).toBe(1);
    mode = "slow";
    expect((await subscription.drain()).counts).toMatchObject({ expired: 1, done: 0 });
    expect(one.calls).toEqual([]);
  });

  it("removes the oldest events above the limit, and leaves the newest", async () => {
    const lossy = { delivery: "at-most-once", retry: "none", failure: "skip" };
    const oldest = bench([entry("job.run", { ...lossy, backpressure: { option: "drop-oldest", params: { items: 2 } } })]);
    const newest = bench([entry("job.run", { ...lossy, backpressure: { option: "drop-newest", params: { items: 2 } } })]);
    for (const one of [oldest, newest]) {
      [1, 2, 3, 4].forEach((n) => one.add("job.run", n));
      expect((await one.open().drain()).counts).toMatchObject({ dropped: 2, done: 2 });
    }
    expect(oldest.calls).toEqual([[3], [4]]);
    expect(newest.calls).toEqual([[1], [2]]);
  });
});

describe("the workers of a queue", () => {
  it("share the events, and a lease that ends gives the event to the other worker", async () => {
    const one = bench([entry("job.run", { fanout: { option: "queue", params: { leaseMs: 1_000 } }, order: "none" })]);
    [1, 2, 3].forEach((n) => one.add("job.run", n));
    // The first worker takes an event, and its process stops.
    void one.open({ worker: "a", handle: () => new Promise(() => undefined) }).step();
    await new Promise((resolve) => setImmediate(resolve));
    const second = one.open({ worker: "b" });
    expect(await second.drain()).toMatchObject({ counts: { done: 2 }, nextAt: NOW + 1_000 });
    expect(one.calls).toEqual([[2], [3]]);
    one.clock.now += 1_000;
    await second.drain();
    expect(one.calls).toEqual([[2], [3], [1]]);
  });
});

describe("two workers that read one page", () => {
  it("write its rows one time", async () => {
    const one = bench([entry("job.run", { fanout: { option: "queue", params: { leaseMs: 1_000 } }, order: "none" })]);
    [1, 2, 3].forEach((n) => one.add("job.run", n));
    // The two reads end before one of the workers writes.
    const log: EventBackend = { ...one.log, read: async (request) => one.log.read(request) };
    const reports = await Promise.all(["a", "b"].map((worker) => one.open({ log, worker }).step()));
    expect(reports.map((report) => report.read)).toEqual([3, 0]);
    await one.open({ worker: "a" }).drain();
    expect(one.calls.flat().sort()).toEqual([1, 2, 3]);
  });
});

describe("the run of a consumer", () => {
  /** This function runs a subscription on a fake clock, and gives the function that ends it. */
  const running = (one: Bench, subscription: Subscription, options: { readonly follow?: (cursor: string | undefined, signal: AbortSignal) => AsyncIterable<FollowItem>; readonly ring?: boolean } = {}) => {
    const clock = fakeClock(one.clock.now);
    const controller = new AbortController();
    const reports: StepReport[] = [];
    const ended = subscription.run({ signal: controller.signal, clock, doorbell: options.ring === false ? undefined : one.doorbell, follow: options.follow, onStep: (report) => reports.push(report) });
    ended.catch(() => undefined);
    /** This function moves the two clocks, and lets each promise end. */
    const advance = async (ms: number): Promise<void> => {
      for (let turn = 0; turn < 8; turn += 1) await new Promise((resolve) => setImmediate(resolve));
      one.clock.now += ms;
      await clock.advance(ms);
      for (let turn = 0; turn < 8; turn += 1) await new Promise((resolve) => setImmediate(resolve));
    };
    return { controller, ended, advance, reports };
  };

  it.each([
    ["doorbell", 100, true],
    ["long-poll", 1, true],
    ["stream", 1, true],
    ["poll", 5_000, false],
  ] as const)("finds a new event by %s after %i ms", async (receive, ms, ring) => {
    const one = bench([entry("job.run", { receive })]);
    const subscription = one.open();
    const { controller, ended, advance } = running(one, subscription, { ring });
    await advance(1);
    one.add("job.run", 1);
    if (ms > 1) {
      await advance(ms - 2);
      expect(one.calls).toEqual([]);
    }
    await advance(2);
    expect(one.calls).toEqual([[1]]);
    controller.abort();
    await ended;
  });

  it("reads full pages when the disk holds the events that wait", async () => {
    const one = bench([entry("job.run", { backpressure: "spill" })]);
    one.add("job.run", 1);
    const limits: (number | undefined)[] = [];
    const subscription = one.open({ log: { ...one.log, read: (request) => (limits.push(request.limit), one.log.read(request)) } });
    const { controller, ended, advance } = running(one, subscription);
    await advance(1);
    controller.abort();
    await ended;
    expect(one.calls).toEqual([[1]]);
    expect(new Set(limits)).toEqual(new Set([1_000]));
  });

  it("starts at the time of a retry, and looks again while it is stopped", async () => {
    const one = bench([entry("job.run", { retry: { option: "backoff", params: { tries: 2, baseMs: 300, capMs: 300 } }, failure: "stop", receive: { option: "doorbell", params: { backstopMs: 60_000 } } })]);
    one.add("job.run", 1);
    let failures = 2;
    const subscription = one.open({
      handle: () => {
        if (failures-- > 0) throw new Error("busy");
        one.calls.push([1]);
      },
    });
    const { controller, ended, advance, reports } = running(one, subscription);
    await advance(1);
    await advance(300);
    expect(reports.at(-1)).toMatchObject({ stopped: true });
    subscription.resume("retry");
    await advance(60_000);
    expect(one.calls).toEqual([[1]]);
    controller.abort();
    await ended;
  });

  it("starts again after a failure of the backend, after the end of a stream and after a slow reader", async () => {
    const one = bench([entry("job.run")]);
    let opens = 0;
    async function* follow(cursor: string | undefined): AsyncGenerator<FollowItem> {
      opens += 1;
      if (opens === 1) return;
      if (opens === 2) throw new FollowError("SLOW_CONSUMER", true);
      if (opens === 3) throw new Error("the connection ended");
      yield { kind: "caught-up", cursor: cursor ?? "" };
      await new Promise(() => undefined);
    }
    const subscription = one.open();
    const { controller, ended, advance } = running(one, subscription, { follow });
    await advance(1);
    await advance(200);
    await advance(400);
    one.add("job.run", 1);
    expect(opens).toBe(4);
    controller.abort();
    await ended;
  });

  it("ends with the error of a lost position, and does nothing with a signal that ended before", async () => {
    const one = bench([entry("job.run")]);
    one.add("job.run", 1);
    const subscription = one.open();
    await subscription.drain();
    one.db.prepare("UPDATE deliveries_cursors SET position = 9").run();
    const { ended } = running(one, subscription);
    await expect(ended).rejects.toThrow("does not know the cursor");
    await one.open().run({ signal: AbortSignal.abort() });
  });

  it("ends when the signal comes during the work", async () => {
    const one = bench([entry("job.run")]);
    one.add("job.run", 1);
    const controller = new AbortController();
    await one.open({ handle: () => controller.abort() }).run({ signal: controller.signal });
    expect(encodeCursor({ log: one.log.id, position: 1 })).toBe(one.log.head());
  });
});

describe("the telemetry of a subscription", () => {
  it("has a span for each call of the work and a point for each outcome, with no text of the error", async () => {
    const capture = captureTelemetry();
    const unregister = capture.register();
    try {
      const one = bench([entry("job.run", { retry: "none" })]);
      one.add("job.run", 1);
      one.add("job.run", 2);
      await one.open({
        handle: ([event]) => {
          if ((event!.data as { n: number }).n === 2) throw new Error("a private text");
        },
      }).drain();
      const points = (await capture.metricPoints()).filter((point) => point.name === DELIVERIES).map((point) => point.attributes["procedures.eventlog.outcome"]);
      expect([...points].sort()).toEqual(["dead-letter", "done"]);
      const spans = (await capture.spans()).filter((span) => span.name === "eventlog.consume.event");
      expect(spans).toHaveLength(2);
      expect(JSON.stringify(spans.map((span) => span.attributes))).not.toContain("private");
    } finally {
      unregister();
    }
  });
});
