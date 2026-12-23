// The shards of the coverage check: the plan, and the join that compares the floors as a full run does.
// The run of the tests of the packages is a job of CI.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it, type TestContext } from "node:test";
import { METRICS, raisedFloor, readFloors, type Totals } from "./lib/coverage-floors.ts";
import { countTestFiles, planShards, readShard, shardProblems, unevenShards, weightOf, writeShard, type ShardPackage, type ShardRecord } from "./lib/coverage-shards.ts";
import { root } from "./lib/workspace.ts";

const record = (shard: number, shards: number, folders: readonly string[], seconds = 10): ShardRecord => ({
  schema: "coverage-shard/1",
  shard,
  shards,
  seconds,
  packages: Object.fromEntries(folders.map((folder): [string, ShardPackage] => [folder, { seconds, state: "measured" }])),
});

describe("the plan of the shards", () => {
  const folders = Object.keys(readFloors(root));
  const weights = new Map(folders.map((folder) => [folder, weightOf(folder, countTestFiles(join(root, "packages", folder)))]));

  it("puts each package of the repository in one shard", () => {
    assert.deepEqual(planShards(weights, 3).flat().sort(), [...folders].sort());
  });

  it("gives the three shards of CI almost the same weight", () => {
    const sums = planShards(weights, 3).map((shard) => shard.reduce((sum, folder) => sum + (weights.get(folder) ?? 0), 0));
    assert.ok(Math.max(...sums) < Math.min(...sums) * 1.1, `the weights are ${sums.join(", ")}`);
  });

  it("is the same for each order of the packages", () => {
    assert.deepEqual(planShards(new Map([...weights].reverse()), 3), planShards(weights, 3));
  });

  it("counts the test files of a package and not those of its dependencies", (t) => {
    const dir = folderOf(t);
    for (const path of ["src", "node_modules/a", "dist"]) {
      mkdirSync(join(dir, path), { recursive: true });
      writeFileSync(join(dir, path, "a.test.ts"), "");
    }
    writeFileSync(join(dir, "src", "b.test.tsx"), "");
    writeFileSync(join(dir, "src", "c.ts"), "");
    assert.equal(countTestFiles(dir), 2);
  });
});

describe("readShard", () => {
  it("reads the number and the count, and refuses each other text", () => {
    assert.deepEqual(readShard("2/3"), { shard: 2, shards: 3 });
    for (const value of ["0/3", "4/3", "2", "2/", "a/b", "1/3/3"]) assert.equal(readShard(value), undefined, value);
  });
});

describe("shardProblems", () => {
  it("gives nothing for one full run", () => {
    assert.deepEqual(shardProblems([record(1, 2, ["a"]), record(2, 2, ["b", "c"])], ["a", "b", "c"]), []);
  });

  it("names a shard with no record and each package that nothing measured", () => {
    const problems = shardProblems([record(1, 2, ["a"])], ["a", "b"]);
    assert.equal(problems.length, 2);
    assert.match(problems[0], /Shard 2 of 2 has 0 records/);
    assert.match(problems[1], /^b: 0 shards/);
  });

  it("fails with no shard at all", () => {
    assert.match(shardProblems([], ["a"])[0], /No shard has a record/);
  });

  it("names a shard with two records, a package in two shards and an unknown package", () => {
    assert.match(shardProblems([record(1, 1, ["a"]), record(1, 1, ["b"])], ["a", "b"]).join("\n"), /Shard 1 of 1 has 2 records/);
    assert.match(shardProblems([record(1, 2, ["a"]), record(2, 2, ["a"])], ["a"]).join("\n"), /^a: 2 shards/);
    assert.match(shardProblems([record(1, 1, ["a", "old"])], ["a"]).join("\n"), /^old: a shard measured/);
  });

  it("names shards with different counts", () => {
    assert.match(shardProblems([record(1, 2, ["a"]), record(2, 3, ["b"])], ["a", "b"]).join("\n"), /do not agree on their count: 2, 3/);
  });
});

describe("unevenShards", () => {
  it("names the slowest package when one shard is much slower", () => {
    assert.match(unevenShards([record(1, 2, ["a"], 200), record(2, 2, ["b"], 100)]) ?? "", /Shard 1 took 200 s.*The slowest package is a/);
  });

  it("gives nothing for shards of near times and for a short run", () => {
    assert.equal(unevenShards([record(1, 2, ["a"], 200), record(2, 2, ["b"], 150)]), undefined);
    assert.equal(unevenShards([record(1, 2, ["a"], 50), record(2, 2, ["b"], 10)]), undefined);
  });
});

/** This function makes a temporary folder that the end of the test removes. */
function folderOf(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "coverage-shards-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe("node scripts/coverage.ts --join", () => {
  const floors = readFloors(root);
  const folders = ["access", "files"];

  /** This function writes one shard for each package, with totals at the floor or as given. */
  function shardsOf(dir: string, change: Readonly<Record<string, Partial<Totals>>> = {}): void {
    folders.forEach((folder, index) => {
      const reports = join(dir, `shard-${index + 1}`);
      writeShard(reports, record(index + 1, folders.length, [folder]));
      mkdirSync(join(reports, folder));
      const totals = { ...floors[folder], ...change[folder] };
      writeFileSync(join(reports, folder, "coverage-summary.json"), JSON.stringify({ total: Object.fromEntries(METRICS.map((metric) => [metric, { pct: totals[metric] }])) }));
    });
  }

  const start = (...args: string[]) => spawnSync(process.execPath, ["scripts/coverage.ts", "--packages", folders.join(","), ...args], { cwd: root, encoding: "utf8" });

  it("passes when each package is at its floor, and writes the same raised floors as a full run", (t) => {
    const dir = folderOf(t);
    shardsOf(join(dir, "in"), { access: { lines: 100 } });
    const { status, stderr } = start("--join", join(dir, "in"), "--out", join(dir, "floors"), "--reports", join(dir, "reports"));
    assert.equal(status, 0, stderr);
    assert.deepEqual(readFloors(join(dir, "floors")).access, raisedFloor(floors.access, { ...floors.access, lines: 100 }));
    for (const folder of folders) assert.ok(existsSync(join(dir, "reports", folder, "coverage-summary.json")), folder);
  });

  it("fails when a value is below its floor", (t) => {
    const dir = folderOf(t);
    shardsOf(dir, { files: { branches: floors.files.branches - 0.1 } });
    const { status, stderr } = start("--join", dir);
    assert.equal(status, 1);
    assert.match(stderr, /files: branches .* is below the floor/);
  });

  it("fails when a shard is missing", (t) => {
    const dir = folderOf(t);
    shardsOf(dir);
    rmSync(join(dir, "shard-2"), { recursive: true });
    const { status, stderr } = start("--join", dir);
    assert.equal(status, 1);
    assert.match(stderr, /Shard 2 of 2 has 0 records/);
  });

  it("fails when the reports of a measured package are missing", (t) => {
    const dir = folderOf(t);
    shardsOf(dir);
    rmSync(join(dir, "shard-2", "files"), { recursive: true });
    const { status, stderr } = start("--join", dir);
    assert.equal(status, 1);
    assert.match(stderr, /files: .*coverage-summary\.json is missing/);
  });

  it("fails when the tests of a package failed in its shard", (t) => {
    const dir = folderOf(t);
    shardsOf(dir);
    writeShard(join(dir, "shard-1"), { ...record(1, 2, []), packages: { access: { seconds: 1, state: "failed", error: "the tests failed (exit 1)" } } });
    const { status, stderr } = start("--join", dir);
    assert.equal(status, 1);
    assert.match(stderr, /access: the tests failed/);
  });

  it("refuses a shard of a wrong form, and a shard that writes floors", () => {
    assert.match(start("--shard", "4/3", "--reports", "x").stderr, /--shard takes <number>\/<count>/);
    assert.match(start("--shard", "1/3", "--reports", "x", "--update").stderr, /only a full run compares or writes floors/);
    assert.match(start("--shard", "1/3").stderr, /--shard needs --reports/);
  });
});
