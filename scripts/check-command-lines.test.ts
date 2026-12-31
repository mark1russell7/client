// The tests of the command lines of the scripts, of scripts/lib/command-line.ts and of the check
// scripts/check-command-lines.ts. Start them with: node --test scripts/check-command-lines.test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { isCheckedFile, problemsOf } from "./check-command-lines.ts";
import { commandLineOf } from "./lib/command-line.ts";
import { root } from "./lib/workspace.ts";

const work = mkdtempSync(join(tmpdir(), "command-lines-"));
after(() => rmSync(work, { recursive: true, force: true }));

/** This function starts a script with no PATH, so the script can start no npm, no gh and no git. */
function start(script: string, args: readonly string[]): { status: number | null; stdout: string; stderr: string } {
  const { status, stdout, stderr } = spawnSync(process.execPath, [join(root, script), ...args], { cwd: root, encoding: "utf8", timeout: 60_000, env: { PATH: "" } });
  return { status, stdout, stderr };
}

/** Each script with flags: the arguments before the flags, the flags with a value and the switches. */
const SCRIPTS: Readonly<Record<string, { readonly before?: readonly string[]; readonly values?: readonly string[]; readonly switches?: readonly string[] }>> = {
  "scripts/bench-compare.ts": { before: ["a", "b"], values: ["factor"], switches: ["report-only"] },
  "scripts/bench-paired.ts run": { values: ["base", "head", "base-ref", "head-ref", "sample", "only", "repeats", "warmup", "budget", "out"] },
  "scripts/bench-paired.ts aggregate": { before: ["a"], values: ["budget", "runs", "out"] },
  "scripts/bench-paired-child.ts": { values: ["tree", "input", "warmup", "compile-cache"], switches: ["list"] },
  "scripts/check-flips.ts": { before: ["size"], values: ["out"] },
  "scripts/check-packages.ts": { switches: ["allow-git-deps", "no-install", "keep"] },
  "scripts/compile-cache.ts": { values: ["tree", "ref", "inputs", "repeats", "warmup", "mark", "out"] },
  "scripts/coverage.ts": { values: ["out", "totals", "reports", "packages", "shard", "join"], switches: ["update", "allow-missing"] },
  "scripts/coverage-spread.ts": { before: ["a"], values: ["out"] },
  "scripts/gate-plan.ts": { before: ["HEAD^1", "HEAD"], switches: ["list"] },
  "scripts/mark-call.ts": { values: ["base", "head", "base-ref", "head-ref", "repeats", "profile-repeats", "budget", "out"] },
  "scripts/npm-bootstrap.ts": { values: ["otp", "only", "group", "lock-record"], switches: ["dry-run", "publish", "approve", "trust", "deprecate-old", "lock"] },
  "scripts/release-tags.ts": { values: ["commit", "latest"], switches: ["dry-run"] },
  "scripts/server-request.ts": {
    values: ["tree", "ref", "rounds", "out", "sample", "input", "warmup", "profile", "profile-calls", "profile-warmup", "profile-kind", "profile-out", "profile-file"],
    switches: ["serve"],
  },
  "scripts/setup-profile.ts": { values: ["base", "head", "base-ref", "head-ref", "inputs", "repeats", "head-cache", "out"] },
  "scripts/use-npm-general-packages.ts": { switches: ["dry-run", "force", "no-install"] },
  "scripts/wraps.ts": { before: ["check"], values: ["package"] },
};

describe("the command line of each script", () => {
  for (const [name, { before = [], values = [], switches = [] }] of Object.entries(SCRIPTS)) {
    // The unknown flag is last. So the script reads each known flag first, and it starts no work.
    it(`${name} reads both forms of each flag, and refuses an unknown flag with exit code 2`, () => {
      const [script = "", ...command] = name.split(" ");
      const known = [...values.flatMap((flag) => [`--${flag}`, "1", `--${flag}=1`]), ...switches.map((flag) => `--${flag}`)];
      const result = start(script, [...command, ...before, ...known, "--no-such-flag"]);
      assert.equal(result.status, 2, result.stderr);
      assert.match(result.stderr, /'--no-such-flag'/);
      assert.match(result.stderr, /Usage: node scripts\//);
    });
  }

  it("coverage-spread.ts writes the same floors for the two forms", () => {
    const totals = join(work, "totals", "run-1");
    mkdirSync(totals, { recursive: true });
    writeFileSync(join(totals, "coverage-totals.json"), JSON.stringify({ "@procedures/text": { lines: 90.12, statements: 90, functions: 80, branches: 70 } }));
    const [words, equals] = [join(work, "words"), join(work, "equals")];
    assert.equal(start("scripts/coverage-spread.ts", [join(work, "totals"), "--out", words]).status, 0);
    assert.equal(start("scripts/coverage-spread.ts", [`--out=${equals}`, join(work, "totals")]).status, 0);
    // The script writes the floor of each package into its folder below the output folder
    const floorOf = (out: string): string => readFileSync(join(out, "packages", "text", "coverage-floor.json"), "utf8");
    assert.match(floorOf(words), /90\.1/);
    assert.equal(floorOf(equals), floorOf(words));
  });

  it("bench-compare.ts uses the factor of each form, and refuses a factor that is not a number", () => {
    const folders = ["earlier", "current"].map((name, index) => {
      mkdirSync(join(work, name));
      writeFileSync(join(work, name, "x.json"), JSON.stringify({ mean: 1 + 2 * index }));
      return join(work, name);
    });
    assert.equal(start("scripts/bench-compare.ts", folders).status, 1);
    assert.equal(start("scripts/bench-compare.ts", [...folders, "--factor", "4"]).status, 0);
    assert.equal(start("scripts/bench-compare.ts", [...folders, "--factor=4"]).status, 0);
    assert.equal(start("scripts/bench-compare.ts", ["--factor", "4", ...folders]).status, 0);
    assert.equal(start("scripts/bench-compare.ts", [...folders, "--factor=x"]).status, 2);
  });

  it("wraps.ts looks for the package of each form", () => {
    const [words, equals] = [start("scripts/wraps.ts", ["check", "--package", "no-such-folder"]), start("scripts/wraps.ts", ["check", "--package=no-such-folder"])];
    assert.equal(words.status, 2);
    assert.match(words.stderr, /packages\/no-such-folder: the package does not exist/);
    assert.deepEqual(equals, words);
  });
});

describe("commandLineOf", () => {
  const shape = { values: ["out"], switches: ["dry-run"], positionals: 1 } as const;

  it("reads the values, the switches and the arguments in each order", () => {
    for (const argv of [["a", "--out", "x=1", "--dry-run"], ["--dry-run", "--out=x=1", "a"]]) {
      const line = commandLineOf(argv, shape);
      assert.deepEqual([line.value("out"), line.on("dry-run"), line.positionals], ["x=1", true, ["a"]]);
    }
    const empty = commandLineOf([], shape);
    assert.deepEqual([empty.value("out"), empty.on("dry-run"), empty.positionals], [undefined, false, []]);
  });

  it("refuses a missing value, a value of a switch and an extra argument", () => {
    assert.throws(() => commandLineOf(["--out"], shape), /--out/);
    assert.throws(() => commandLineOf(["--out", "--dry-run"], shape), /--out/);
    assert.throws(() => commandLineOf(["--dry-run=true"], shape), /--dry-run/);
    assert.throws(() => commandLineOf(["a", "b"], shape), /Unexpected argument 'b'/);
    assert.throws(() => commandLineOf(["a"], { switches: ["dry-run"] }), /Unexpected argument 'a'/);
  });
});

describe("the check of the searches", () => {
  it("finds a search of argv, and a search of args for a flag", () => {
    const source = ['const at = argv.indexOf("--out");', "const at = argv.indexOf(name);", 'const on = process.argv.slice(2).includes("--on");', 'if (args.has("--force")) go();'].join("\n");
    assert.equal(problemsOf("a.ts", source).length, 4);
    assert.match(problemsOf("a.ts", source)[0]!, /^a\.ts:1: /);
  });

  it("skips a comment, a parser and the arguments of another program", () => {
    const source = [' * readOnly: argv.includes("--read-only"),', "// argv.indexOf(name)", "const { values } = parseArgs({ args: process.argv.slice(2) });", 'if (args.includes("/TN")) stop();'].join("\n");
    assert.deepEqual(problemsOf("a.ts", source), []);
  });

  it("reads the sources, and not the tests", () => {
    assert.deepEqual(["scripts/a.ts", "packages/x/bench/a.mjs", "packages/x/src/a.tsx"].map(isCheckedFile), [true, true, true]);
    assert.deepEqual(["scripts/a.test.ts", "packages/x/test/a.ts", "packages/x/e2e/a.ts", "README.md"].map(isCheckedFile), [false, false, false, false]);
  });
});
