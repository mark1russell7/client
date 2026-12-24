/**
 * The tests of the speed gate and of the capacity laws: the verdict on made-up records, and the seeded cases. The records
 * show that the gate blocks a cost of n x n, and an edit that makes the catalog. No test here reads a clock.
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { lawValue } from "@mark1russell7/capacity";
import { gateRecordOutcome, readGateRecord } from "@mark1russell7/rigor-bench";
import { getIn } from "@mark1russell7/workflow";
import { invokePath, outputValue } from "@procedures/client";
import { benchHost, benchInput, benchWorkflow, CASES, OPERATIONS, parseCase, SIZES, type BenchOperation } from "./speed-cases.js";
import { BUDGET_MS, lawOf, MIN_JOBS, speedRecordCases, speedVerdict, type SpeedJob } from "./speed.js";

type Cost = (operation: BenchOperation, jobs: number) => number;

/** This function gives the jobs of a run whose calls have the cost `ms`, with a spread of 4 percent. */
const runOf = (ms: Cost, count = MIN_JOBS): SpeedJob[] =>
  Array.from({ length: count }, (_, job) => ({
    job: String(job + 1),
    env: { cpu: "made-up", node: "24.0.0" },
    skipped: [],
    records: CASES.flatMap((id) =>
      Array.from({ length: 6 }, (_, index) => {
        const round = job * 6 + index;
        const { operation, jobs } = parseCase(id);
        const a = ms(operation, jobs) * (1 + (round % 5) / 100);
        const b = ms(operation, jobs) * (1 + ((round + 2) % 5) / 100);
        return { case: id, round, first: round % 2 === 0 ? "a" : "b", a, b, fields: { a: { extra: { cpuMs: a } }, b: { extra: { cpuMs: b } } } } as SpeedJob["records"][number];
      }),
    ),
  }));

const linear: Cost = (_operation, jobs) => 0.1 + jobs * 0.004;

describe("the speed gate of the workflow procedures", () => {
  it("passes a linear cost in the budgets", () => {
    expect(speedVerdict(runOf(linear))).toMatchObject({ outcome: "pass", reason: undefined });
  });

  it("blocks a cost of n x n that is in the budget", () => {
    const speed = speedVerdict(runOf((operation, jobs) => (operation === "check" ? (jobs * jobs) / 4_000 : linear(operation, jobs))));
    expect(speed).toMatchObject({ outcome: "block", readings: { check: { budget: { outcome: "within" } } } });
    expect(speed.reason).toMatch(/workflow\.check grows 100\.0x/);
  });

  it("blocks an edit that makes the catalog, with no change of the growth", () => {
    // A call that makes the catalog of the registry takes about 19 ms more at each size
    const speed = speedVerdict(runOf((operation, jobs) => (operation === "renameJob" ? 19 + linear(operation, jobs) : linear(operation, jobs))));
    expect(speed).toMatchObject({ outcome: "block", readings: { renameJob: { growth: { outcome: "within" } } } });
    expect(speed.reason).toContain(`workflow.renameJob, budget of ${BUDGET_MS.renameJob} ms`);
  });

  it("blocks a child over its time limit, and gives no pass for too little data", () => {
    const [first, ...others] = runOf(linear);
    const skipped = (reason: string): SpeedJob[] => [{ ...first!, skipped: [{ case: "check-200", reason }] }, ...others];
    expect(speedVerdict(skipped("took more than 60000 ms")).outcome).toBe("block");
    expect(speedVerdict(skipped("no build")).outcome).toBe("no read");
    expect(speedVerdict(others).outcome).toBe("no read");
    expect(speedVerdict([{ ...first!, records: first!.records.filter((record) => record.case !== "check-20") }, ...others])).toMatchObject({ outcome: "no read", reason: "a job has no record of a case: check-20 (job 1)" });
  });
});

/** This function runs the command of a gate on the jobs, and gives its exit code and the gate record that it writes. */
function runGate(gate: string, jobs: readonly SpeedJob[]) {
  const folder = mkdtempSync(join(tmpdir(), "gate-record-"));
  try {
    for (const job of jobs) writeFileSync(join(folder, `${job.job}.json`), JSON.stringify(job));
    const records = join(folder, "records");
    const env = { ...process.env, GATE_RECORD_DIR: records, GITHUB_STEP_SUMMARY: "" };
    const { status } = spawnSync(process.execPath, ["--import", "tsx", "bench/speed-gate.ts", "--jobs", folder], { cwd: fileURLToPath(new URL("..", import.meta.url)), env });
    return { status, record: readGateRecord(JSON.parse(readFileSync(join(records, `${gate}.json`), "utf8"))) };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

describe("the gate record of the workflow procedures", () => {
  const [first, ...others] = runOf(linear);
  const late = [{ ...first!, skipped: [{ case: "check-200", reason: "took more than 60000 ms" }] }, ...others];

  it.each([
    ["a pass", runOf(linear), "pass"],
    ["a growth of n x n", runOf((operation, jobs) => (operation === "check" ? (jobs * jobs) / 4_000 : linear(operation, jobs))), "block"],
    ["an edit over its budget", runOf((operation, jobs) => (operation === "renameJob" ? 19 : 0) + linear(operation, jobs)), "block"],
    ["a child over its time limit", late, "block"],
    ["too few jobs", others, "no read"],
  ])("has the outcome of the gate for %s", (_name, jobs, outcome) => {
    const speed = speedVerdict(jobs);
    expect([speed.outcome, gateRecordOutcome(speedRecordCases(speed))]).toEqual([outcome, outcome]);
  });

  it.each([
    ["a pass", runOf(linear), "pass", 0],
    ["a no read", others, "no read", 1],
  ])("is written by the command for %s", (_name, jobs, outcome, status) => {
    expect(runGate("workflow-speed", jobs)).toMatchObject({ status, record: { outcome, enforced: true } });
    // The command also fits the three laws with their bootstraps, as the test of the laws does
  }, 60_000);
});

describe("the capacity laws of one call", () => {
  const run = { url: "https://localhost/test", commit: "0".repeat(40), date: "2026-01-01T00:00:00Z" };

  it("gives a law that readLaw takes for each procedure, with an interval at 200 jobs", () => {
    for (const operation of OPERATIONS) {
      const made = lawOf(operation, runOf(linear), run);
      if ("problems" in made) throw new Error(made.problems.join(" "));
      expect(made.law.id).toMatch(/^client\/workflow\.[a-z-]+\/cpu$/);
      const at = lawValue(made.law, { jobs: 200 });
      if (at.tag !== "ok") throw new Error(JSON.stringify(at.error));
      expect(at.value.value).toBeGreaterThan(0.8);
      expect(at.value.value).toBeLessThan(1);
      expect(at.value.interval.low).toBeLessThanOrEqual(at.value.value);
      expect(at.value.interval.high).toBeGreaterThanOrEqual(at.value.value);
    }
    // Three fits with their bootstraps take some seconds, and more with coverage or on a loaded runner
  }, 60_000);

  it("refuses a record with no CPU time", () => {
    const jobs = runOf(linear).map((job) => ({ ...job, records: job.records.map(({ fields: _fields, ...record }) => record) }));
    expect(() => lawOf("check", jobs, run)).toThrow("gave no cpuMs");
  });
});

describe("the seeded cases", () => {
  it("gives the same workflow with the count of jobs of the case, in chains of 5", () => {
    for (const jobs of SIZES) {
      const doc = benchWorkflow(jobs);
      const ids = Object.keys(getIn(doc, ["value", "jobs"]) as object);
      expect(ids).toHaveLength(jobs);
      expect(ids.filter((id) => getIn(doc, ["value", "jobs", id, "value", "needs"]) === undefined)).toHaveLength(jobs / 5);
      expect(benchWorkflow(jobs)).toEqual(doc);
    }
  });

  it("gives a call that each procedure takes", async () => {
    const doc = benchWorkflow(20);
    for (const operation of OPERATIONS) {
      const answer = await outputValue(await invokePath(["workflow", operation], benchInput(operation, doc), { registry: benchHost(operation) }));
      expect(answer, operation).toMatchObject({ ok: true });
    }
  });

  it("makes the catalog for the edit only in the flip test", async () => {
    const input = benchInput("renameJob", benchWorkflow(20));
    for (const eager of [false, true]) {
      const registry = benchHost("renameJob", eager);
      const reads = vi.spyOn(registry, "getAll");
      await invokePath(["workflow", "renameJob"], input, { registry });
      expect(reads.mock.calls.length > 0, `eager ${eager}`).toBe(eager);
    }
  });

  it("refuses an unknown case", () => {
    expect(() => parseCase("check-7")).toThrow("no case check-7");
  });
});
