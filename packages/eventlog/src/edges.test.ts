// The edges of the second slice: each refusal, each empty answer and each path of a failure.
import { fakeClock } from "@mark1russell7/algebra/clock";
import { createRegistry, defineModule, invokePath, outputValue } from "@procedures/client";
import { eventLog, openDatabase } from "@mark1russell7/sqlite";
import { describe, expect, it } from "vitest";
import {
  consumeStep,
  createDoorbell,
  followEvents,
  openOutbox,
  openProcessed,
  outboxLoop,
  sweepLoop,
  type FollowItem,
  type Log,
  type Outbox,
  type SendEvents,
} from "./index.js";
import { eventlogProcedures, type EventlogCaller } from "./procedures.js";
import { DAY_MS, SHORT_ENTRY, SITE, START, doc, idsOf, testLog } from "../test/logs.js";

const ALL = { types: ["*"] };

/** This function takes the first items of a follow, and then it stops the follow. */
async function take(items: AsyncIterable<FollowItem>, count: number): Promise<FollowItem[]> {
  const taken: FollowItem[] = [];
  for await (const item of items) {
    taken.push(item);
    if (taken.length === count) break;
  }
  return taken;
}

describe("a consumer at its edges", () => {
  const consume = (log: Log, handle: () => void = () => {}, more: { accepts?: Record<string, number[]> } = {}) =>
    consumeStep({ log, consumer: "indexer", topic: ALL, readable: "all", handle, tries: 1, ...more });

  it("removes the dead letter of an event with no body, and keeps one that fails again", async () => {
    const { log } = testLog();
    log.append([doc(1)], SITE);
    const fail = (): void => {
      throw new Error("cannot index");
    };
    expect(await consume(log, fail)).toMatchObject({ deadLettered: 1 });
    expect(log.deadLetters.requestRetry("indexer", doc(1).id)).toBe(true);
    await consume(log, fail);
    expect(log.deadLetters.list()).toMatchObject([{ id: doc(1).id, tries: 2 }]);
    log.redact(doc(1).id, "a test");
    expect(log.deadLetters.requestRetry("indexer", doc(1).id)).toBe(true);
    expect(await consume(log, fail)).toMatchObject({ handled: 0 });
    expect(log.deadLetters.list()).toEqual([]);
  });

  it("writes a dead letter for a type that it does not name", async () => {
    const { log } = testLog();
    log.append([doc(1)], SITE);
    expect(await consume(log, undefined, { accepts: {} })).toMatchObject({ deadLettered: 1, handled: 0 });
  });

  it("fails for a cursor that the log does not know", async () => {
    const { log } = testLog();
    const lost: Log = { ...log, read: () => ({ tag: "err", error: "CURSOR_UNKNOWN" }) };
    await expect(consume(lost)).rejects.toThrow("does not know");
  });

  it("tells that a prune removed events before its page, and a follow tells the same", async () => {
    const { log, clock } = testLog({ catalog: [SHORT_ENTRY] });
    // A prune keeps the newest event of the log, so doc(1) needs a later event.
    log.append([doc(1), doc(2)], SITE);
    clock.now += 2 * DAY_MS;
    log.sweep();
    const [first] = await take(followEvents({ log, doorbell: createDoorbell(), topic: ALL, readable: () => "all" }), 1);
    expect(first).toMatchObject({ kind: "events", pruned: [{ type: "document.changed" }] });
    expect(await consume(log)).toMatchObject({ handled: 1, pruned: [{ type: "document.changed" }] });
  });
});

describe("the log at its edges", () => {
  it("refuses an append with a record time in a pruned range, after the clock goes back", () => {
    const { log, clock } = testLog({ catalog: [SHORT_ENTRY] });
    log.append([doc(1), doc(2)], SITE);
    clock.now = START + 2 * DAY_MS;
    log.sweep();
    clock.now = START;
    expect(log.append([doc(3)], SITE)).toMatchObject([{ kind: "refused", code: "PRUNED_RANGE" }]);
  });

  it("tells of a prune of each type that another writer of the file did", () => {
    const { log, db, clock } = testLog();
    log.append([doc(1), doc(2)], SITE);
    const through = new Date(clock.now).toISOString();
    eventLog(db, { table: "events", parse: (value) => value as never }).prune({ through, at: through });
    expect(log.read({ topic: ALL, readable: "all" })).toMatchObject({ tag: "ok", value: { events: [{ id: doc(2).id }], pruned: [{ type: "*", through }] } });
  });

  it("gives no redaction for an event that it does not have", () => {
    const { log } = testLog();
    expect(log.redact("none", "a test")).toBeUndefined();
  });
});

describe("the loops while events stay", () => {
  it("sweeps again at once while the limit of a step stops it", async () => {
    const { log, clock } = testLog({ catalog: [SHORT_ENTRY] });
    log.append([doc(1), doc(2), doc(3)], SITE);
    clock.now += 2 * DAY_MS;
    const timer = fakeClock();
    const sweeper = sweepLoop(log, { clock: timer, limit: 1 });
    sweeper.start();
    await timer.advance(2 * DAY_MS);
    await sweeper.stop();
    expect(idsOf(log)).toEqual([doc(3).id]);
  });

  it("flushes again at once while the outbox has more events", async () => {
    let flushes = 0;
    const outbox = { flush: async () => ({ sent: 1, refused: 0, more: (flushes += 1) < 3 }) } as unknown as Outbox;
    const timer = fakeClock();
    const sender = outboxLoop(outbox, () => [], { clock: timer });
    sender.start();
    await timer.advance(10_000);
    await sender.stop();
    expect(flushes).toBeGreaterThanOrEqual(3);
  });
});

describe("an outbox at its edges", () => {
  function setup() {
    const system = testLog();
    const db = openDatabase(":memory:");
    const outbox = openOutbox(db);
    const send: SendEvents = (events) => system.log.append(events, SITE);
    return { ...system, outboxDb: db, outbox, send };
  }

  it("keeps a second event with the same id as a dead letter", () => {
    const { outbox } = setup();
    expect(outbox.put([doc(1), doc(1, { title: "Other" })])).toBe(1);
    expect(outbox.deadLetters()).toMatchObject([{ id: doc(1).id, error: expect.stringMatching(/^CONFLICT/u) }]);
  });

  it("keeps a conflict of the log as a dead letter", async () => {
    const { log, outbox, send } = setup();
    log.append([doc(1)], SITE);
    outbox.put([doc(1, { title: "Other" })]);
    expect(await outbox.flush(send)).toEqual({ sent: 0, refused: 1, more: false });
    expect(outbox.deadLetters()).toMatchObject([{ error: "CONFLICT: a different event has this id" }]);
  });

  it("refuses a send that gives no result for an event", async () => {
    const { outbox } = setup();
    outbox.put([doc(1)]);
    await expect(outbox.flush(() => [])).rejects.toThrow("0 results for 1 events");
  });

  it("gives false for a retry of an unknown id, and while the log does not take the event", async () => {
    const { log, outbox, send } = setup();
    expect(await outbox.retry("none", send)).toBe(false);
    log.append([doc(1)], SITE);
    outbox.put([doc(1, { title: "Other" })]);
    await outbox.flush(send);
    expect(await outbox.retry(doc(1).id, send)).toBe(false);
    expect(await outbox.retry(doc(1).id, () => [])).toBe(false);
    expect(outbox.deadLetters()).toHaveLength(1);
  });

  it("refuses a stored event with a bad field", () => {
    const { outbox, outboxDb } = setup();
    outboxDb.prepare("INSERT INTO outbox_dead (id, error, body) VALUES (?, ?, ?)").run("bad", "a failure", "{}");
    expect(() => outbox.deadLetters()).toThrow("bad field");
  });
});

describe("the processed events at their edges", () => {
  it("refuses a table name that is not valid, and work that awaits", () => {
    const db = openDatabase(":memory:");
    expect(() => openProcessed(db, { now: () => START, table: "Bad name" })).toThrow(RangeError);
    const processed = openProcessed(db, { now: () => START });
    expect(() => processed.once("indexer", "e1", async () => {})).toThrow("must not await");
    expect(processed.has("indexer", "e1")).toBe(false);
  });
});

describe("the procedures at their edges", () => {
  function setup(callerOf: () => EventlogCaller) {
    const { log } = testLog();
    const registry = createRegistry(defineModule("@procedures/eventlog", eventlogProcedures({ log, doorbell: createDoorbell(), callerOf })));
    const call = async <T>(name: string, input: unknown): Promise<T> => outputValue((await invokePath(["eventlog", name], input, { registry })) as never) as Promise<T>;
    const follow = async (input: unknown): Promise<void> => {
      const output = await invokePath(["eventlog", "follow"], input, { registry });
      if (output.kind !== "stream") throw new Error("the follow is a stream");
      for await (const item of output.items) if ((item as FollowItem).kind === "caught-up") break;
    };
    return { log, call, follow };
  }

  const owner = (): EventlogCaller => ({ readable: "all", owns: (consumer) => consumer === "indexer" });

  it("refuses a cursor that the log does not know, on each procedure that takes one", async () => {
    const { call, follow } = setup(owner);
    await expect(call("read", { topic: ALL, cursor: "x" })).rejects.toThrow("does not know the cursor");
    await expect(call("ack", { consumer: "indexer", cursor: "x" })).rejects.toThrow("does not know the cursor");
    await expect(follow({ topic: ALL, cursor: "x" })).rejects.toThrow("does not know the cursor");
  });

  it("gives an error of the host from a follow as it is", async () => {
    const { follow } = setup(() => {
      throw new Error("no caller");
    });
    await expect(follow({ topic: ALL })).rejects.toThrow("no caller");
  });

  it("gives the owner of a consumer its dead letters only", async () => {
    const { log, call } = setup(owner);
    log.deadLetters.add("consumer", "indexer", { id: "e1", error: "a failure" });
    log.deadLetters.add("consumer", "mailer", { id: "e2", error: "a failure" });
    expect(await call("deadLetters", { consumer: "indexer" })).toMatchObject({ deadLetters: [{ id: "e1" }] });
    await expect(call("deadLetters", { consumer: "mailer" })).rejects.toThrow(/cannot/u);
  });
});
