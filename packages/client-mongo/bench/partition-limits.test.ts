import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SLOW_CPU, realJob, slower } from "./partition-fixture.js";
import { LIMITS_FORM, PARTITION_BOUNDS, PARTITION_FORM, PARTITION_MEASURE, limitFaults, limitMoves, loadPartitionJobs, partitionGate, type PartitionGateInput, type PartitionLimitsFile } from "./partition-limits.js";
import { HEAD_ARM, PARTITION_GATE_CASES, type PairJob } from "./partition-pairs.js";

const entry = { limit: 1.25, finds: 1.35, falseBlocks: 0.0001, children: 65 };
const limits: PartitionLimitsFile = {
  form: LIMITS_FORM,
  measure: PARTITION_MEASURE,
  rule: "a rule",
  commit: "0123456789abcdef0123456789abcdef01234567",
  date: "2026-12-28",
  runs: ["52369971436"],
  reason: "the first limits",
  cases: { "200-p2": entry, "200-p4": entry },
};
const jobsOf = (change: Parameters<typeof realJob>[0] = {}): PairJob[] => PARTITION_GATE_CASES.map((name) => realJob({ case: name, ...change }));
const slowRunner = realJob({ cpu: SLOW_CPU, job: { file: "slow.json" } });
const boundsOf = (aborts = 0): PairJob[] =>
  PARTITION_BOUNDS.map((writesInFlight) => realJob({ rounds: 3, change: (id) => ({ writesInFlight, transactionsAborted: id === HEAD_ARM ? aborts : 0 }), job: { file: `bound-${writesInFlight}.json` } }));
const gateOf = (change: Partial<PartitionGateInput> = {}) => partitionGate({ limits, jobs: jobsOf(), ...change });

describe("partitionGate", () => {
  it("passes when each case passes", () => {
    expect(gateOf()).toMatchObject({ outcome: "pass", exitCode: 0, faults: [], warnings: [], rerun: [] });
    expect(gateOf({ bounds: boundsOf() })).toMatchObject({ outcome: "pass", exitCode: 0 });
  });

  it("is red for a slower store", () => {
    const gate = gateOf({ jobs: jobsOf({ change: slower(1.4) }) });
    expect(gate).toMatchObject({ outcome: "block", exitCode: 1 });
  });

  it("is not red for the disk of the runner, warns, counts it and names the case for one more runner", () => {
    const gate = gateOf({ jobs: [slowRunner, jobsOf()[1]!] });
    expect(gate).toMatchObject({ outcome: "no read", exitCode: 0, faults: [], rerun: ["200-p2"] });
    expect(gate.warnings).toEqual([expect.stringContaining("no read: the disk of this runner")]);
    expect(gate.text).toContain("1 of 2 jobs gave no read because of their runner.");
  });

  it("takes the read of the second runner, for a pass and for a block", () => {
    expect(gateOf({ jobs: [slowRunner, ...jobsOf()] })).toMatchObject({ outcome: "pass", exitCode: 0, rerun: [], warnings: [expect.any(String)] });
    expect(gateOf({ jobs: [slowRunner, ...jobsOf({ change: slower(1.4) })] })).toMatchObject({ outcome: "block", exitCode: 1 });
  });

  it("is red with one sentence and the command when the file of the limits is absent", () => {
    const gate = gateOf({ limits: null });
    expect(gate).toMatchObject({ outcome: "no read", exitCode: 2, rerun: [] });
    expect(gate.faults).toHaveLength(1);
    expect(gate.faults[0]).toMatch(/^The file bench\/partition-limits\.json is not there.* node --import tsx bench\/partition-candidates\.ts .*--freeze.*\.$/);
    expect(gateOf({ limits: null, jobs: jobsOf({ change: () => ({ transactionsAborted: 1 }) }) }).exitCode).toBe(1);
  });

  it("is red for a fault of the gate: a missing job, a missing bound and a job with no base commit", () => {
    expect(gateOf({ jobs: jobsOf().slice(0, 1) })).toMatchObject({ exitCode: 2, faults: ["The gate has no job of 200-p4 at 8 writes in flight."] });
    expect(gateOf({ bounds: boundsOf().slice(0, 1) })).toMatchObject({ exitCode: 2, faults: ["The gate has no job of 200-p2 at 16 writes in flight."] });
    const same = jobsOf({ job: { source: "same source" } });
    expect(gateOf({ jobs: same })).toMatchObject({ exitCode: 2, outcome: "no read" });
  });

  it("blocks an abort at another bound", () => {
    expect(gateOf({ bounds: boundsOf(1) })).toMatchObject({ outcome: "block", exitCode: 1 });
  });
});

describe("the file of the limits", () => {
  it("has a fault for another measure, for a case with no limit and for a limit that cannot decide", () => {
    expect(limitFaults(limits)).toEqual([]);
    expect(limitFaults({ ...limits, measure: "another" })).toHaveLength(1);
    expect(limitFaults({ ...limits, cases: { "200-p2": entry } })).toEqual(["the case 200-p4 has no limit"]);
    expect(limitFaults({ ...limits, cases: { ...limits.cases, "200-p2": { ...entry, limit: 1 } } })).toHaveLength(1);
    expect(limitFaults({ ...limits, reason: " ", runs: [] })).toHaveLength(2);
    expect(gateOf({ limits: { ...limits, measure: "another" } }).exitCode).toBe(2);
  });

  it("goes down for free, and needs a new reason to go up", () => {
    const at = (limit: number, reason = limits.reason): PartitionLimitsFile => ({ ...limits, reason, cases: { ...limits.cases, "200-p2": { ...entry, limit } } });
    expect(limitMoves(limits, at(1.2))).toEqual({ changes: ["200-p2: from 1.25 to 1.2"], refused: [] });
    expect(limitMoves(limits, at(1.3)).refused).toHaveLength(1);
    expect(limitMoves(limits, at(1.3, "a wider noise in 60 jobs")).refused).toEqual([]);
  });

  it("needs a new reason for a larger slowdown that the gate finds, also with the same limit", () => {
    const at = (finds: number, reason = limits.reason): PartitionLimitsFile => ({ ...limits, reason, cases: { ...limits.cases, "200-p2": { ...entry, finds } } });
    expect(limitMoves(limits, at(1.3))).toEqual({ changes: ["200-p2: the smallest slowdown that the gate finds from 1.35 to 1.3"], refused: [] });
    expect(limitMoves(limits, at(3)).refused).toEqual(["200-p2: the smallest slowdown that the gate finds goes up from 1.35 to 3 with no new reason"]);
    expect(limitMoves(limits, at(3, "a wider noise in 60 jobs")).refused).toEqual([]);
  });
});

// Each test starts up to three programs in sequence, and a loaded computer starts them slowly
describe("the programs of the gate", { timeout: 60_000 }, () => {
  let folder: string;
  beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "partition-gate-"))));
  afterEach(() => rmSync(folder, { recursive: true, force: true }));
  const bench = fileURLToPath(new URL(".", import.meta.url));
  const write = (name: string, jobs: readonly PairJob[]): string => {
    mkdirSync(join(folder, name));
    jobs.forEach((job, index) => writeFileSync(join(folder, name, `job-${index}.json`), JSON.stringify({ form: PARTITION_FORM, case: job.case, at: job.at, source: job.source, env: { cpu: job.cpu }, rounds: job.rounds })));
    return join(folder, name);
  };
  const start = (script: string, args: readonly string[]) => spawnSync(process.execPath, ["--import", "tsx", join(bench, script), ...args], { cwd: join(bench, ".."), encoding: "utf8" });

  it("reads the jobs of a folder, and keeps a job of the old form apart", () => {
    const jobs = write("run", jobsOf());
    writeFileSync(join(jobs, "report.json"), "{}");
    writeFileSync(join(jobs, "old.json"), JSON.stringify({ env: { cpu: "x" } }));
    writeFileSync(join(jobs, "old.json.counts.jsonl"), "");
    const { jobs: read, old } = loadPartitionJobs([jobs]);
    expect(read.map((job) => [job.case, job.rounds.length])).toEqual([["200-p2", 12], ["200-p4", 12]]);
    expect(old).toEqual([join(jobs, "old.json")]);
  });

  it("refuses a folder with no job, also beside a folder that has one, and an absent folder", () => {
    const full = write("full", jobsOf());
    const empty = write("empty", []);
    expect(() => loadPartitionJobs([full, empty])).toThrow(`the folder ${empty} has no job of the gate row`);
    expect(() => loadPartitionJobs([join(folder, "absent")])).toThrow(/has no job of the gate row/);
    const report = start("partition-candidates.ts", ["--jobs", empty, "--out", join(folder, "candidates.json")]);
    expect(report.status).not.toBe(0);
    expect(report.stderr).toContain("has no job of the gate row");
  });

  it("gives the exit code, the warning and the cases for one more runner", () => {
    writeFileSync(join(folder, "limits.json"), JSON.stringify(limits));
    const args = (jobs: string, file = "limits.json"): string[] => ["--jobs", jobs, "--out", join(folder, "gate.json"), "--limits", join(folder, file), "--rerun", join(folder, "output")];
    const slow = start("partition-gate.ts", args(write("slow", [slowRunner, jobsOf()[1]!])));
    expect([slow.status, slow.stdout.match(/^::warning title=.*the disk of this runner/m) !== null]).toEqual([0, true]);
    expect(readFileSync(join(folder, "output"), "utf8")).toBe('rerun=["200-p2"]\n');
    expect(start("partition-gate.ts", args(write("slower", jobsOf({ change: slower(1.4) })))).status).toBe(1);
    const absent = start("partition-gate.ts", args(join(folder, "slow"), "absent.json"));
    expect([absent.status, absent.stdout.includes("The file bench/partition-limits.json is not there")]).toEqual([2, true]);
  });

  it("gives the exit code of a fault, and not of a block, for a folder with no job", () => {
    writeFileSync(join(folder, "limits.json"), JSON.stringify(limits));
    const gate = start("partition-gate.ts", ["--jobs", write("empty", []), "--out", join(folder, "gate.json"), "--limits", join(folder, "limits.json")]);
    expect([gate.status, gate.stdout.includes("has no job of the gate row")]).toEqual([2, true]);
    expect(JSON.parse(readFileSync(join(folder, "gate.json"), "utf8"))).toMatchObject({ outcome: "no read", exitCode: 2 });
  });

  it("fails the watch for a block of the newest job", () => {
    const at = new Date().toISOString();
    const watch = (name: string, change: Parameters<typeof jobsOf>[0]) => start("partition-awake.ts", ["--jobs", write(name, jobsOf({ ...change, job: { at, source: "same source" } }))]);
    expect(watch("good", {}).status).toBe(0);
    const blocked = watch("abort", { change: (id) => (id === HEAD_ARM ? { transactionsAborted: 1 } : {}) });
    expect([blocked.status, blocked.stdout.includes("::error title=The store of main blocks::200-p2")]).toEqual([1, true]);
  });

  it("checks a file of limits against the file before it", () => {
    const save = (name: string, file: PartitionLimitsFile): string => (writeFileSync(join(folder, name), JSON.stringify(file)), join(folder, name));
    const before = save("before.json", limits);
    const looser = save("looser.json", { ...limits, cases: { ...limits.cases, "200-p4": { ...entry, limit: 1.3 } } });
    expect(start("partition-limits-check.ts", ["--before", before, "--limits", before]).status).toBe(0);
    expect(start("partition-limits-check.ts", ["--before", before, "--limits", looser]).status).toBe(1);
  });
});
