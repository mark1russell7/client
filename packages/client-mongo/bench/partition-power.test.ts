import { random } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { REAL_PAIRS, SLOW_CPU, realJob, slower } from "./partition-fixture.js";
import { FALSE_BLOCKS, FOUND, blockShare, limitFrom, oldJobs, oldNoise, pairNoise, residuals } from "./partition-power.js";
import { PARTITION_GATE_CASES } from "./partition-pairs.js";

const noise = oldNoise(oldJobs(new URL("partition-records.json", import.meta.url)));
const TRIALS = 2_000;

describe("the noise of the records", () => {
  it("has the children of the rounds that count in the 62 jobs", () => {
    expect(noise).toHaveLength(62);
    expect(noise.reduce((sum, group) => sum + group.p99s.length, 0)).toBe(131);
    expect(PARTITION_GATE_CASES.map((name) => residuals(noise, name).length)).toEqual([65, 63]);
  });

  it("takes the median of the other children as the reference, so no child is its own reference", () => {
    const values = residuals([{ case: "200-p2", p99s: [5, 6, 9] }], "200-p2");
    expect(values.every((value) => value !== 0)).toBe(true);
    expect(values[2]).toBeCloseTo(Math.log(9 / 5.5) / Math.sqrt(1.5), 9);
    expect(residuals([{ case: "200-p2", p99s: [5] }], "200-p2")).toEqual([]);
  });

  it("takes the head of a job only when the two arms have the same source, and no round of a slow disk", () => {
    const sizeOf = (job: ReturnType<typeof realJob>): number => pairNoise([job])[0]!.p99s.length;
    expect(sizeOf(realJob())).toBe(24);
    expect(sizeOf(realJob({ change: slower(3), job: { source: "same source" } }))).toBe(36);
    expect(sizeOf(realJob({ cpu: SLOW_CPU }))).toBe(0);
    expect(sizeOf(realJob({ change: () => ({ writesInFlight: 2 }) }))).toBe(0);
  });
});

// Each limit needs approximately 20 simulations and 1,200 rank tests of 20,000 splits. That is 7 s alone, and more than 60 s in the coverage job
describe("the limit from the noise", { timeout: 240_000 }, () => {
  it("blocks almost no equal stores and finds the slowdown that it names", () => {
    for (const name of PARTITION_GATE_CASES) {
      const limit = limitFrom(noise, name, TRIALS)!;
      const share = (slowdown: number): number => blockShare(residuals(noise, name), limit.limit, slowdown, random(`test/${name}/${slowdown}`), TRIALS);
      expect(limit.falseBlocks).toBeLessThanOrEqual(FALSE_BLOCKS);
      // Another seed has another sample, so the test gives the two shares a small margin
      expect(share(1)).toBeLessThanOrEqual(0.002);
      expect(share(limit.finds)).toBeGreaterThan(FOUND - 0.02);
      expect(limit.finds).toBeLessThanOrEqual(1.35);
    }
  });

  it("blocks almost no equal stores with the noise of each real job alone, also of the job with the most noise", () => {
    for (const job of REAL_PAIRS) {
      const own = residuals(pairNoise([job]), job.case);
      if (own.length > 0) expect(blockShare(own, 1.15, 1, random(job.file), TRIALS)).toBeLessThanOrEqual(0.003);
    }
  });

  it("finds only a larger slowdown with a wider noise, and gives no limit from too few children", () => {
    const wide = noise.map((group) => ({ ...group, p99s: group.p99s.map((value, index) => value * (index % 2 ? 1.2 : 1)) }));
    expect(limitFrom(wide, "200-p2", TRIALS)!.finds).toBeGreaterThan(limitFrom(noise, "200-p2", TRIALS)!.finds);
    expect(limitFrom(noise.slice(0, 10), "200-p2", TRIALS)).toBeNull();
  });
});
