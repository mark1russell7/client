// The floors of the coverage check: one file in the folder of each package, and a floor never goes down.
// The coverage run itself is a job of CI.

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { floorName, foldersByName, METRICS, raisedFloor, readFloors, writeFloors } from "./lib/coverage-floors.ts";
import { root } from "./lib/workspace.ts";

describe("the coverage floors of the repository", () => {
  it("have the four metrics as percents, in the folder of a package", () => {
    const floors = Object.entries(readFloors(root));
    assert.ok(floors.length > 0);
    for (const [folder, floor] of floors) {
      assert.ok(existsSync(join(root, "packages", folder, "package.json")), `${floorName(folder)} is not in the folder of a package`);
      assert.deepEqual(Object.keys(floor), [...METRICS], folder);
      for (const metric of METRICS) assert.ok(floor[metric] >= 0 && floor[metric] <= 100, `${folder} ${metric}`);
    }
  });

  it("have no file at the root of the repository", () => {
    assert.equal(existsSync(join(root, "coverage-baseline.json")), false);
  });

  it("find the folder of a package by its npm name", () => {
    assert.equal(foldersByName(root).get("@procedures/sqlite"), "client-sqlite");
  });
});

describe("the files of the floors", () => {
  it("have the paths of the repository below a folder, one file for each package", (t) => {
    const folder = mkdtempSync(join(tmpdir(), "coverage-floors-"));
    t.after(() => rmSync(folder, { recursive: true, force: true }));
    assert.deepEqual(readFloors(folder), {});
    const floors = { b: { lines: 1, statements: 2, functions: 3, branches: 4 }, a: { lines: 100, statements: 100, functions: 100, branches: 100 } };
    writeFloors(folder, floors);
    assert.deepEqual(readFloors(folder), floors);
    assert.deepEqual(JSON.parse(readFileSync(join(folder, floorName("b")), "utf8")), floors.b);
  });
});

describe("raisedFloor", () => {
  const floor = { lines: 90, statements: 90, functions: 90, branches: 90 };

  it("raises each metric to the total, rounded down to one decimal, and lowers none", () => {
    assert.deepEqual(raisedFloor(floor, { lines: 95.59, statements: 89.9, functions: 90.04, branches: 100 }), { lines: 95.5, statements: 90, functions: 90, branches: 100 });
  });

  it("takes the totals of a package with no floor", () => {
    assert.deepEqual(raisedFloor(undefined, { lines: 95.59, statements: 0, functions: 1, branches: 2.22 }), { lines: 95.5, statements: 0, functions: 1, branches: 2.2 });
  });
});
