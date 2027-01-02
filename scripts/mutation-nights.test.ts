import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clockPlan, floorOf, scoresOf, withFloors, type Plan } from "./mutation-nights.ts";

describe("the clock of a mutation run", () => {
  const file = (lines: Plan["files"][string]["lines"]) => ({ mutants: 2, runs: 2, static: 0, netMs: 9_000, limitMs: 1, lines });
  const plan: Plan = { files: { "src/a.ts": file([[1, 1, 0, 4_000], [2, 1, 0, 5_000]]), "src/b.ts": file([[7, 2, 1, 9_000]]) }, tests: [], dryRun: { tests: 3, netMs: 50 } };
  const event = (at: number, name: string, line?: number): string => JSON.stringify(line === undefined ? { event: name, at } : { event: "mutant", at, file: name, line });

  it("gives each line the time from the end of the mutant before it, so the sum is the time of the run", () => {
    const partial = [event(0, "start"), event(1_000, "plan"), event(1_300, "src/a.ts", 2), event(1_350, "src/b.ts", 7), event(2_000, "src/b.ts", 7), event(2_010, "done"), ""].join("\n");
    const { files, dryRun } = clockPlan(plan, partial)!;
    assert.deepEqual(files["src/a.ts"]!.lines, [[1, 1, 0, 0], [2, 1, 0, 300]]);
    assert.deepEqual(files["src/b.ts"]!.lines, [[7, 2, 1, 700]]);
    assert.equal(files["src/a.ts"]!.netMs + files["src/b.ts"]!.netMs, 1_000);
    assert.deepEqual(dryRun, plan.dryRun);
  });

  it("gives nothing for a run that stopped, also when the last line is cut", () => {
    const stopped = [event(0, "start"), event(1_000, "plan"), event(1_300, "src/a.ts", 2)].join("\n");
    assert.equal(clockPlan(plan, stopped), undefined);
    assert.equal(clockPlan(plan, `${stopped}\n{"event":"mut`), undefined);
    assert.equal(clockPlan(plan, ""), undefined);
  });
});

describe("the floor of a package", () => {
  it("is the worst of the last five runs minus their spread, rounded down to 0.1", () => {
    // The five runs of the note in packages/client/stryker.config.ts give 87.8
    assert.equal(floorOf([88.41, 88.15, 88.41, 88.36, 88.36]), 87.8);
    assert.equal(floorOf([88.41, 88.15, 88.41, 88.36, 88.36, 12]), 87.8);
    assert.equal(floorOf([80.3, 80.3]), 80.3);
    assert.equal(floorOf([80.3]), undefined);
  });

  it("reads the packages of a gate log, and no part and no sum of a part of the parts", () => {
    const log = [
      "2026-12-28T14:17:40.1Z cli-kit: 49.36 % (1200 of 2431, 1231 survived), gate 47 %: pass",
      "2026-12-28T14:17:40.1Z access: 95.00 % (171 of 180, 9 survived, 24 tests), gate 91 %: FAIL: the test files of access: no selection reads 2 test files, and \"notRead\" does not give their reason",
      "2026-12-28T14:17:40.1Z pages: 60.00 % (6 of 10, 4 survived), gate 70 %: FAIL: the score 60.00 % is under the gate of 70 %",
      "2026-12-28T14:17:40.1Z people: 0.00 % (0 of 0, 0 survived), gate 76 %: FAIL: the report reports/mutation.json does not exist",
      "2026-12-28T14:17:40.1Z copilot: 90.00 % (9 of 10, 1 survived), gate 66 %: FAIL: the read has no score of the parts copilot.run, so the sum does not count their mutants",
      "2026-12-28T14:17:40.1Z shell: 72.00 % (18 of 25, 7 survived), no gate: FAIL: partial: Stryker stopped after 110.0 minutes and tested 25 of 90 mutants.",
      "2026-12-28T14:17:40.1Z compiler.core: 60.00 % (6 of 10, 4 survived), no gate: pass",
      "2026-12-28T14:17:40.1Z datastore: 84.99 % (1 of 2, 1 survived), gate 80 %: FAIL: the parts datastore.rows fail, so the sum of the parts has no meaning",
    ].join("\n");
    assert.deepEqual([...scoresOf(log)], [["cli-kit", 49.36], ["access", 95], ["pages", 60]]);
  });

  it("goes into the lane file only when it is higher than the gate, and the lane then leaves noGate", () => {
    const lane = { costs: "c.json", packages: { one: { dir: "one" }, two: { dir: "two", gate: 90 }, three: { dir: "three", gate: 50 }, four: { dir: "four" } } };
    const gaps = { noGate: { reason: "no scores", lanes: ["one", "four"] } };
    const night = (one: number) => new Map([["one", one], ["two", 80], ["three", 60]]);
    const next = withFloors(lane, gaps, [night(71), night(70), new Map([["four", 99]])]);
    assert.deepEqual(next.lane, { costs: "c.json", packages: { one: { dir: "one", gate: 69 }, two: { dir: "two", gate: 90 }, three: { dir: "three", gate: 60 }, four: { dir: "four" } } });
    // One run gives no floor
    assert.deepEqual(next.gaps, { noGate: { reason: "no scores", lanes: ["four"] } });
  });
});
