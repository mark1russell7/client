/** The tests of the cases and the ratios of the slow partition bench. The times are data, so the tests do not depend on the computer. */

import { describe, expect, it } from "vitest";
import { checkSlowInputs, NEW_CASES, parseSlowCase, parseTimedCase, PARTITIONS, PROBES, SLOW_CASES, SLOW_MS, slowRatios, slowStages, START_SLOW_MS, TIMED_CASES } from "./slow-cases.js";
import { SLOW_RUN_MS } from "../src/storage/pass-slots.js";

describe("the cases of the slow partition bench", () => {
  it("reads the slow partitions of each case, and leaves a normal partition for each change", () => {
    expect(SLOW_CASES.map(parseSlowCase)).toEqual([0, 1, 32, 100]);
    for (const id of SLOW_CASES) expect(parseSlowCase(id) + PROBES).toBeLessThanOrEqual(PARTITIONS);
  });

  it("reads the cases with partitions that become slow after the start", () => {
    expect(NEW_CASES.map(parseTimedCase)).toEqual([{ slow: 32, isNew: true }, { slow: 100, isNew: true }]);
    expect(SLOW_CASES.map((id) => parseTimedCase(id).isNew)).toEqual([false, false, false, false]);
    expect(TIMED_CASES).toEqual([...SLOW_CASES, ...NEW_CASES]);
    for (const id of ["new-", "new-1", "new-slow-32"]) expect(() => parseTimedCase(id)).toThrow(RangeError);
  });

  it("refuses the inputs with which a job loses its cases, for example the default inputs of the workflow", () => {
    expect(() => checkSlowInputs(1, 240)).not.toThrow();
    expect(() => checkSlowInputs(3, 240)).toThrow("needs rounds 1");
    for (const cap of [90, Number.NaN]) expect(() => checkSlowInputs(1, cap)).toThrow("needs cap_seconds 240 or more");
  });

  it("refuses a case that the bench does not have", () => {
    for (const id of ["slow-", "slow-2", "slow-1.5", "fast-1", ""]) expect(() => parseSlowCase(id)).toThrow(RangeError);
  });

  it("holds a pass on the server, for one document", () => {
    expect(slowStages(SLOW_MS)[0]).toEqual({ $limit: 1 });
    expect(JSON.stringify(slowStages(SLOW_MS))).toContain(`sleep(${SLOW_MS})`);
    // The start must teach the materializer the slow views, and its views run one at a time
    expect(START_SLOW_MS).toBeGreaterThan(SLOW_RUN_MS);
    expect(START_SLOW_MS * 100).toBeLessThanOrEqual(150_000);
  });
});

describe("slowRatios", () => {
  const row = (id: string, probeMs: number[], probesLost = 0) => ({ case: id, probeMs, probesLost, capMs: 10_000 });

  it("gives the 95th percentile of each case over the case with no slow partition", () => {
    const ratios = slowRatios([row("slow-0", [100, 100]), row("slow-1", [100, 100]), row("slow-32", [300]), row("slow-32", [300]), row("slow-100", [500, 500])]);
    expect(ratios).toEqual([{ case: "slow-1", ratio: 1 }, { case: "slow-32", ratio: 3 }, { case: "slow-100", ratio: 5 }, { case: "new-32", ratio: null }, { case: "new-100", ratio: null }]);
  });

  it("counts a lost change with the cap, so it does not leave the figures", () => {
    expect(slowRatios([row("slow-0", [100]), row("slow-1", [100], 1)])[0]?.ratio).toBeGreaterThan(90);
  });

  it("gives no ratio for a case with no changes", () => {
    expect(slowRatios([row("slow-0", [100])]).map(({ ratio }) => ratio)).toEqual([null, null, null, null, null]);
    expect(slowRatios([row("slow-1", [100])])[0]).toEqual({ case: "slow-1", ratio: null });
  });
});
