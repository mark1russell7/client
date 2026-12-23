/**
 * The tests of the speed gate of the typed changes: the made-up catalog, and the verdict on made-up records. The records
 * show that the gate blocks a cost of n x n and a call that is slower at each size. No test here reads a clock.
 */

import { describe, expect, it } from "vitest";
import { applyChanges, checkCatalog, diffCatalogs } from "../src/catalog/index.js";
import { benchCatalog, benchChanges, CHANGE_CASES, CHANGES, parseCase, SIZES } from "./change-cases.js";
import { BUDGET_MS, changeSpeed, type ChangeJob } from "./change-speed.js";
import { MIN_JOBS } from "./runs.js";

/** This function gives the jobs of a run whose calls have the cost `ms(columns)`, with a spread of 4 percent. */
const jobsOf = (ms: (columns: number) => number): ChangeJob[] =>
  Array.from({ length: MIN_JOBS }, (_, job) => ({
    job: String(job + 1),
    env: { cpu: "made-up", node: "24.0.0" },
    skipped: [],
    records: CHANGE_CASES.flatMap((id) =>
      Array.from({ length: 6 }, (_, index) => {
        const round = job * 6 + index;
        const value = ms(parseCase(id).columns);
        return { case: id, round, first: round % 2 === 0 ? "a" : "b", a: value * (1 + (round % 5) / 100), b: value * (1 + ((round + 2) % 5) / 100) } as ChangeJob["records"][number];
      }),
    ),
  }));
const linear = (columns: number): number => 1 + columns / 10;

describe("the speed gate of the typed changes", () => {
  it("passes a linear cost in the budget", () => {
    expect(changeSpeed(jobsOf(linear))).toMatchObject({ outcome: "pass", reasons: [] });
  });

  it("blocks a cost of n x n that is in the budget", () => {
    const speed = changeSpeed(jobsOf((columns) => (columns * columns) / 10_000));
    expect(speed).toMatchObject({ outcome: "block", budget: { outcome: "within" } });
    expect(speed.reasons).toEqual([expect.stringMatching(/^apply grows 100\.0x/), expect.stringMatching(/^diff grows 100\.0x/)]);
  });

  it("blocks a call that is slower at each size, with no change of the growth", () => {
    const speed = changeSpeed(jobsOf((columns) => linear(columns) * 20));
    expect(speed).toMatchObject({ outcome: "block", growth: { apply: { outcome: "within" }, diff: { outcome: "within" } } });
    expect(speed.reasons).toEqual([expect.stringContaining(`budget of ${BUDGET_MS} ms`)]);
  });

  it("blocks a child over its time limit, and gives no pass for too little data or too much noise", () => {
    const [first, ...others] = jobsOf(linear);
    const skipped = (reason: string): ChangeJob[] => [{ ...first!, skipped: [{ case: "diff-1000", reason }] }, ...others];
    expect(changeSpeed(skipped("took more than 90000 ms")).outcome).toBe("block");
    expect(changeSpeed(skipped("no build")).outcome).toBe("no read");
    expect(changeSpeed(others).outcome).toBe("no read");
    expect(changeSpeed([{ ...first!, records: first!.records.filter((record) => record.case !== "diff-100") }, ...others])).toEqual({ outcome: "no read", reasons: ["no record of diff-100 (job 1)"] });
    const noisy = jobsOf(linear).map((job) => ({ ...job, records: job.records.map((record) => ({ ...record, b: record.b * 3 })) }));
    expect(changeSpeed(noisy)).toMatchObject({ outcome: "no read", budget: { outcome: "cannot decide" } });
  });
});

describe("the made-up catalog of the speed gate", () => {
  it.each(SIZES)("of %i columns is good, and the diff gives typed changes for the 20 changes", (columns) => {
    const before = benchCatalog(columns);
    expect([before.columns.length, checkCatalog(before).problems]).toEqual([columns, []]);
    const applied = applyChanges(before, benchChanges());
    if (applied.tag === "err") throw new Error(JSON.stringify(applied.error));
    const changes = diffCatalogs(before, applied.value);
    expect(changes).toHaveLength(CHANGES);
    expect(changes.filter(({ op }) => op === "set-records")).toEqual([]);
  });

  it("refuses an unknown case", () => {
    expect(() => parseCase("diff-7")).toThrow("no case diff-7");
  });
});
