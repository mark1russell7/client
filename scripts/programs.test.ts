/**
 * `programs.json` is the record of the outside programs. For each program it names the package that starts it, or it
 * gives the reason that no package does. This test holds the record equal to the source of the packages:
 *
 * - A package that starts a program has a row, so a new wrap cannot stay out of the record.
 * - A package starts its program through `defineCliTool()`, or its row has the reason for another start.
 * - Each package that uses `defineCliTool()` has a test with a fake shell and a test of its telemetry.
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { trackedFiles } from "./lib/tracked-files.ts";

/** One row of the record. */
interface ProgramRow {
  readonly program: string;
  /** The npm name of the package that starts the program. A row with no package has a reason. */
  readonly package?: string;
  /** The function that starts the program */
  readonly start?: string;
  /** The reason for no package, or for a start that is not `defineCliTool()` */
  readonly reason?: string;
}

/** The source of one package, as the check reads it. */
interface PackageText {
  readonly name: string;
  readonly source: string;
  readonly tests: string;
}

/** The programs that the code of the repositories started at the count of November 2026. */
const COUNTED = (
  "node git gh taskkill pnpm npm docker schtasks powershell ps ffmpeg bash systemctl npx cue etcdctl etcd ss headroom netsh tar netstat lsof bzip2 " +
  "kill pkill xcrun sleep tailscale icacls sudo sh"
).split(" ");

/** The text that shows each start in the source of a package. A library starts no program. */
const STARTS: Readonly<Record<string, RegExp>> = {
  defineCliTool: /\bdefineCliTool\(\{/,
  runCommand: /\brunCommand\b/,
  spawnProgram: /\bspawnProgram\(/,
  killTree: /\bkillTree\(/,
  processes: /\bprocesses\.stop\(/,
  "shell.exec": /\["shell", "exec"\]/,
  library: /./,
};

/** The import of a function that starts a program, or a call of the runner of the wraps. */
const STARTER = /\bdefineCliTool\(\{|import (?!type)\{[^}]*\b(?:runCommand|spawnProgram|spawnProgramSync|streamCommand|processes)\b[^}]*\} from "@procedures\/shell\/command"/;

/** The shell package holds the starters, and its own tests hold them. */
const SHELL = "@procedures/shell";

/** The shortest reason that says something */
const REASON_CHARS = 40;

/** This function gives the problems of the rows for the packages. An empty list is a correct record. */
function problemsOf(rows: readonly ProgramRow[], packages: readonly PackageText[], counted: readonly string[] = COUNTED): string[] {
  const byName = new Map(packages.map((entry) => [entry.name, entry]));
  const problems = counted.filter((program) => !rows.some((row) => row.program === program)).map((program) => `${program}: no row`);
  for (const row of rows) {
    const reason = (row.reason ?? "").length >= REASON_CHARS;
    if (row.package === undefined) {
      if (!reason) problems.push(`${row.program}: no package and no reason`);
      continue;
    }
    const entry = byName.get(row.package);
    const start = STARTS[row.start ?? ""];
    if (entry === undefined) problems.push(`${row.program}: the package ${row.package} does not exist`);
    else if (start === undefined || !start.test(entry.source)) problems.push(`${row.program}: ${row.package} has no start through ${row.start}`);
    else if (row.start !== "defineCliTool" && !reason) problems.push(`${row.program}: a start through ${row.start} with no reason`);
    else if (!/captureTelemetry/.test(entry.tests)) problems.push(`${row.program}: ${row.package} has no test of its telemetry`);
    else if (row.start === "defineCliTool" && !/\bfakeShell\b/.test(entry.tests)) problems.push(`${row.program}: ${row.package} has no test with a fake shell`);
  }
  const recorded = new Set(rows.map((row) => row.package));
  for (const { name, source } of packages) if (name !== SHELL && STARTER.test(source) && !recorded.has(name)) problems.push(`${name}: it starts a program and has no row`);
  return problems;
}

/** This function gives the source and the tests of each package of the repository. */
function readPackages(): PackageText[] {
  const folders = new Map<string, { name: string; source: string; tests: string }>();
  for (const { path, text } of trackedFiles("packages/*/package.json")) {
    const [, folder, ...rest] = path.split("/");
    if (rest.length === 1) folders.set(folder!, { name: (JSON.parse(text) as { name: string }).name, source: "", tests: "" });
  }
  for (const { path, text } of trackedFiles("packages/*.ts")) {
    const entry = folders.get(path.split("/")[1]!);
    if (entry === undefined || path.endsWith("/manifest.ts")) continue;
    if (/\.test\.ts$|\/(?:test|__tests__)\//.test(path)) entry.tests += `${text}\n`;
    else if (path.split("/")[2] === "src") entry.source += `${text}\n`;
  }
  return [...folders.values()];
}

describe("the record of the outside programs", () => {
  it("agrees with the source of the packages", () => {
    const { programs } = JSON.parse(readFileSync(new URL("../programs.json", import.meta.url), "utf8")) as { programs: ProgramRow[] };
    assert.deepEqual(problemsOf(programs, readPackages()), []);
  });

  it("shows each kind of a wrong record", () => {
    const wrap: PackageText = { name: "@procedures/a", source: "const a = defineCliTool({ name: 'a' });", tests: "captureTelemetry(); fakeShell();" };
    const right: ProgramRow = { program: "a", package: wrap.name, start: "defineCliTool" };
    const problems = (rows: readonly ProgramRow[], entry: PackageText = wrap): string[] => problemsOf(rows, [entry], ["a"]);
    assert.deepEqual(problems([right]), []);
    assert.deepEqual(problems([]), ["a: no row", "@procedures/a: it starts a program and has no row"]);
    assert.deepEqual(problems([right, { program: "b", reason: "short" }]), ["b: no package and no reason"]);
    assert.deepEqual(problems([right, { program: "b", package: "@procedures/b", start: "defineCliTool" }]), ["b: the package @procedures/b does not exist"]);
    assert.deepEqual(problems([{ ...right, start: "spawnProgram" }]), ["a: @procedures/a has no start through spawnProgram"]);
    assert.deepEqual(problems([right], { ...wrap, tests: "fakeShell();" }), ["a: @procedures/a has no test of its telemetry"]);
    assert.deepEqual(problems([right], { ...wrap, tests: "captureTelemetry();" }), ["a: @procedures/a has no test with a fake shell"]);
    const direct = { ...wrap, source: 'import { runCommand } from "@procedures/shell/command";' };
    assert.deepEqual(problems([{ ...right, start: "runCommand" }], direct), ["a: a start through runCommand with no reason"]);
  });
});
