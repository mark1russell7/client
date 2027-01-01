import { describe, expect, it } from "vitest";
import { awakeOf } from "./partition-awake-rule.js";
import { AA_ARM, HEAD_ARM, PARTITION_GATE_CASES, type PairJob } from "./partition-pairs.js";
import { SLOW_CPU, realJob } from "./partition-fixture.js";
import type { PartitionLimitsFile } from "./partition-limits.js";

const now = new Date("2026-12-28T04:00:00Z");
/** This function gives one nightly job of each case, some days before now. */
const night = (days: number, change: Parameters<typeof realJob>[0] = {}): PairJob[] =>
  PARTITION_GATE_CASES.map((name) => realJob({ case: name, ...change, job: { at: new Date(now.getTime() - days * 86_400_000).toISOString(), source: "same source" } }));
const slow = { cpu: SLOW_CPU };
const awake = (jobs: readonly PairJob[], limits: PartitionLimitsFile | null = null): boolean[] => awakeOf(jobs, limits, now).map((read) => read.awake);

describe("awakeOf", () => {
  it("is awake with one read in the last 7 days", () => {
    expect(awake([...night(6), ...[5, 4, 3, 2, 1, 0].flatMap((days) => night(days, slow))])).toEqual([true, true]);
  });

  it("sleeps when 7 days gave no read, also with a read from before", () => {
    const week = [8, 7, 6, 5, 4, 3, 2, 1, 0].flatMap((days) => night(days, slow));
    expect(awake(week)).toEqual([false, false]);
    expect(awake([...night(9), ...week])).toEqual([false, false]);
    expect(awakeOf(week, null, now)[0]!.note).toBe("200-p2: 0 of 8 jobs gave a read in the last 7 days. The gate sleeps: no runner gave it a read.");
  });

  it("reads each case alone", () => {
    const week = [8, 4, 0].flatMap((days) => night(days, slow));
    expect(awake([...week, night(1)[1]!])).toEqual([false, true]);
  });

  it("waits while the oldest record is younger than 7 days, and sleeps with no record", () => {
    expect(awake([2, 1, 0].flatMap((days) => night(days, slow)))).toEqual([true, true]);
    expect(awake([])).toEqual([false, false]);
    expect(awake(night(9))).toEqual([false, false]);
  });

  it("does not take a job with too much noise for a read", () => {
    const entry = { limit: 1.25, finds: 1.35, falseBlocks: 0, children: 65 };
    const limits = { cases: { "200-p2": entry, "200-p4": entry } } as unknown as PartitionLimitsFile;
    const noisy = [8, 1].flatMap((days) => night(days, { change: (id, _, count) => (id === AA_ARM ? { p99Ms: count.p99Ms * 2 } : {}) }));
    expect(awake(noisy, limits)).toEqual([false, false]);
  });

  it("tells a block of the newest job of a case, and not of an older job", () => {
    const abort = { change: (id: string) => (id === HEAD_ARM ? { transactionsAborted: 1 } : {}) };
    const blocksOf = (jobs: readonly PairJob[]): boolean[] => awakeOf(jobs, null, now).map((read) => read.blocks);
    expect(blocksOf([...night(1), ...night(0, abort)])).toEqual([true, true]);
    expect(blocksOf([...night(0), ...night(1, abort)])).toEqual([false, false]);
    expect(blocksOf([...night(0, abort).slice(0, 1), ...night(0).slice(1)])).toEqual([true, false]);
    expect(blocksOf([])).toEqual([false, false]);
  });

  it("refuses a record with no time", () => {
    expect(() => awakeOf([realJob({ job: { at: "" } })], null, now)).toThrow(/has no time/);
  });
});
