import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gateRecordOutcome, readGateRecord, type PairedTime } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import { MAX_GROWTH, MIN_JOBS, fanOutGrowth, growthRecordCases, growthRounds, type GrowthJob } from "./fan-out-growth.js";

const SIZES = [1_000, 10_000, 100_000] as const;
const FIVE = ["1", "2", "3", "4", "5"];

/** This function gives one job whose times grow `plain` and `sliced` times for each 10 times more subscribers. */
function job(name: string, growth: { plain: number; sliced: number }, measures: readonly ("block" | "total")[] = ["block", "total"]): GrowthJob {
  const candidate: PairedTime[] = measures.flatMap((measure) =>
    SIZES.flatMap((size, step) =>
      Array.from({ length: 6 }, (_, round) => ({
        case: `${measure}-${size}`,
        round,
        first: round % 2 === 0 ? ("a" as const) : ("b" as const),
        a: 4 * growth.plain ** step * (1 + round / 100),
        b: 4 * growth.sliced ** step * (1 + round / 100),
      })),
    ),
  );
  return { job: name, candidate };
}

describe("the growth gate of the fan-out bench", () => {
  it("passes a growth of 13 times for each 10 times more subscribers", () => {
    const growth = fanOutGrowth(FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 })));
    expect(growth.outcome).toBe("pass");
    expect(growth.reason).toBeUndefined();
    expect(growth.cases).toEqual([]);
    expect(growth.gate?.plain.steps.map((step) => Math.round(step.median))).toEqual([13, 13]);
  });

  it("blocks the cost of n x n: 100 times for each 10 times more subscribers", () => {
    const growth = fanOutGrowth(FIVE.map((name) => job(name, { plain: 100, sliced: 11.5 })));
    expect(growth.outcome).toBe("block");
    expect(growth.reason).toContain("the time of a publish grows too fast: plain 1000 to 10000: 100.0x");
    expect(growth.reason).toContain(`limit ${MAX_GROWTH}x`);
    expect(growth.cases).toEqual(["total-1000", "total-10000", "total-100000"]);
  });

  it("blocks a case total whose child did not end in its time limit, and names the case, the arm and the job", () => {
    const late = (name: string): GrowthJob => {
      const { candidate } = job(name, { plain: 100, sliced: 11.5 });
      return { job: name, candidate: candidate.filter((record) => record.case !== "total-100000"), skipped: [{ arm: "plain", case: "total-100000", reason: "took more than 120000 ms" }] };
    };
    const growth = fanOutGrowth(FIVE.map(late));
    expect(growth.outcome).toBe("block");
    expect(growth.reason).toContain("a publish did not end in time: total-100000 (arm plain, job 1): took more than 120000 ms");
    expect(growth.reason).toContain("(arm plain, job 5)");
    expect(growth.cases).toEqual(["total-100000"]);
  });

  it("blocks a late case total in one job, when the other jobs pass", () => {
    const jobs = FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }));
    const growth = fanOutGrowth([...jobs.slice(0, 4), { ...jobs[4]!, skipped: [{ arm: "sliced", case: "total-100000", reason: "took more than 120000 ms" }] }]);
    expect(growth.outcome).toBe("block");
    expect(growth.reason).toBe("a publish did not end in time: total-100000 (arm sliced, job 5): took more than 120000 ms");
  });

  it("gives no read for a skip of a case total with another reason", () => {
    const jobs = FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }));
    const growth = fanOutGrowth([{ ...jobs[0]!, skipped: [{ arm: "plain", case: "total-10000", reason: "too large" }] }, ...jobs.slice(1)]);
    expect(growth.outcome).toBe("no read");
    expect(growth.reason).toBe("the jobs skipped a case of the gate: total-10000 (arm plain, job 1): too large");
    expect(growth.cases).toEqual(["total-10000"]);
  });

  it("passes when only a case block did not end in time, because the block is a report", () => {
    const jobs = FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }));
    const growth = fanOutGrowth(jobs.map((one) => ({ ...one, skipped: [{ arm: "plain", case: "block-100000", reason: "took more than 120000 ms" }] })));
    expect(growth.outcome).toBe("pass");
  });

  it("gives no read when the jobs fall on both sides of the limit", () => {
    const growth = fanOutGrowth([job("1", { plain: 12, sliced: 11 }), job("2", { plain: 30, sliced: 11 }), job("3", { plain: 13, sliced: 11 }), job("4", { plain: 13, sliced: 11 }), job("5", { plain: 12, sliced: 11 })]);
    expect(growth.outcome).toBe("no read");
    expect(growth.reason).toContain("the interval crosses the limit");
  });

  it("passes the jobs of the run 43672997903, where one job on an Intel Xeon 6975P-C grew 18 times", () => {
    const values = [15.76, 18.05, 14.66, 13.31, 13.76];
    const growth = fanOutGrowth(values.map((plain, index) => job(String(index + 1), { plain, sliced: 13 }, ["total"])));
    expect(MAX_GROWTH).toBe(24);
    expect(growth.outcome).toBe("pass");
  });

  it("gives no read for fewer than 5 jobs, also when each job is within the limit", () => {
    const growth = fanOutGrowth(["1", "2", "3"].map((name) => job(name, { plain: 13, sliced: 11.5 }, ["total"])));
    expect(MIN_JOBS).toBe(5);
    expect(growth.outcome).toBe("no read");
    expect(growth.reason).toBe("the gate needs 5 jobs or more, and the run has 3");
  });

  it("gates the run of a pull request, which times only the case total", () => {
    const growth = fanOutGrowth(FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }, ["total"])));
    expect(growth.outcome).toBe("pass");
    expect(growth.report).toBeUndefined();
  });

  it("gives no read, and does not pass, when the jobs have no case total", () => {
    const growth = fanOutGrowth(FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }, ["block"])));
    expect(growth.outcome).toBe("no read");
    expect(growth.reason).toBe("the jobs time the case total at fewer than 2 sizes");
    expect(growth.report?.plain.outcome).toBe("within");
  });

  it("reads the arm plain from the side a and the arm sliced from the side b", () => {
    const one = job("1", { plain: 13, sliced: 2 }, ["total"]);
    expect(growthRounds([one], "total", "plain").filter((round) => round.size === 10_000)[0]?.value).toBeCloseTo(52);
    expect(growthRounds([one], "total", "sliced").filter((round) => round.size === 10_000)[0]?.value).toBeCloseTo(8);
    expect(growthRounds([one], "block", "plain")).toEqual([]);
  });
});

/** This function runs the command of a gate on the jobs, and gives its exit code and the gate record that it writes. */
function runGate(gate: string, jobs: readonly GrowthJob[]) {
  const folder = mkdtempSync(join(tmpdir(), "gate-record-"));
  try {
    for (const job of jobs) writeFileSync(join(folder, `${job.job}.json`), JSON.stringify(job));
    const records = join(folder, "records");
    const env = { ...process.env, GATE_RECORD_DIR: records, GITHUB_STEP_SUMMARY: "" };
    const { status } = spawnSync(process.execPath, ["--import", "tsx", "bench/fan-out-gate.ts", "--jobs", folder], { cwd: fileURLToPath(new URL("..", import.meta.url)), env });
    return { status, record: readGateRecord(JSON.parse(readFileSync(join(records, `${gate}.json`), "utf8"))) };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

describe("the gate record of the fan-out growth", () => {
  const good = FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }));
  const total = SIZES.map((size) => `total-${size}`);
  const skip = (reason: string): GrowthJob[] => [{ ...good[0]!, skipped: [{ arm: "plain", case: "total-10000", reason }] }, ...good.slice(1)];

  it.each([
    ["a pass", good, "pass"],
    ["a cost of n x n", FIVE.map((name) => job(name, { plain: 100, sliced: 11.5 })), "block"],
    ["a publish that did not end in time", skip("took more than 120000 ms"), "block"],
    ["a skip with another reason", skip("too large"), "no read"],
    ["jobs on both sides of the limit", [12, 30, 13, 13, 12].map((plain, index) => job(String(index + 1), { plain, sliced: 11 })), "no read"],
    ["too few jobs", good.slice(2), "no read"],
    ["no case total", FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }, ["block"])), "no read"],
  ])("has the outcome of the gate for %s", (_name, jobs, outcome) => {
    const growth = fanOutGrowth(jobs);
    const gated = jobs.some(({ candidate }) => candidate.some((record) => record.case.startsWith("total-"))) ? total : [];
    expect([growth.outcome, gateRecordOutcome(growthRecordCases(growth, gated))]).toEqual([outcome, outcome]);
  });

  it.each([
    ["a pass", FIVE.map((name) => job(name, { plain: 13, sliced: 11.5 }, ["total"])), "pass", 0],
    ["a no read", good.slice(2), "no read", 1],
  ])("is written by the command for %s", (_name, jobs, outcome, status) => {
    expect(runGate("fan-out-growth", jobs)).toMatchObject({ status, record: { outcome, enforced: true } });
    // The test starts a program, and a loaded runner starts it slowly
  }, 60_000);

  it("comes with a record of the block budget when the jobs time the case block", () => {
    expect(runGate("fan-out-block", good).record.cases.map((entry) => entry.case)).toEqual(["block-1000", "block-10000", "block-100000"]);
    // The test starts a program, and a loaded runner starts it slowly
  }, 60_000);
});
