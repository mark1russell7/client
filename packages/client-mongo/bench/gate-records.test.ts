/** The tests of the limits of the speed gate of the store, from the kept records of the CI runs behind them. */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { JobRecords } from "@mark1russell7/rigor-bench";
import { gateReads, limitOf, limitsOf, packRun, unpackRuns, type GateRecords } from "./gate-records.js";
import { heldSlowdown, READ_CASES, shortOfLastLook, storeGate, WRITE_CASES, type GateLimit } from "./gate-verdict.js";

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(name, import.meta.url), "utf8")) as T;
const gate = read<GateLimit>("./gate-limit.json");
const records = read<GateRecords>("./gate-records.json");
const runs = gateReads(records);
const CASES = [...READ_CASES, ...WRITE_CASES];
const INPUT = { limits: gate.limits, reportOnly: gate.reportOnly, failures: 0, attempt: 1 };
const slower = (jobs: readonly JobRecords[], name: string, factor: number): JobRecords[] => jobs.map((job) => ({ ...job, candidate: job.candidate.map((row) => (row.case === name ? { ...row, b: row.b * factor } : row)) }));

describe("the limits of the gate", () => {
  it("come from 5 runs or more that reach the last look, and each run is named", () => {
    expect(runs.length).toBeGreaterThanOrEqual(5);
    for (const jobs of runs) expect(shortOfLastLook(jobs)).toEqual([]);
    const named = [...records.reads, ...records.writes].map(({ run }) => run.split(" ")[0]);
    expect([...new Set(named)]).toEqual(gate.runs);
  });

  it("are the formula over the records, for each case of the gate", () => {
    const limits = limitsOf(runs, gate.reportOnly);
    for (const name of CASES) expect(Math.abs(gate.limits[name]! - limits[name]!.limit), name).toBeLessThan(0.0002);
  });

  it("gate each case at a slowdown of 1.25", () => {
    expect(gate.reportOnly).toEqual([]);
    expect(CASES.map((name) => gate.slowdowns[name])).toEqual(CASES.map(() => 1.25));
  });

  it("pass each run of one source", () => {
    expect(runs.map((jobs) => storeGate(jobs, INPUT).outcome)).toEqual(runs.map(() => "pass"));
  });

  it.each(CASES)("block %s in each run when it is slower by its stated slowdown", (name) => {
    for (const jobs of runs) expect(storeGate(slower(jobs, name, gate.slowdowns[name]!), INPUT).verdict.blocks).toEqual([name]);
    expect(Math.max(...runs.map((jobs) => heldSlowdown(jobs, name, gate.limits)))).toBeLessThan(gate.slowdowns[name]!);
  });
});

describe("the packed records", () => {
  it("give back the ratios and the order of each round, also when the copy of the base has a different order", () => {
    const rows = (first: "a" | "b", ratio: number) => [1, 0].map((round) => ({ case: "one-1", round, first: round === 0 ? first : first === "a" ? ("b" as const) : ("a" as const), a: 200, b: 200 * (ratio + round / 10) }));
    const packed = packRun("r", [{ job: "1", candidate: rows("a", 1.2), aa: rows("b", 1) }], ["one-1"]);
    expect(packed.jobs["1"]?.["one-1"]).toEqual({ first: "ab", aaFirst: "ba", candidate: [1.2, 1.3], aa: [1, 1.1] });
    expect(unpackRuns(packed)[0]).toEqual({
      job: "1",
      candidate: [{ case: "one-1", round: 0, first: "a", a: 1, b: 1.2 }, { case: "one-1", round: 1, first: "b", a: 1, b: 1.3 }],
      aa: [{ case: "one-1", round: 0, first: "b", a: 1, b: 1 }, { case: "one-1", round: 1, first: "a", a: 1, b: 1.1 }],
    });
  });

  it("refuse reads and writes with different counts of runs", () => {
    expect(() => gateReads({ ...records, writes: records.writes.slice(1) })).toThrow(RangeError);
  });

  it("give the worst value plus the spread as the limit", () => {
    expect(limitOf([1.1, 1.05, 1.2])).toMatchObject({ worst: 1.2, least: 1.05, limit: expect.closeTo(1.35, 10) as number });
  });
});
