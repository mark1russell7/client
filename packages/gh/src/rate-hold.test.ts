/** The hold of the reads for a rate limit: one wait for all the reads, and an end to the waits. The clock of the test does not wait. */
import { fakeClock } from "@mark1russell7/service/testing";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { rateHold, refusedForRate } from "./rate-hold.js";
import type { RestReply } from "./rest.js";

const loaded = vi.hoisted(() => ({ http: false }));
vi.mock("@procedures/http", () => {
  loaded.http = true;
  return {};
});

const OK: RestReply = { status: 200, headers: {}, body: { data: 1 } };
const REFUSED: RestReply = { status: 429, headers: { "retry-after": "30" }, body: null };

const stops: (() => unknown)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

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
    expect(refusedForRate({ status: 200, headers: {}, body: { errors: [{ type: "NOT_FOUND", message: "no label: rate limit" }] } })).toBe(false);
    // The message of a commit is the text of a person.
    expect(refusedForRate({ status: 200, headers: {}, body: { sha: "1", message: "Wait for the rate limit" } })).toBe(false);
    expect(refusedForRate({ status: 200, headers: {}, body: { errors: [{ message: "You have exceeded a secondary rate limit." }] } })).toBe(true);
    expect(refusedForRate({ status: 200, headers: {}, body: { data: null, message: "You have exceeded a secondary rate limit" } })).toBe(true);
    for (const reply of [OK, { ...OK, body: null }, { ...OK, status: 500 }, { ...OK, status: 403 }]) expect(refusedForRate(reply)).toBe(false);
  });
});

describe("the module", () => {
  it("does not load the HTTP module, because a caller has its own transport", () => {
    expect(loaded.http).toBe(false);
  });
});

describe("rateHold", () => {
  it("waits on the clock of the caller, and the signal ends the wait with its reason", async () => {
    const clock = fakeClock(0);
    const stop = new AbortController();
    const source = answers(REFUSED, OK);
    const hold = rateHold({ clock, signal: stop.signal });
    const first = hold(source.read);
    await clock.advance(29_999);
    expect(source.count()).toBe(1);
    await clock.advance(1);
    expect(await first).toBe(OK);

    const again = answers(REFUSED, OK);
    const waiting = hold(again.read);
    await clock.advance(1_000);
    stop.abort(new Error("the run ended"));
    await expect(waiting).rejects.toThrow("the run ended");
    await expect(hold(again.read)).rejects.toThrow("the run ended");
    expect(again.count()).toBe(1);
  });

  it("stops after the pause of the caller also, when the signal ended the run", async () => {
    const stop = new AbortController();
    const source = answers(REFUSED, OK);
    let now = 0;
    const pause = async (ms: number): Promise<void> => {
      now += ms;
      stop.abort(new Error("the run ended"));
    };
    await expect(rateHold({ now: () => now, signal: stop.signal, pause })(source.read)).rejects.toThrow("the run ended");
    expect(source.count()).toBe(1);
  });

  it("writes one WARN record for each hold", async () => {
    const capture = captureTelemetry();
    stops.push(capture.register(), () => capture.shutdown());
    const { hold } = held();
    await hold(answers(REFUSED, OK).read);
    const records = await capture.logRecords();
    expect(records.map(({ severityText, body }) => [severityText, body])).toEqual([["WARN", "the rate limit refused a read (HTTP 429), so the reads wait 30 s"]]);
    expect(records[0]!.attributes).toMatchObject({ "http.response.status_code": 429, "gh.rate.wait": 30 });
  });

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
