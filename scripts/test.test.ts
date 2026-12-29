// The worker budget of the root script `test`: the workers of all the packages are at most the cores.

import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { root } from "./lib/workspace.ts";
import { budgetLine, testArguments, testBudget } from "./test.ts";

describe("testBudget", () => {
  it("gives at most one worker for each core, and at least one", () => {
    for (let cores = 1; cores <= 128; cores++) {
      const { packages, workers } = testBudget(cores);
      assert.ok(packages >= 1 && workers >= 1, `${cores} cores give ${packages} packages and ${workers} workers`);
      assert.ok(packages * workers <= cores, `${cores} cores give ${packages * workers} workers`);
    }
  });

  it("uses each core of a CI runner with 4 cores", () => {
    assert.deepEqual(testBudget(4), { packages: 4, workers: 1 });
    assert.deepEqual(testBudget(16), { packages: 4, workers: 4 });
  });
});

describe("budgetLine", () => {
  it("names the cores and the processor, so the times of two runs compare only on one processor", () => {
    assert.equal(budgetLine(testBudget(4), "1", 4, "AMD EPYC 7763"), "test: 4 packages at a time, 1 workers for each package, 4 cores of AMD EPYC 7763");
  });
});

describe("testArguments", () => {
  it("limits the packages, and gives the other arguments to the test scripts", () => {
    assert.deepEqual(testArguments({ packages: 2, workers: 1 }, ["-t", "a name"]), ["--recursive", "--workspace-concurrency=2", "--no-sort", "run", "test", "-t", "a name"]);
  });
});

describe("the packages", () => {
  it("set no worker count of their own, because it goes past the budget", () => {
    const dir = join(root, "packages");
    const own = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => readdirSync(join(dir, entry.name)).filter((name) => name === "package.json" || name === "vitest.config.ts").map((name) => `${entry.name}/${name}`))
      .filter((file) => /maxWorkers|VITEST_MAX_WORKERS/.test(readFileSync(join(dir, file), "utf8")));
    assert.deepEqual(own, []);
  });
});
