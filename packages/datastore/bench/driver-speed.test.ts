/**
 * The tests of the speed gate against the drivers: the verdict on made-up records, and the answers of the two arms. The records show that
 * the gate blocks a slow call, and that a gate that does not see its planted delay is no pass. No test here reads a clock.
 */

import { gateRecordOutcome } from "@mark1russell7/rigor-bench";
import { describe, expect, it } from "vitest";
import { openPaths } from "./driver-arms.js";
import { LIMIT_MS, OPERATIONS, PAGE, parseStoreCase, PLANTED, STORE_CASES, type Operation } from "./driver-cases.js";
import { driverRecordCases, MIN_JOBS, storeSpeed, type StoreJob } from "./driver-speed.js";
import { runGate } from "./run-gate.js";

const ROUNDS = 6;

/** This function gives the jobs of a run. `extra` is the extra time of each arm, as a multiple of the limit. */
function jobsOf(extra: { readonly own?: (operation: Operation) => number; readonly again?: number; readonly planted?: number }): StoreJob[] {
  const { own = () => 0.1, again, planted = PLANTED } = extra;
  return Array.from({ length: MIN_JOBS }, (_, job): StoreJob => {
    const pair = (share: (operation: Operation) => number) =>
      STORE_CASES.flatMap((id) =>
        Array.from({ length: ROUNDS }, (_none, index) => {
          const { operation } = parseStoreCase(id);
          const round = job * ROUNDS + index;
          return { case: id, round, first: round % 2 === 0 ? ("a" as const) : ("b" as const), a: 1, b: 1 + share(operation) * LIMIT_MS[id]! * (1 + (round % 5) / 100) };
        }),
      );
    return { job: String(job + 1), env: { cpu: "made-up" }, skipped: [], pairs: { datastore: pair(own), again: pair((operation) => again ?? own(operation)), planted: pair((operation) => own(operation) + planted) } };
  });
}

describe("the speed gate against the drivers", () => {
  it("passes a small extra time, and sees the planted delay", () => {
    const speed = storeSpeed(jobsOf({}));
    expect(speed).toMatchObject({ outcome: "pass", reasons: [] });
    expect(speed.readings.map(({ own, planted }) => [own.outcome, planted.outcome])).toEqual(STORE_CASES.map(() => ["within", "beyond"]));
  });

  it.each(OPERATIONS)("blocks a slow %s on each store", (slow) => {
    const speed = storeSpeed(jobsOf({ own: (operation) => (operation === slow ? PLANTED : 0.1) }));
    expect(speed.outcome).toBe("block");
    expect(speed.reasons).toEqual([expect.stringMatching(`^sqlite-${slow}: `), expect.stringMatching(`^mongo-${slow}: `)]);
  });

  it("gives no pass when it does not see the planted delay", () => {
    const speed = storeSpeed(jobsOf({ planted: 0 }));
    expect(speed.outcome).toBe("no read");
    expect(speed.reasons).toHaveLength(STORE_CASES.length);
    expect(speed.reasons[0]).toContain("did not see the planted delay");
  });

  it("gives no pass for too much noise or too little data, and blocks a child over its time limit", () => {
    expect(storeSpeed(jobsOf({ again: 0.9 })).outcome).toBe("no read");
    const [first, ...others] = jobsOf({});
    expect(storeSpeed(others)).toMatchObject({ outcome: "no read", reasons: [`the gate needs ${MIN_JOBS} jobs or more, and the run has ${MIN_JOBS - 1}`] });
    const absent = { ...first!, pairs: { ...first!.pairs, planted: first!.pairs["planted"]!.filter((record) => record.case !== "mongo-page") } };
    expect(storeSpeed([absent, ...others])).toMatchObject({ outcome: "no read", reasons: ["no record of mongo-page of the arm planted (job 1)"] });
    const skipped = (reason: string): StoreJob[] => [{ ...first!, skipped: [{ case: "sqlite-read", reason }] }, ...others];
    expect(storeSpeed(skipped("took more than 60000 ms")).outcome).toBe("block");
    expect(storeSpeed(skipped("no server")).outcome).toBe("no read");
  });

  it("refuses an unknown case", () => {
    expect(() => parseStoreCase("sqlite-drop")).toThrow("no case sqlite-drop");
  });
});

describe("the gate record of the gate against the drivers", () => {
  const [first, ...others] = jobsOf({});
  const late = [{ ...first!, skipped: [{ case: "sqlite-read", reason: "took more than 60000 ms" }] }, ...others];

  it.each([
    ["a pass", jobsOf({}), "pass"],
    ["a slow page", jobsOf({ own: (operation) => (operation === "page" ? PLANTED : 0.1) }), "block"],
    ["a planted delay that it did not see", jobsOf({ planted: 0 }), "no read"],
    ["too much noise", jobsOf({ again: 0.9 }), "no read"],
    ["a child over its time limit", late, "block"],
    ["too few jobs", others, "no read"],
  ])("has the outcome of the gate for %s", (_name, jobs, outcome) => {
    const speed = storeSpeed(jobs);
    expect([speed.outcome, gateRecordOutcome(driverRecordCases(speed))]).toEqual([outcome, outcome]);
  });

  it.each([
    ["a pass", jobsOf({}), "pass", 0],
    ["a no read", others, "no read", 1],
  ])("is written by the command for %s", (_name, jobs, outcome, status) => {
    expect(runGate("bench/driver-gate.ts", "driver-speed", jobs)).toMatchObject({ status, record: { outcome, enforced: true } });
  });
});

const url = process.env["MONGO_TEST_URL"];
describe.each(["sqlite", "mongo"] as const)("the arms of %s", (store) => {
  it.runIf(store === "sqlite" || (url !== undefined && url !== ""))("give the same answers for the same calls", async () => {
    const answers = [];
    for (const isPlain of [true, false]) {
      const paths = await openPaths(store, isPlain, url);
      const own = [];
      for (let n = 0; n < 40; n++) for (const operation of OPERATIONS) own.push(await paths[operation](n));
      answers.push(own);
      await paths.close();
    }
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[0]!.map((answer) => answer.length)).toEqual(Array.from({ length: 40 }, () => [1, 1, PAGE]).flat());
  });
});
