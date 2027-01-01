/**
 * The gate of the forms of the places, on a fake clock: the real materializer at 1,000 partitions. Each limit is a time of the
 * fake clock, so it does not depend on the computer. The same limit fails for the forms that do not have the rule.
 */

import { describe, expect, it } from "vitest";
import { SLOW_RUN_MS } from "../src/storage/pass-slots.js";
import { SLOW_CASES, SLOW_MS, parseSlowCase } from "./slow-cases.js";
import { slowClock } from "./slow-clock.js";

/** The debounce and the run of a fast view: the time of a change with no wait for a place. */
const NO_WAIT_MS = 120;

describe("the time of a change in a normal partition, on a fake clock", () => {
  it.each(SLOW_CASES.map(parseSlowCase))("has no wait beside %i partitions with a known slow view", async (slow) => {
    expect(await slowClock({ arm: "limited", kind: "known", slow })).toMatchObject({ p50: NO_WAIT_MS, p95: NO_WAIT_MS, p99: NO_WAIT_MS, worst: NO_WAIT_MS });
  });

  it.each([32, 100])("waits for whole slow passes beside %i slow partitions with one queue, so the gate sees the fault", async (slow) => {
    const { worst } = await slowClock({ arm: "one-queue", kind: "known", slow });
    expect(worst).toBeGreaterThanOrEqual(Math.floor(slow / 32) * SLOW_MS);
  });

  // A pass gives its normal place back after at most two times SLOW_RUN_MS. 100 passes on 32 places need four rounds at most
  it.each([
    [32, 1],
    [100, 3],
  ])("waits at most the rounds of short holds beside %i partitions with many short views", async (slow, rounds) => {
    const limit = NO_WAIT_MS + rounds * 2 * SLOW_RUN_MS;
    expect((await slowClock({ arm: "limited", kind: "many", slow })).worst).toBeLessThanOrEqual(limit);
    expect((await slowClock({ arm: "slow-places", kind: "many", slow })).worst).toBeGreaterThan(limit);
  });

  // 100 passes on 32 places are 3 full rounds. With the limit of a run, a round is SLOW_RUN_MS and not the time of the slow view
  it.each([
    [32, 1],
    [100, 3],
  ])("waits at most the rounds of the limit of a run beside %i partitions that become slow", async (slow, rounds) => {
    const limit = NO_WAIT_MS + rounds * SLOW_RUN_MS;
    expect((await slowClock({ arm: "limited", kind: "new", slow })).worst).toBeLessThanOrEqual(limit);
    expect((await slowClock({ arm: "both", kind: "new", slow })).worst).toBe(NO_WAIT_MS + rounds * SLOW_MS);
  });
});
