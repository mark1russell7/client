import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FAST_CPU, SLOW_CPU, realChildren, realJob, slower } from "./partition-fixture.js";
import { AA_ARM, BASE_ARM, DEFAULT_BOUND, DISK_LIMIT_MS, HEAD_ARM, P99_PLAN, PAIR_BOUNDS, boundOf, nextRounds, pairOf, planShareOf, roundState, type PairCount } from "./partition-pairs.js";
import { oldJobs } from "./partition-power.js";

const LIMIT = 1.25;
const onHead = (change: Partial<PairCount>) => (id: string): Partial<PairCount> => (id === HEAD_ARM ? change : {});
const slowSync = { syncsPerSecond: 0, msPerSync: 1.99 };

describe("the limit of the disk", () => {
  const children = oldJobs(new URL("partition-records.json", import.meta.url)).flatMap((job) => job.children.filter(([arm]) => arm === "partition"));

  it("removes no fast child of the 62 jobs, and removes the slow children", () => {
    const fast = children.filter(([, p99Ms]) => p99Ms <= 12);
    const slow = children.filter(([, p99Ms]) => p99Ms > 12);
    expect([children.length, fast.length, slow.length]).toEqual([186, 143, 43]);
    expect(fast.filter(([, , sync]) => sync > DISK_LIMIT_MS)).toEqual([]);
    expect(slow.filter(([, , sync]) => sync > DISK_LIMIT_MS)).toHaveLength(37);
  });
});

describe("pairOf at the default bound", () => {
  it("passes the same store in both arms", () => {
    expect(pairOf(realJob(), LIMIT)).toMatchObject({ outcome: "pass", noRead: null, steady: 12, rounds: 12, aborts: 0, bound: DEFAULT_BOUND });
  });

  it("blocks a head that is slower than its base, and not a runner that is slower for both", () => {
    expect(pairOf(realJob({ change: slower(1.4) }), LIMIT)).toMatchObject({ outcome: "block", noRead: null });
    const both = realJob({ change: (_, __, count) => ({ p99Ms: count.p99Ms * 20 }) });
    expect(pairOf(both, LIMIT).outcome).toBe("pass");
  });

  it("does not depend on the CPU model: the same slowdown blocks on each model with a steady disk", () => {
    for (const cpu of [FAST_CPU, "Intel(R) Xeon(R) 6975P-C"]) {
      expect(pairOf(realJob({ case: "200-p4", cpu }), LIMIT).outcome).toBe("pass");
      expect(pairOf(realJob({ case: "200-p4", cpu, change: slower(1.4) }), LIMIT).outcome).toBe("block");
    }
  });

  it("gives no read on the disk of a slow runner, also when the head looks slow there", () => {
    const read = pairOf(realJob({ cpu: SLOW_CPU, change: slower(3) }), LIMIT);
    expect(read).toMatchObject({ outcome: "no read", noRead: "disk" });
    expect(read.note).toContain("no read: the disk of this runner");
  });

  it("takes the state of the disk from the base only, so a slow sync of the head does not hide a slow head", () => {
    const head = realJob({ change: (id, _, count) => (id === HEAD_ARM ? { p99Ms: count.p99Ms * 3, journal: slowSync } : {}) });
    expect(pairOf(head, LIMIT)).toMatchObject({ outcome: "block", steady: 12 });
    const base = realJob({ change: (id) => (id === AA_ARM ? { journal: slowSync } : {}) });
    expect(pairOf(base, LIMIT)).toMatchObject({ outcome: "no read", noRead: "disk", steady: 0 });
  });

  it("needs a read of the journal: a server with no such counter gives no read", () => {
    expect(pairOf(realJob({ change: () => ({ journal: null }) }), LIMIT)).toMatchObject({ outcome: "no read", noRead: "disk" });
  });

  it("removes the rounds of a slow disk and reads the others", () => {
    const job = realJob({ rounds: 15, change: (id, round) => (round < 3 && id === BASE_ARM ? { journal: slowSync, p99Ms: 900 } : {}) });
    expect(pairOf(job, LIMIT)).toMatchObject({ outcome: "pass", steady: 12, rounds: 15 });
  });

  it("gives no read when the A/A arm differs as much as the limit", () => {
    const noisy = realJob({ change: (id, _, count) => (id === AA_ARM ? { p99Ms: count.p99Ms * 1.6 } : id === HEAD_ARM ? { p99Ms: count.p99Ms * 2 } : {}) });
    expect(pairOf(noisy, LIMIT)).toMatchObject({ outcome: "no read", noRead: "noise" });
  });

  it("gives no read for late drivers of the base, and blocks when most drivers of the head alone are late", () => {
    expect(pairOf(realJob({ change: (id) => (id === BASE_ARM ? { driverHeld: false } : {}) }), LIMIT)).toMatchObject({ outcome: "no read", noRead: "driver" });
    expect(pairOf(realJob({ change: onHead({ driverHeld: false }) }), LIMIT)).toMatchObject({ outcome: "block" });
  });

  it("blocks one abort of the head, also on a slow disk, and not beside a late driver or in the base", () => {
    const abort = (id: string, late = false) => realJob({ cpu: SLOW_CPU, change: (own, round) => (own === id && round === 4 ? { transactionsAborted: 1, driverHeld: !late } : {}) });
    expect(pairOf(abort(HEAD_ARM), LIMIT)).toMatchObject({ outcome: "block", aborts: 1 });
    expect(pairOf(abort(HEAD_ARM, true), LIMIT).outcome).toBe("no read");
    expect(pairOf(abort(BASE_ARM), LIMIT).outcome).toBe("no read");
  });

  it("blocks a failed write of the head when the base has none", () => {
    const failure = (ids: readonly string[]) => realJob({ change: (id, round) => (ids.includes(id) && round === 2 ? { failures: 1 } : {}) });
    expect(pairOf(failure([HEAD_ARM]), LIMIT).outcome).toBe("block");
    expect(pairOf(failure([HEAD_ARM, BASE_ARM]), LIMIT).outcome).toBe("pass");
  });

  it("blocks a head that fails the absolute reading, also when its base fails it too", () => {
    expect(pairOf(realJob({ change: () => ({ p99Ms: 1_200 }) }), LIMIT)).toMatchObject({ outcome: "block", note: expect.stringContaining("absolute reading") });
  });

  it("reads the other rules with no limit, and says that the limit is absent", () => {
    expect(pairOf(realJob({ change: slower(3) }), null)).toMatchObject({ outcome: "pass", note: expect.stringContaining("the limit is absent") });
  });
});

describe("pairOf at the other bounds", () => {
  const at = (writesInFlight: number, share = 1) => realJob({ rounds: 3, change: (id, _, count) => ({ writesInFlight, ...(id === HEAD_ARM ? { writesPerSecond: count.writesPerSecond * share } : {}) }) });

  it("reads the aborts and the share of the plan with no limit of the p99", () => {
    for (const bound of [PAIR_BOUNDS.least, PAIR_BOUNDS.most]) expect(pairOf(at(bound), LIMIT)).toMatchObject({ outcome: "pass", bound, ratio: null, steady: 3 });
  });

  it("blocks the loss of the store with no bound: 639 against 917 writes a second", () => {
    expect(pairOf(at(16, 639 / 917), LIMIT)).toMatchObject({ outcome: "block", aborts: 0 });
  });

  it("turns at the noise floor, which is at least the share of the writes that can be in flight", () => {
    const { floor, headShare, baseShare } = pairOf(at(16), LIMIT);
    expect(floor).toBeGreaterThanOrEqual((16 * 2) / 4000);
    const turn = (baseShare! - floor!) / headShare!;
    expect(pairOf(at(16, turn + 0.0002), LIMIT).outcome).toBe("pass");
    expect(pairOf(at(16, turn - 0.0002), LIMIT).outcome).toBe("block");
  });

  it("gives no read when the base is so noisy that it hides a loss", () => {
    const noisy = realJob({ rounds: 3, change: (id, round, count) => ({ writesInFlight: 2, writesPerSecond: count.writesPerSecond * (id === HEAD_ARM ? 0.97 : 1 - round * 0.04) }) });
    expect(pairOf(noisy, LIMIT)).toMatchObject({ outcome: "no read", noRead: "noise" });
  });

  it("refuses a bound outside 2 to 16", () => {
    for (const bound of [1, 17]) expect(() => pairOf(at(bound), LIMIT)).toThrow(/2 to 16/);
  });
});

describe("nextRounds", () => {
  const slowFor = (rounds: number, slow: number) => realJob({ rounds, change: (_, round) => (round < slow ? { journal: slowSync } : {}) }).rounds;

  it("runs the first try in steps, and ends when 12 rounds count", () => {
    expect([0, 3, 9, 12].map((rounds) => nextRounds(slowFor(rounds, 0), P99_PLAN, 3))).toEqual([3, 3, 3, 0]);
    expect(nextRounds(slowFor(9, 0), P99_PLAN, 5)).toBe(3);
  });

  it("takes a second try when the disk was not steady, and ends it when the rounds that are left are too few", () => {
    expect(nextRounds(slowFor(12, 1), P99_PLAN, 3)).toBe(3);
    expect(nextRounds(slowFor(15, 3), P99_PLAN, 3)).toBe(0);
    // With no steady round in the first try, the second try can still give 12
    expect(nextRounds(slowFor(12, 12), P99_PLAN, 3)).toBe(3);
    expect(nextRounds(slowFor(15, 13), P99_PLAN, 3)).toBe(0);
    expect(nextRounds(slowFor(24, 12), P99_PLAN, 3)).toBe(0);
  });
});

describe("the parts of a child", () => {
  it("compares shares of the plan, because two plans have other counts of arrivals", () => {
    expect(planShareOf({ planned: 3950, writesPerSecond: 3950 / 20 })).toBe(1);
    expect(planShareOf({ planned: 4000, writesPerSecond: 190 })).toBe(0.95);
  });

  it("has the default bound of the store", () => {
    const source = readFileSync(new URL("../src/storage/document-storage.ts", import.meta.url), "utf8");
    expect(/DEFAULT_WRITES_IN_FLIGHT(?:: number)? = (\d+)/.exec(source)?.[1]).toBe(String(DEFAULT_BOUND));
    expect(boundOf({})).toBe(DEFAULT_BOUND);
  });

  it("has a round of a slow disk in the first round of a real job", () => {
    const [first] = realChildren("200-p2", SLOW_CPU);
    expect(roundState({ round: 0, children: [{ id: BASE_ARM, count: first! }] })).toBe("disk");
  });
});
