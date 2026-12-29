import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clockPlan, floorOf, scoresOf, type Plan } from "./mutation-nights.ts";

describe("the clock of a mutation run", () => {
  const file = (lines: Plan["files"][string]["lines"]) => ({ mutants: 2, runs: 2, static: 0, netMs: 9_000, limitMs: 1, lines });
  const plan: Plan = { files: { "src/a.ts": file([[1, 1, 0, 4_000], [2, 1, 0, 5_000]]), "src/b.ts": file([[7, 2, 1, 9_000]]) }, tests: [], dryRun: { tests: 3, netMs: 50 } };
  const event = (at: number, name: string, line?: number): string => JSON.stringify(line === undefined ? { event: name, at } : { event: "mutant", at, file: name, line });

  it("gives each line the time from the end of the mutant before it, so the sum is the time of the run", () => {
    const partial = [event(0, "start"), event(1_000, "plan"), event(1_300, "src/a.ts", 2), event(1_350, "src/b.ts", 7), event(2_000, "src/b.ts", 7), event(2_010, "done"), ""].join("\n");
    const { files, dryRun } = clockPlan(plan, partial);
    assert.deepEqual(files["src/a.ts"]!.lines, [[1, 1, 0, 0], [2, 1, 0, 300]]);
    assert.deepEqual(files["src/b.ts"]!.lines, [[7, 2, 1, 700]]);
    assert.equal(files["src/a.ts"]!.netMs + files["src/b.ts"]!.netMs, 1_000);
    assert.deepEqual(dryRun, plan.dryRun);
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
      "2026-12-28T14:17:40.1Z access: 95.00 % (171 of 180, 9 survived, 24 tests), gate 91 %: FAIL: no selection reads 2 test files",
      "2026-12-28T14:17:40.1Z compiler.core: 60.00 % (6 of 10, 4 survived), no gate: pass",
      "2026-12-28T14:17:40.1Z datastore: 84.99 % (1 of 2, 1 survived), gate 80 %: FAIL: the parts datastore.rows fail, so the sum of the parts has no meaning",
    ].join("\n");
    assert.deepEqual([...scoresOf(log)], [["cli-kit", 49.36], ["access", 95]]);
  });
});
