// The outbox of a producer: a lost answer gives a duplicate, a refusal gives a dead letter, and the budget stops a flush.
import { openDatabase } from "@mark1russell7/sqlite";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { describe, expect, it } from "vitest";
import { openOutbox, outboxLoop, sweepLoop, type SendEvents } from "./index.js";
import { DAY_MS, SHORT_ENTRY, SITE, doc, idsOf, testLog } from "../test/logs.js";

function setup(options: Parameters<typeof testLog>[0] = {}, keep?: number) {
  const system = testLog(options);
  const outbox = openOutbox(openDatabase(":memory:"), keep === undefined ? {} : { keep });
  const send: SendEvents = (events) => system.log.append(events, SITE);
  return { ...system, outbox, send };
}

describe("the outbox of a producer", () => {
  it("sends each event one time, also when an answer is lost", async () => {
    const { log, outbox, send } = setup();
    expect(outbox.put([doc(1), doc(2), doc(1)])).toBe(2);
    const lost: SendEvents = async (events) => {
      await send(events);
      throw new Error("the answer is lost");
    };
    await expect(outbox.flush(lost)).rejects.toThrow("lost");
    expect(outbox.pending()).toBe(2);
    expect(await outbox.flush(send)).toEqual({ sent: 2, refused: 0, more: false });
    expect(idsOf(log)).toEqual([doc(1).id, doc(2).id]);
  });

  it("takes new events after a prune of the sent ones", async () => {
    const { log, outbox, send } = setup({}, 1);
    for (let n = 1; n <= 5; n += 1) {
      expect(outbox.put([doc(n)])).toBe(1);
      await outbox.flush(send);
    }
    expect(idsOf(log)).toHaveLength(5);
  });

  it("keeps a refused event as a dead letter, and a retry sends it again", async () => {
    let allow = false;
    const { log, outbox } = setup();
    const send: SendEvents = (events) => log.append(events, { ...SITE, canWrite: () => allow });
    outbox.put([doc(1)]);
    expect(await outbox.flush(send)).toEqual({ sent: 0, refused: 1, more: false });
    expect(outbox.deadLetters()).toMatchObject([{ id: doc(1).id, error: expect.stringMatching(/^WORKSPACE_DENIED/u) }]);
    allow = true;
    expect(await outbox.retry(doc(1).id, send)).toBe(true);
    expect(outbox.deadLetters()).toEqual([]);
    expect(idsOf(log)).toEqual([doc(1).id]);
  });

  it("keeps an event over the budget for a later flush", async () => {
    let bytes = 1;
    const { outbox, send, log } = setup({ dailyBytes: () => bytes });
    outbox.put([doc(1)]);
    expect(await outbox.flush(send)).toEqual({ sent: 0, refused: 0, more: false });
    expect(outbox.pending()).toBe(1);
    bytes = 1_000_000;
    await outbox.flush(send);
    expect(idsOf(log)).toHaveLength(1);
  });
});

describe("the loops", () => {
  it("send the outbox and sweep the old events on the clock of the loop", async () => {
    const { log, outbox, send, clock } = setup({ catalog: [SHORT_ENTRY] });
    outbox.put([doc(1), doc(2)]);
    const timer = fakeClock();
    const sender = outboxLoop(outbox, send, { clock: timer });
    sender.start();
    await timer.advance(10_000);
    await sender.stop();
    expect(idsOf(log)).toHaveLength(2);
    clock.now += 2 * DAY_MS;
    const sweeper = sweepLoop(log, { clock: timer });
    sweeper.start();
    await timer.advance(2 * DAY_MS);
    await sweeper.stop();
    expect(idsOf(log)).toEqual([doc(2).id]);
  });
});
