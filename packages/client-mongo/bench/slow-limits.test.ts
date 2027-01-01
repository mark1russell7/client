/** The tests of the limits of the slow partition bench. The reports are data, so the tests do not depend on the computer. */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { readSlowLimits, slowLimits, slowReads, slowVerdict, type SlowReport } from "./slow-limits.js";

const STAMP = { commit: "0123456789abcdef", date: "2026-12-28" };

const ratios = (one: number | null, some: number | null, many: number | null) => [{ case: "slow-1", ratio: one }, { case: "slow-32", ratio: some }, { case: "slow-100", ratio: many }, { case: "new-32", ratio: some }, { case: "new-100", ratio: many }];

/** One run with two jobs. The tree with no slow places waits for whole slow passes. */
const report = (run: string, after: number, before = 20): SlowReport => ({
  run,
  overQuiet: [
    { job: "1", arm: "after", ratios: ratios(1, after, after) },
    { job: "2", arm: "after", ratios: ratios(after, 1, after) },
    { job: "1", arm: "before", ratios: ratios(1, before, before) },
    { job: "2", arm: "before", ratios: ratios(1, before, before) },
  ],
});

const FIVE = [1.1, 1.2, 1.15, 1.05, 1.1].map((after, index) => report(`run-${index}`, after));

describe("the limits of the slow partition bench", () => {
  it("reads the worst job of a run, and gives no read when a job has no ratio", () => {
    expect(slowReads(FIVE[1]!, "after").map((read) => [read.case, read.value])).toEqual([["slow-1", 1.2], ["slow-32", 1.2], ["slow-100", 1.2], ["new-32", 1.2], ["new-100", 1.2]]);
    const lost: SlowReport = { run: "lost", overQuiet: [...FIVE[0]!.overQuiet, { job: "3", arm: "after", ratios: ratios(1, null, 1) }] };
    expect(slowReads(lost, "after").map((read) => read.case)).toEqual(["slow-1", "slow-100", "new-100"]);
  });

  it("makes no limit from fewer than five runs, and counts two reports of one run as a fault", () => {
    expect(() => slowLimits(FIVE.slice(1), STAMP)).toThrow("too-few, 4 runs");
    expect(() => slowLimits([...FIVE.slice(1), FIVE[1]!], STAMP)).toThrow("its own run id");
  });

  it("refuses a limit that the tree with no slow places does not break in each run", () => {
    expect(() => slowLimits([...FIVE.slice(1), report("weak", 1.1, 1.2)], STAMP)).toThrow("does not see the fault");
  });

  it("passes a run within the limits, fails the tree with no slow places, and has no pass for a missing case", () => {
    const limits = slowLimits(FIVE, STAMP);
    expect(slowVerdict(limits, report("next", 1.12))).toMatchObject({ exitCode: 0, missing: [] });
    expect(slowVerdict(limits, report("fault", 20)).exitCode).toBe(1);
    expect(slowVerdict(limits, { run: "empty", overQuiet: [] })).toEqual({ exitCode: 2, reads: [], missing: ["slow-1", "slow-32", "slow-100", "new-32", "new-100"] });
  });

  it("reads the frozen file again, gives nothing with no file, and refuses a limit that its runs do not give", () => {
    const folder = mkdtempSync(join(tmpdir(), "slow-limits-"));
    try {
      const file = pathToFileURL(join(folder, "limits.json"));
      expect(readSlowLimits(file)).toBeUndefined();
      const limits = slowLimits(FIVE, STAMP);
      writeFileSync(file, JSON.stringify(limits));
      expect(readSlowLimits(file)).toEqual(limits);
      writeFileSync(file, JSON.stringify(limits).replace(/"limit":[\d.]+/, '"limit":99'));
      expect(() => slowVerdict(readSlowLimits(file)!, FIVE[0]!)).toThrow("has faults");
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});
