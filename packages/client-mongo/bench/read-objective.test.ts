import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gateRecordOutcome, readGateRecord } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import type { ReadCount } from "./read-cases.js";
import { GAIN_JOBS, limitGainLine, limitGainRows, NO_LIMIT_ARM, OBJECTIVE_ROUND_TRIPS, objectiveLine, objectiveRecordCases, objectiveRows, parseDelay } from "./read-objective.js";

const count = (row: Partial<ReadCount> & Pick<ReadCount, "job" | "arm" | "probeP95Ms" | "otherP95Ms">): ReadCount => ({
  case: "one-1",
  burstMs: 1,
  readsPerSecond: 1,
  commands: 1,
  writes: 0,
  probeMs: 1,
  probeP50Ms: 1,
  otherMs: 1,
  otherP50Ms: 1,
  loopMaxMs: 1,
  connections: 1,
  roundTripMs: 5,
  ...row,
});

describe("objectiveRows", () => {
  it("gives the p95 of the same pool and of another client over the quiet p95 of the same job", () => {
    const rows = objectiveRows([
      // The jobs have different computers, so each child has the quiet time of its own job
      count({ job: "1", arm: "before", probeP95Ms: 5, otherP95Ms: 4 }),
      count({ job: "2", arm: "before", probeP95Ms: 10, otherP95Ms: 8 }),
      count({ job: "1", arm: "after", probeP95Ms: 10, otherP95Ms: 12 }),
      count({ job: "2", arm: "after", probeP95Ms: 20, otherP95Ms: 40 }),
    ]);
    expect(rows).toEqual([{ arm: "after", case: "one-1", roundTripMs: 5, p95Ms: 15, ratio: 3, worst: 4, quiet: 2, quietWorst: 2, otherQuiet: 4, otherQuietWorst: 5, holds: false }]);
    expect(objectiveLine(rows[0]!)).toBe("after one-1: p95 15 ms, 3 round trips (worst 4), same pool 2 x quiet (worst 2), other client 4 x quiet (worst 5), over the objective");
  });

  it("gives no quiet ratio when no job has the arm before", () => {
    const [row] = objectiveRows([count({ job: "1", arm: "after", probeP95Ms: 5, otherP95Ms: 5 })]);
    expect(row).toMatchObject({ ratio: 1, quiet: null, otherQuiet: null, holds: true });
    expect(objectiveLine(row!)).toContain("other client no quiet time");
  });
});

describe("limitGainRows", () => {
  /** This function gives the two arms of a job. The computer of each job has another speed. */
  const job = (name: string, speed: number, gain: number): ReadCount[] => [
    count({ job: name, arm: "after", probeP95Ms: 10 * speed, otherP95Ms: 8 * speed, burstMs: 200 * speed }),
    count({ job: name, arm: NO_LIMIT_ARM, probeP95Ms: 40 * speed, otherP95Ms: 8 * speed * gain, burstMs: 100 * speed }),
  ];

  it("compares the two arms of one job, so the speed of a computer does not count", () => {
    const rows = limitGainRows([...job("1", 1, 2), ...job("2", 9, 3), ...job("3", 2, 4), ...job("4", 1, 5), ...job("5", 1, 6)]);
    expect(rows).toEqual([
      { case: "one-1", jobs: 5, samePool: { median: 4, lowest: 4, highest: 4 }, otherClient: { median: 4, lowest: 2, highest: 6 }, burst: { median: 0.5, lowest: 0.5, highest: 0.5 }, otherVerdict: "helps" },
    ]);
    expect(limitGainLine(rows[0]!)).toBe("gain of the limit one-1, 5 jobs: same pool 4 (4 to 4), other client 4 (2 to 6), burst time 0.5 (0.5 to 0.5), other client helps");
  });

  it("gives a verdict only when each of enough jobs agrees", () => {
    const verdict = (...gains: number[]) => limitGainRows(gains.flatMap((gain, index) => job(String(index), 1, gain)))[0]?.otherVerdict;
    expect(verdict(...Array.from({ length: GAIN_JOBS }, () => 0.5))).toBe("hurts");
    expect(verdict(...Array.from({ length: GAIN_JOBS - 1 }, () => 3))).toBe("no read");
    expect(verdict(3, 3, 3, 3, 0.9)).toBe("no read");
  });

  it("gives no row when no job has both arms", () => {
    expect(limitGainRows([job("1", 1, 2)[0]!, job("2", 1, 2)[1]!])).toEqual([]);
  });
});

describe("objectiveRecordCases", () => {
  const cases = (...counts: ReadCount[]) => objectiveRecordCases(objectiveRows(counts));

  it("gives the p95 of the arm after in round trips, with the objective", () => {
    expect(cases(count({ job: "1", arm: "before", probeP95Ms: 90, otherP95Ms: 4 }), count({ job: "1", arm: "after", probeP95Ms: 5, otherP95Ms: 4 }))).toEqual([
      { case: "one-1", outcome: "within", value: 1, limit: OBJECTIVE_ROUND_TRIPS, unit: "round trips" },
    ]);
  });

  it("gives a block for a case over the objective, and a no read with no row of the arm after", () => {
    expect(gateRecordOutcome(cases(count({ job: "1", arm: "after", probeP95Ms: 50, otherP95Ms: 4 })))).toBe("block");
    expect(gateRecordOutcome(cases(count({ job: "1", arm: "before", probeP95Ms: 5, otherP95Ms: 4 })))).toBe("no read");
  });
});

describe("the gate record of the read-bound objective", () => {
  /** This function runs the report at a delay with one job, and gives its exit code and the gate records that it writes. */
  function runReport(delay: string, rows: readonly ReadCount[]) {
    const folder = mkdtempSync(join(tmpdir(), "gate-record-"));
    try {
      const pairs = ["one-1", "one-10", "many-1", "part-1", "none-1"].flatMap((name) => Array.from({ length: 12 }, (_, round) => ({ case: name, round, first: round % 2 === 0 ? "a" : "b", a: 100, b: 100 + (round % 3) })));
      writeFileSync(join(folder, "1.json"), JSON.stringify({ job: "1", env: { cpu: "made-up" }, candidate: pairs, aa: pairs }));
      writeFileSync(join(folder, "1.jsonl"), rows.map((row) => JSON.stringify(row)).join("\n"));
      const records = mkdtempSync(join(folder, "records-"));
      const env = { ...process.env, GATE_RECORD_DIR: records, GITHUB_STEP_SUMMARY: "" };
      const command = ["--import", "tsx", "bench/read-report.ts", "--jobs", folder, "--out", join(folder, "report.txt"), "--delay", delay];
      const { status } = spawnSync(process.execPath, command, { cwd: fileURLToPath(new URL("..", import.meta.url)), env });
      return { status, records: readdirSync(records).map((name) => readGateRecord(JSON.parse(readFileSync(join(records, name), "utf8")))) };
    } finally {
      rmSync(folder, { recursive: true });
    }
  }
  const before = count({ job: "1", arm: "before", probeP95Ms: 5, otherP95Ms: 4 });
  const after = (probeP95Ms: number): ReadCount => count({ job: "1", arm: "after", probeP95Ms, otherP95Ms: 4 });

  it.each([
    ["a pass", [before, after(5)], "pass", 0],
    ["a block", [before, after(50)], "block", 1],
    ["a no read", [before], "no read", 2],
  ])("is written by the command for %s", (_name, rows, outcome, status) => {
    expect(runReport("20", rows)).toMatchObject({ status, records: [{ gate: "read-bound", outcome, enforced: true }] });
    // The test starts a program, and a loaded runner starts it slowly
  }, 60_000);

  it("is not written at a delay that only reports", () => {
    expect(runReport("0", [before, after(50)])).toEqual({ status: 0, records: [] });
    // The test starts a program, and a loaded runner starts it slowly
  }, 60_000);
});

describe("parseDelay", () => {
  it("reads a whole delay and a delay with a fraction", () => {
    expect(["0", "0.5", "1.6", "20"].map(parseDelay)).toEqual([0, 0.5, 1.6, 20]);
  });

  it("refuses a text that is no delay", () => {
    for (const text of ["", "-1", "1e3", ".5", "1.", "5ms", "1000"]) expect(() => parseDelay(text)).toThrow(RangeError);
  });
});
