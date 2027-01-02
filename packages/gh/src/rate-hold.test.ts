/** The hold of the reads for a rate limit: one wait for all the reads, and an end to the waits. The clock of the test does not wait. */
import { describe, expect, it, vi } from "vitest";
import { rateHold, refusedForRate } from "./rate-hold.js";
import type { RestReply } from "./rest.js";

const OK: RestReply = { status: 200, headers: {}, body: { data: 1 } };
const REFUSED: RestReply = { status: 429, headers: { "retry-after": "30" }, body: null };

/** This function makes a hold on a clock that a pause moves. */
function held(budgetMs?: number) {
  let now = 0;
  const pauses: number[] = [];
  const lines: string[] = [];
  const hold = rateHold({
    ...(budgetMs === undefined ? {} : { budgetMs }),
    now: () => now,
    pause: async (ms) => {
      pauses.push(ms);
      now += ms;
    },
    say: (line) => lines.push(line),
  });
  return { hold, pauses, lines, now: () => now };
}
/** This function gives the answers in turn, and the last one again. */
const answers = (...list: RestReply[]) => {
  let at = 0;
  return { read: async () => list[Math.min(at++, list.length - 1)]!, count: () => at };
};

describe("refusedForRate", () => {
  it("knows a refusal of REST and of GraphQL, and no other failure", () => {
    expect(refusedForRate(REFUSED)).toBe(true);
    expect(refusedForRate({ status: 200, headers: {}, body: { errors: [null, { type: "RATE_LIMITED" }] } })).toBe(true);
    expect(refusedForRate({ status: 200, headers: {}, body: { errors: [{ type: "NOT_FOUND" }] } })).toBe(false);
    for (const reply of [OK, { ...OK, body: null }, { ...OK, status: 500 }, { ...OK, status: 403 }]) expect(refusedForRate(reply)).toBe(false);
  });
});

describe("rateHold", () => {
  it("waits for the time of the refusal, says it, and sends the read again", async () => {
    const { hold, pauses, lines } = held();
    const source = answers(REFUSED, OK);
    expect(await hold(source.read)).toBe(OK);
    expect(source.count()).toBe(2);
    expect(pauses).toEqual([30_000]);
    expect(lines).toEqual(["github: the rate limit refused a read (HTTP 429). The reads wait 30 s."]);
  });

  it("waits on the clock of the process when the caller gives no clock", async () => {
    vi.useFakeTimers();
    try {
      const source = answers(REFUSED, OK);
      const reply = rateHold()(source.read);
      await vi.advanceTimersByTimeAsync(29_000);
      expect(source.count()).toBe(1);
      await vi.advanceTimersByTimeAsync(1_000);
      expect(await reply).toBe(OK);
      expect(source.count()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("makes one wait for the reads that the same refusal stopped", async () => {
    const { hold, lines, now } = held();
    const sources = Array.from({ length: 5 }, () => answers(REFUSED, OK));
    expect(await Promise.all(sources.map((source) => hold(source.read)))).toEqual(Array.from({ length: 5 }, () => OK));
    expect(lines).toHaveLength(1);
    expect(now()).toBeGreaterThanOrEqual(30_000);
  });

  it("gives the refusal to the caller when the wait is longer than the rest of the budget", async () => {
    const { hold, pauses } = held(45_000);
    const source = answers(REFUSED);
    expect(await hold(source.read)).toBe(REFUSED);
    expect(source.count()).toBe(2);
    expect(pauses).toEqual([30_000]);
  });

  it("waits longer for each refusal with no time, and starts again after an answer", async () => {
    const { hold, pauses } = held();
    const bare: RestReply = { status: 429, headers: {}, body: null };
    expect(await hold(answers(bare, bare, OK).read)).toBe(OK);
    expect(await hold(answers(bare, OK).read)).toBe(OK);
    expect(pauses).toEqual([60_000, 120_000, 60_000]);
  });
});

describe("the resources of a hold", () => {
  const refusal: RestReply = { status: 200, headers: {}, body: { errors: [{ type: "RATE_LIMITED" }] } };

  it("holds the reads of GraphQL, and not a read of another resource", async () => {
    const { hold, pauses } = held();
    const graphql = hold(answers(refusal, OK).read, "graphql");
    expect(await hold(answers(OK).read, "core")).toBe(OK);
    expect(await graphql).toBe(OK);
    expect(pauses).toEqual([60_000]);
  });

  it("gives a later read its own answer after a refusal above the budget, with no wait", async () => {
    const { hold, pauses } = held(10_000);
    expect(await hold(answers(REFUSED).read)).toBe(REFUSED);
    expect(await hold(answers(OK).read)).toBe(OK);
    expect(pauses).toEqual([]);
  });

  it("makes no silent wait after an answer with no calls left", async () => {
    const empty = { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "3000", date: new Date(0).toUTCString() };
    const last: RestReply = { ...OK, headers: empty };
    const refused: RestReply = { status: 403, headers: empty, body: null };
    const small = held(10_000);
    expect(await small.hold(answers(last).read, "core")).toBe(last);
    // The wait of 50 minutes is above the budget, so the caller gets the refusal at once
    expect(await small.hold(answers(refused).read, "core")).toBe(refused);
    expect(small.pauses).toEqual([]);
    const large = held();
    await large.hold(answers(last).read, "core");
    expect(await large.hold(answers(refused, OK).read, "core")).toBe(OK);
    expect(large.pauses).toHaveLength(1);
    expect(large.lines).toHaveLength(1);
  });

  it("knows the message of the secondary limit in an answer of GraphQL", () => {
    expect(refusedForRate({ status: 200, headers: {}, body: { errors: [{ message: "You have exceeded a secondary rate limit." }] } })).toBe(true);
    expect(refusedForRate({ status: 200, headers: {}, body: { message: "fix: the secondary rate limit" } })).toBe(false);
  });
});
