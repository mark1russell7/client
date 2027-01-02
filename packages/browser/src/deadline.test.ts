import { fakeClock } from "@mark1russell7/algebra/clock";
import { describe, expect, it } from "vitest";
import { checkTimeout, startDeadline, withDeadline } from "./deadline.js";

const DAY = 86_400_000;

describe("checkTimeout", () => {
  it("accepts no limit, 0, Infinity and a limit of many days, and refuses a negative number and NaN", () => {
    for (const timeout of [undefined, 0, Infinity, 1, 100 * DAY]) expect(() => checkTimeout(timeout)).not.toThrow();
    for (const timeout of [-1, Number.NaN]) expect(() => checkTimeout(timeout)).toThrow(RangeError);
  });
});

describe("startDeadline", () => {
  it("aborts at the limit, also after the longest delay of one timer", async () => {
    const clock = fakeClock();
    const { signal } = startDeadline({ timeout: 30 * DAY, clock, late: "too late" });
    await clock.advance(30 * DAY - 1);
    expect(signal.aborted).toBe(false);
    await clock.advance(1);
    expect(signal.reason).toMatchObject({ name: "BrowserError", code: "TIMEOUT", message: "too late" });
  });

  it("has no limit for 0 and for Infinity", async () => {
    for (const timeout of [0, Infinity]) {
      const clock = fakeClock();
      const { signal } = startDeadline({ timeout, clock, late: "too late" });
      await clock.advance(100 * DAY);
      expect(signal.aborted).toBe(false);
    }
  });

  it("gives the reason of the caller as the cause of a cancel, before and after the start", () => {
    const reason = new Error("the host stops");
    for (const early of [true, false]) {
      const host = new AbortController();
      if (early) host.abort(reason);
      const { signal, stop } = startDeadline({ timeout: 1_000, clock: fakeClock(), signal: host.signal, late: "too late" });
      host.abort(reason);
      expect(signal.reason).toMatchObject({ code: "CANCELLED", cause: reason });
      stop();
    }
  });

  it("leaves the clock and the signal of the caller after the stop", async () => {
    const clock = fakeClock();
    const host = new AbortController();
    const { signal, stop } = startDeadline({ timeout: 10, clock, signal: host.signal, late: "too late" });
    stop();
    host.abort();
    await clock.advance(1_000);
    expect(signal.aborted).toBe(false);
  });
});

describe("withDeadline", () => {
  it("gives the value, and ends at the limit though the work does not end", async () => {
    const clock = fakeClock();
    await expect(withDeadline({ timeout: 10, clock, late: "too late" }, async () => 7)).resolves.toBe(7);
    const end = expect(withDeadline({ timeout: 10, clock, late: "too late" }, () => new Promise(() => {}))).rejects.toMatchObject({ code: "TIMEOUT" });
    await clock.advance(10);
    await end;
  });

  it("does not start the work after a cancel", async () => {
    let started = false;
    const work = async (): Promise<void> => void (started = true);
    await expect(withDeadline({ timeout: 10, signal: AbortSignal.abort("stop"), late: "too late" }, work)).rejects.toMatchObject({ code: "CANCELLED", cause: "stop" });
    expect(started).toBe(false);
  });
});
