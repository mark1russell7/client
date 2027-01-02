/** The tests of the measures of a paired write child and of the spread of its cases. The times are data, so the tests do not depend on the computer. */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { childRecords, pairedChildOrder, type ChildSource } from "@mark1russell7/rigor-bench";
import { caseLevel, heldSlowdown, WRITE_CASES } from "./gate-verdict.js";
import { differenceOf, jobsOf, readChildren, spreadOf, type ChildLine, type ChildRead } from "./gate-spread.js";
import { GATE_BURSTS, PAIRED_BURSTS, pairedBurstsOf, writeUrlOf } from "./write-cases.js";
import { blockLogRatios, blockRecords, timesInOrder } from "./write-blocks.js";

const STEPS = 4;
const order = pairedChildOrder(0, 0, STEPS);

/** This function gives the time of each sample: the cost of its source, times the slowness of the runner at that sample. */
const timesOf = (cost: Readonly<Record<ChildSource, number>>, slowness: (index: number) => number): number[] => order.map(({ source }, index) => cost[source] * slowness(index));
const EQUAL = { base: 100, candidate: 100, copy: 100 };

describe("the block ratio of a paired child", () => {
  it("gives the ratio of the arms when no sample is slow", () => {
    const times = timesOf({ base: 100, candidate: 130, copy: 100 }, () => 1);
    const { candidate, aa } = blockRecords(childRecords("one-10", 0, 0, order, times), order, times);
    expect(candidate.b / candidate.a).toBeCloseTo(1.3, 10);
    expect(aa.b / aa.a).toBeCloseTo(1, 10);
    expect(candidate).toMatchObject({ case: "one-10", round: 0, a: 100 });
  });

  it("is not moved by a slow period that starts in a block, and the ratio of the medians is", () => {
    // The runner is 2 times slower from the third sample of the first block of the candidate pair on
    const first = order.findIndex((step) => step.pair === "candidate");
    for (const start of [first + 1, first + 9, first + 17]) {
      const times = timesOf(EQUAL, (index) => (index >= start && index < start + 14 ? 2 : 1));
      const medians = childRecords("one-10", 0, 0, order, times);
      const blocks = blockRecords(medians, order, times);
      expect(Math.abs(differenceOf(blocks))).toBeLessThanOrEqual(Math.abs(differenceOf(medians)) + 1e-12);
      expect(blocks.candidate.b / blocks.candidate.a).toBeLessThan(1.21);
    }
  });

  it("drops one block with a stall in it", () => {
    const stalled = order.findIndex((step) => step.pair === "candidate" && step.source === "candidate");
    const times = timesOf(EQUAL, (index) => (index === stalled ? 40 : 1));
    const { candidate } = blockRecords(childRecords("one-10", 0, 0, order, times), order, times);
    expect(candidate.b / candidate.a).toBeCloseTo(1, 10);
  });

  it("refuses arms that do not fill their blocks", () => {
    expect(() => blockLogRatios([1, 2], [1])).toThrow(RangeError);
    expect(() => blockLogRatios([1], [1])).toThrow(RangeError);
    expect(() => blockLogRatios([], [])).toThrow(RangeError);
  });

  it("puts the bursts of each source back in the order of the child", () => {
    const times = order.map((_, index) => index + 1);
    const bursts: Record<ChildSource, number[]> = { base: [], candidate: [], copy: [] };
    order.forEach(({ source }, index) => bursts[source].push(times[index]!));
    expect(timesInOrder(order, bursts)).toEqual(times);
    expect(() => timesInOrder(order, { ...bursts, copy: [] })).toThrow(/fewer bursts/);
    expect(() => timesInOrder(order, { ...bursts, copy: [...bursts.copy, 1] })).toThrow(/the order has/);
  });
});

describe("the counts of the bursts of the paired children", () => {
  it("reads the count of each named case, and gives the count of the gate for the others", () => {
    const bursts = pairedBurstsOf("one-10=8,one-100=4");
    expect(["one-10", "one-100", "part-1", "one-1"].map(bursts)).toEqual([8, 4, 16, PAIRED_BURSTS]);
  });

  it("gives each write case of the gate the count of the runs behind its limit", () => {
    expect(WRITE_CASES.map(pairedBurstsOf())).toEqual([48, 16, 16]);
    expect(Object.keys(GATE_BURSTS)).toEqual(WRITE_CASES);
  });

  it("sends the write children to the MongoDB of the writes, or to the one MongoDB of the run", () => {
    expect(writeUrlOf({ MONGO_WRITE_URL: "mongodb://writes", MONGO_TEST_URL: "mongodb://reads" })).toBe("mongodb://writes");
    expect(writeUrlOf({ MONGO_WRITE_URL: "", MONGO_TEST_URL: "mongodb://reads" })).toBe("mongodb://reads");
    expect(() => writeUrlOf({})).toThrow(RangeError);
  });

  it("starts the MongoDB of the writes with its files in memory in the job of the gate", () => {
    const action = readFileSync(join(import.meta.dirname, "..", "..", "..", ".github", "actions", "store-gate-job", "action.yml"), "utf8");
    expect(action).toMatch(/memory-files:\n {4}description: .+\n {4}default: writes\n/);
    expect(action).toMatch(/if: inputs\.memory-files == 'writes'\n +uses: \.\/\.github\/actions\/start-mongo\n +with:\n +name: mongo-writes\n +port: "27018"\n +memory-files: "1"/);
    expect(action).toContain("MONGO_WRITE_URL: ${{ inputs.memory-files == 'writes' && 'mongodb://localhost:27018/");
  });

  it("refuses an odd count, a text that is no count and an unknown case", () => {
    for (const text of ["one-10=7", "one-10=0", "one-10", "one-10=x", "one-10=4=4", "all=8"]) expect(() => pairedBurstsOf(text)).toThrow(RangeError);
  });
});

/** This function gives the lines of one child with equal bursts, and one ratio of the candidate. */
function linesOf(round: number, ratio: number): ChildLine[] {
  const line = (arm: string, count: number, ms: number): ChildLine => ({
    job: "1", arm, case: "one-10", round, burstMs: 0, medianBurstMs: 0, writesPerSecond: 0, p95Ms: 0, failures: 0, errors: {},
    // The warm burst is slow, and the read drops it
    burstTimesMs: [900, ...Array.from({ length: count }, () => ms)],
  });
  return [line("before", 4 * STEPS, 100), line("after", 2 * STEPS, 100 * ratio), line("copy", 2 * STEPS, 100)];
}

describe("the read of the stored children", () => {
  it("gives the records of each child, with no warm burst, and cuts a child to its first steps", () => {
    for (const measure of ["medians", "blocks"] as const) {
      const [child] = readChildren("r", "1", "cpu", linesOf(3, 1.2), measure);
      expect(differenceOf(child!.records)).toBeCloseTo(Math.log(1.2), 10);
      expect(child!.records.candidate).toMatchObject({ round: 3, a: 100 });
      expect(readChildren("r", "1", "cpu", linesOf(3, 1.2), measure, 1)).toHaveLength(1);
    }
  });

  it("gives no record for a run from the time before the paired children", () => {
    expect(readChildren("r", "1", "cpu", linesOf(0, 1).filter((line) => line.arm !== "copy"), "blocks")).toEqual([]);
  });
});

/** This function gives one child with a stated log difference. */
const childOf = (run: string, job: string, cpu: string, difference: number): ChildRead => ({
  run, job, cpu, case: "one-10",
  records: { candidate: { case: "one-10", round: 0, first: "a", a: 100, b: 100 * Math.exp(difference) }, aa: { case: "one-10", round: 0, first: "a", a: 100, b: 100 } },
});

describe("the spread of a case", () => {
  it("gives the share of the CPU model, of the job and of the inside of a job", () => {
    const byModel = spreadOf([childOf("r", "1", "x", 0), childOf("r", "1", "x", 0), childOf("r", "2", "y", 1), childOf("r", "2", "y", 1)]);
    expect([byModel.model, byModel.job, byModel.inside]).toEqual([1, 0, 0]);
    const byJob = spreadOf([childOf("r", "1", "x", 0), childOf("r", "1", "x", 0), childOf("r", "2", "x", 1), childOf("r", "2", "x", 1)]);
    expect([byJob.model, byJob.job, byJob.inside]).toEqual([0, 1, 0]);
    const inside = spreadOf([childOf("r", "1", "x", 0), childOf("r", "1", "x", 1), childOf("r", "2", "x", 0), childOf("r", "2", "x", 1)]);
    expect([inside.model, inside.job, inside.inside]).toEqual([0, 0, 1]);
  });

  it("keeps the count and the size of the slow children, and the share of the tail", () => {
    const children = [...Array.from({ length: 19 }, () => childOf("r", "1", "x", 0)), childOf("r", "1", "x", Math.log(3))];
    const spread = spreadOf(children);
    expect(spread).toMatchObject({ children: 20, slow: 1, tail: 1, bodySd: 0 });
    expect(spread.slowest).toBeCloseTo(3, 10);
  });

  it("joins the rounds of two runs of a job, and the slowdown that the gate holds is near its limit with no noise", () => {
    const runs = ["r1", "r2"].flatMap((run) => ["1", "2"].flatMap((job) => Array.from({ length: 12 }, () => childOf(run, job, "x", 0))));
    const jobs = jobsOf(runs);
    expect(jobs.map((job) => job.candidate.map((row) => row.round))).toEqual([Array.from({ length: 24 }, (_, i) => i), Array.from({ length: 24 }, (_, i) => i)]);
    expect(heldSlowdown(jobs, "one-10", { "one-10": 1.1 }, caseLevel())).toBeCloseTo(1.1, 2);
  });
});
