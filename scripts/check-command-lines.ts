// A program does not search its own argv for a flag (roadmap CLI-145).
//
// `argv.indexOf("--out")` with the next word ignores the form `--out=file`, and it ignores an
// unknown flag. So a wrong command line starts the program with its defaults. A parser refuses it:
// - a script uses `readCommandLine()` of scripts/lib/command-line.ts, or `parseArgs()` of node:util;
// - a program of a package uses `parseCommandLine()` of @procedures/cli-kit.
//
// The check reads each tracked TypeScript and JavaScript file, without the tests and the test
// folders. It finds a search of a list with the name `argv`, and a search of a list with the name
// `args` for a text that starts with `--`. A comment counts for nothing.
//
// Start it with: node scripts/check-command-lines.ts. Exit code 1 on a failure.
// The tests of the check: node --test scripts/check-command-lines.test.ts.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { root } from "./lib/workspace.ts";

/** The searches of a command line that the check refuses. */
const SEARCHES: readonly RegExp[] = [
  /\bargv\s*(?:\.slice\([^)]*\)\s*)?\.(?:indexOf|lastIndexOf|includes|find|findIndex|findLast|some)\(/,
  /\bargs\s*\.(?:indexOf|lastIndexOf|includes|has)\(\s*["'`]--/,
];

/** This function tells whether the check reads a file: a source file that is not a test. */
export function isCheckedFile(file: string): boolean {
  return /\.(?:[cm]?[jt]s|tsx)$/.test(file) && !/\.(?:test|spec|e2e)\.[^/]+$/.test(file) && !/(?:^|\/)(?:test|tests|e2e|__tests__|fixtures)\//.test(file);
}

/** This function gives a problem for each line of a file that searches a command line for a flag. */
export function problemsOf(file: string, source: string): string[] {
  return source.split("\n").flatMap((line, index) => {
    if (/^\s*(?:\/\/|\/?\*)/.test(line) || !SEARCHES.some((search) => search.test(line))) return [];
    return [`${file}:${index + 1}: ${line.trim()}`];
  });
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const files = execFileSync("git", ["ls-files"], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 })
    .split("\n")
    .filter((file) => isCheckedFile(file) && existsSync(join(root, file)));
  const problems = files.flatMap((file) => problemsOf(file, readFileSync(join(root, file), "utf8")));
  if (files.length === 0) problems.push("The check found no source file.");
  if (problems.length > 0) {
    console.error(`${problems.length} searches of a command line:\n  ${problems.join("\n  ")}`);
    console.error("Read the flags with readCommandLine() of scripts/lib/command-line.ts, or with parseCommandLine() of @procedures/cli-kit.");
    process.exitCode = 1;
  } else console.log(`${files.length} files: no program searches its command line for a flag.`);
}
