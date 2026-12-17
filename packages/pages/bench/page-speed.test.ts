/**
 * The tests of the speed gate of the pages: the seeded page, and the verdict on made-up records. The records show that the
 * gate blocks a cost of n x n and a call that is slower at each size. No test here reads a clock.
 */

import { describe, expect, it } from "vitest";
import { readPage } from "@mark1russell7/render-page";
import { memoryStore, pageOf, testHost } from "../test/pages.js";
import { benchPage, PAGE_CASES, parseCase, SIZES } from "./page-cases.js";
import { BUDGET_MS, MIN_JOBS, pageSpeed, type PageJob } from "./page-speed.js";

/** This function gives the jobs of a run whose calls have the cost `ms(blocks)`, with a spread of 4 percent. */
const jobsOf = (ms: (blocks: number) => number, count = MIN_JOBS): PageJob[] =>
  Array.from({ length: count }, (_, job) => ({
    job: String(job + 1),
    env: { cpu: "made-up" },
    skipped: [],
    records: PAGE_CASES.flatMap((id) =>
      Array.from({ length: 6 }, (_, index) => {
        const round = job * 6 + index;
        const value = ms(parseCase(id).blocks);
        return { case: id, round, first: round % 2 === 0 ? "a" : "b", a: value * (1 + (round % 5) / 100), b: value * (1 + ((round + 2) % 5) / 100) } as PageJob["records"][number];
      }),
    ),
  }));

const linear = (blocks: number): number => 0.2 + blocks * 0.04;

describe("the speed gate of the pages", () => {
  it("passes a linear cost in the budget", () => {
    expect(pageSpeed(jobsOf(linear))).toMatchObject({ outcome: "pass", reason: undefined });
  });

  it("blocks a cost of n x n that is in the budget", () => {
    const speed = pageSpeed(jobsOf((blocks) => (blocks * blocks) / 1_000));
    expect(speed).toMatchObject({ outcome: "block", budget: { outcome: "within" } });
    expect(speed.reason).toMatch(/pages\.read grows 100\.0x .* pages\.draw grows 100\.0x/);
  });

  it("blocks a call that is slower at each size, with no change of the growth", () => {
    const speed = pageSpeed(jobsOf((blocks) => linear(blocks) * 10));
    expect(speed).toMatchObject({ outcome: "block", growth: { read: { outcome: "within" }, draw: { outcome: "within" } } });
    expect(speed.reason).toContain(`budget of ${BUDGET_MS} ms`);
  });

  it("blocks a child over its time limit, and gives no pass for too little data", () => {
    const [first, ...others] = jobsOf(linear);
    const skipped = (reason: string): PageJob[] => [{ ...first!, skipped: [{ case: "draw-50", reason }] }, ...others];
    expect(pageSpeed(skipped("took more than 60000 ms")).outcome).toBe("block");
    expect(pageSpeed(skipped("no build")).outcome).toBe("no read");
    expect(pageSpeed(others).outcome).toBe("no read");
    expect(pageSpeed([{ ...first!, records: first!.records.filter((record) => record.case !== "read-5") }, ...others])).toMatchObject({ outcome: "no read", reason: "a job has no record of a case: read-5 (job 1)" });
  });

  it("gives no pass when two children of the same build are too different", () => {
    const jobs = jobsOf(linear).map((job) => ({ ...job, records: job.records.map((record) => ({ ...record, b: record.b * 3 })) }));
    expect(pageSpeed(jobs)).toMatchObject({ outcome: "no read", budget: { outcome: "cannot decide" } });
  });
});

describe("the seeded page of the speed gate", () => {
  it("is valid, is the same for each call, and draws each block that the reader can read", async () => {
    for (const blocks of SIZES) {
      const page = pageOf("garden", "garden", benchPage(blocks));
      expect(readPage(page).tag).toBe("ok");
      expect(benchPage(blocks)).toEqual(page.value);
      const host = testHost({ store: memoryStore(page) });
      const drawn = await host.call("pages.draw", { id: "garden" }, "ana");
      const kinds = drawn.plans.map((plan: { kind: string }) => plan.kind);
      expect([kinds.length, kinds.filter((kind: string) => kind === "draw").length]).toEqual([blocks, (blocks * 4) / 5]);
      const read = await host.call("pages.read", { id: "garden" }, "ana");
      expect([Object.keys(read.page.value.bindings).length, read.page.value.actions.length]).toEqual([(blocks * 3) / 5, blocks]);
    }
  });

  it("refuses an unknown case", () => {
    expect(() => parseCase("read-7")).toThrow("no case read-7");
  });
});
