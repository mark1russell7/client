import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FAST_CPU, realChildren } from "./partition-fixture.js";
import { prepareBase, runPartitionJob, type PartitionJobOptions } from "./partition-job.js";
import { loadPartitionJobs } from "./partition-limits.js";
import { AA_ARM, BASE_ARM, HEAD_ARM, pairOf, type PairCount } from "./partition-pairs.js";

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), "partition-job-"))));
afterEach(() => rmSync(folder, { recursive: true, force: true }));

const LIMITS = { limit: 1.25, finds: 1.35 };
const children = realChildren("200-p2", FAST_CPU);
/** This function runs a job whose children add a real count, with the change of one test for each child by its number. */
const run = async (change: (child: number, arm: string) => Partial<PairCount> | "stall", options: Partial<PartitionJobOptions> = {}): Promise<{ arms: string[]; out: string }> => {
  const arms: string[] = [];
  const out = join(folder, "job-1.json");
  await runPartitionJob({
    job: 1,
    case: "200-p2",
    step: 3,
    capSeconds: 90,
    out,
    source: "base commit",
    bound: 8,
    limits: LIMITS,
    env: { cpu: FAST_CPU, cores: 4, os: "linux", arch: "x64", node: "24" },
    start: async (argv) => {
      const arm = argv[argv.indexOf("--arm") + 1]!;
      const changed = change(arms.length, arm);
      const count = { ...children[arms.length % children.length]!, arm, ...(changed === "stall" ? {} : changed) };
      arms.push(arm);
      // A child over its cap leaves no count and no exit code
      if (changed === "stall") return { stdout: "", stderr: "", code: null, timedOut: true };
      appendFileSync(argv[argv.indexOf("--counts") + 1]!, `${JSON.stringify(count)}\n`);
      return { stdout: `${JSON.stringify({ ms: count.p99Ms })}\n`, stderr: "", code: 0 };
    },
    ...options,
  });
  return { arms, out };
};
const slowSync = { journal: { syncsPerSecond: 0, msPerSync: 2 } };

describe("runPartitionJob", () => {
  it("starts a warm-up of each store, then 12 rounds of three arms, and turns the order", async () => {
    const { arms, out } = await run(() => ({}));
    expect(arms).toHaveLength(2 + 12 * 3);
    const [job] = loadPartitionJobs([folder]).jobs;
    expect(job).toMatchObject({ case: "200-p2", cpu: FAST_CPU, source: "base commit" });
    expect(job!.rounds).toHaveLength(12);
    for (const round of job!.rounds) expect(round.children.map((child) => child.id).sort()).toEqual([HEAD_ARM, BASE_ARM, AA_ARM].sort());
    // Each arm is two times in each place of the first six rounds
    for (const place of [0, 1, 2]) for (const id of [HEAD_ARM, BASE_ARM, AA_ARM]) expect(job!.rounds.slice(0, 6).filter((round) => round.children[place]!.id === id)).toHaveLength(2);
    expect(existsSync(`${out}.counts.jsonl`)).toBe(false);
    expect(pairOf(job!, LIMITS).outcome).toBe("pass");
  });

  it("keeps the slow warm-up children out of the record", async () => {
    await run((child) => (child < 2 ? { ...slowSync, p99Ms: 900 } : {}));
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "pass", rounds: 12, steady: 12 });
  });

  it("takes a second try after a slow disk, and then gives a read", async () => {
    // The children 2 to 10 are the first three rounds
    await run((child) => (child >= 2 && child < 11 ? slowSync : {}));
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "pass", rounds: 15, steady: 12 });
  });

  it("takes 24 rounds when the noise of the first try gives no read", async () => {
    // The head is fast and slow in turn in the first 12 rounds only
    let head = 0;
    await run((child, arm) => (child < 38 && arm === HEAD_ARM ? { p99Ms: head++ % 2 === 0 ? 4 : 12 } : {}));
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ rounds: 24, steady: 24 });
  });

  it("ends the second try when it cannot give a read, and the outcome is the disk of this runner", async () => {
    await run(() => slowSync);
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "no read", noRead: "disk", rounds: 15 });
  });

  it("takes 3 rounds at another bound", async () => {
    await run(() => ({ writesInFlight: 16 }), { bound: 16 });
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "pass", bound: 16, rounds: 3 });
  });

  it("starts a step again after one stalled child, and keeps the rounds before it", async () => {
    // The children 2 to 10 are the first step, and the child 14 is in the second step
    const { arms } = await run((child) => (child === 14 ? "stall" : {}));
    expect(arms).toHaveLength(2 + 12 * 3 + 4);
    const [job] = loadPartitionJobs([folder]).jobs;
    expect(job!.failed).toHaveLength(1);
    expect(job!.rounds.map((round) => round.round)).toEqual([...Array(12).keys()]);
    expect(pairOf(job!, LIMITS)).toMatchObject({ outcome: "pass", rounds: 12, steady: 12 });
  });

  it("keeps an abort of the head from a step that it drops, and blocks", async () => {
    // The children 11 to 19 are the second step. A child of the head aborts there before another child stalls
    let aborted = false;
    await run((child, arm) => {
      if (child >= 11 && arm === HEAD_ARM && !aborted) return (aborted = true), { transactionsAborted: 2 };
      return child === 19 ? "stall" : {};
    });
    const [job] = loadPartitionJobs([folder]).jobs;
    expect(job!.rounds.flatMap((round) => round.children).every((child) => child.count.transactionsAborted === 0)).toBe(true);
    expect(job!.droppedAborts).toBe(2);
    expect(pairOf(job!, LIMITS)).toMatchObject({ outcome: "block", aborts: 2 });
  });

  it("does not count an abort of the base, or beside a late driver, from a step that it drops", async () => {
    await run((child, arm) => (child === 19 ? "stall" : child >= 11 && child < 19 ? { transactionsAborted: 1, driverHeld: arm !== HEAD_ARM } : {}));
    const [job] = loadPartitionJobs([folder]).jobs;
    expect(job!.droppedAborts).toBe(0);
    expect(pairOf(job!, LIMITS)).toMatchObject({ outcome: "pass", aborts: 0 });
  });

  it("gives no read when children of the base stall, and blocks when only children of the head do", async () => {
    await run((child, arm) => (child > 10 && arm === BASE_ARM ? "stall" : {}));
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "no read", noRead: "child", rounds: 3 });
    await run((child, arm) => (child > 10 && arm === HEAD_ARM ? "stall" : {}));
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "block", noRead: null, rounds: 3 });
  });

  it("does not call a bench with no round a fault of the runner", async () => {
    await expect(run(() => "stall")).rejects.toThrow(/took more than/);
    expect(() => loadPartitionJobs([folder])).toThrow(/has no job/);
  });

  it("starts no step after its minutes, and reads the rounds that it has", async () => {
    // Each read of the clock is one step of six minutes later
    const clock = (minutes: number): (() => number) => {
      let time = -minutes * 60_000;
      return () => (time += minutes * 60_000);
    };
    // A noisy job goes on to 24 rounds. Its steps start at 6, 12, 18, 24 and 30 minutes, so it ends with 15 rounds
    let head = 0;
    await run((_, arm) => (arm === HEAD_ARM ? { p99Ms: head++ % 2 === 0 ? 4 : 12 } : {}), { now: clock(6) });
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "no read", noRead: "noise", rounds: 15 });
    await run(() => ({}), { now: clock(12) });
    expect(pairOf(loadPartitionJobs([folder]).jobs[0]!, LIMITS)).toMatchObject({ outcome: "no read", noRead: "time", rounds: 6 });
  });

  it("writes no record when a child gives no count", async () => {
    const start = async () => ({ stdout: '{"ms":1}\n', stderr: "", code: 0 });
    writeFileSync(join(folder, "job-1.json.counts.jsonl"), "");
    await expect(run(() => ({}), { start })).rejects.toThrow();
    expect(() => loadPartitionJobs([folder])).toThrow(/has no job/);
  });
});

describe("prepareBase", () => {
  it("keeps the source of the base commit, and copies the source of the tree when there is none", () => {
    mkdirSync(join(folder, "src"));
    writeFileSync(join(folder, "src", "store.ts"), "head 1");
    expect(prepareBase(folder)).toBe("same source");
    // A second job after a change of the tree takes a new copy, and does not call the old copy a base commit
    writeFileSync(join(folder, "src", "store.ts"), "head 2");
    expect(prepareBase(folder)).toBe("same source");
    expect(readFileSync(join(folder, "base", "src", "store.ts"), "utf8")).toBe("head 2");
    rmSync(join(folder, "base"), { recursive: true });
    mkdirSync(join(folder, "base", "src"), { recursive: true });
    writeFileSync(join(folder, "base", "src", "store.ts"), "base");
    expect(prepareBase(folder)).toBe("base commit");
    expect(readFileSync(join(folder, "base", "src", "store.ts"), "utf8")).toBe("base");
  });
});
