/**
 * `@procedures/gh/test-log`: a reader of the test files in the log of a CI job. It gives the time of each file, so a tool can split the
 * files over the jobs by time and not by name.
 *
 * - The reader knows the file lines of vitest, with and without the prefix that `pnpm -r` and `pnpm --filter` put before a line.
 * - The log of a different test runner needs a pattern of its own, in the option `patterns`.
 * - The functions are pure and take the lines of a log. `gh.run.tests` reads the jobs of a run with them.
 */

import { logLineText } from "./job-log.js";

/** One test file of a log. */
export interface LoggedTestFile {
  /** This text is the path of the file as the log has it, below the folder of its package when the line names one. */
  readonly file: string;
  /** This number is the time of the file. A file with several lines has the sum of their times. */
  readonly seconds: number;
  /** This number is the count of the tests, or `null` when the line has no count. */
  readonly tests: number | null;
  /** This field is `true` when a line of the file has a failure. The time of such a file can be the time limit of a test. */
  readonly failed: boolean;
}

/** The options of the reader. */
export interface TestLogOptions {
  /**
   * These patterns find the lines of other test runners. Each pattern has the named groups `file` and `seconds`, and it can have
   * `tests` and `failed`. A match of the group `failed` marks a failure. The first pattern that matches a line counts.
   */
  readonly patterns?: readonly RegExp[] | undefined;
}

/**
 * A file line of vitest: the folder of the package, the mark, the project, the file, the count of the tests and the time.
 *
 * A path can have a space, so the path goes on to the count of the tests. Vitest writes the project as `|name|`, or as a badge with a space
 * on each side. A single word with no slash before the path is a project also, and so is the name of a package with a scope.
 */
const VITEST_LINE =
  /^(?:(\S+) \S+: ?)?\s*([✓❯×])(?: {2,}\S.{0,100}? {2,}|\s+\|[^|]{1,100}\|\s+|\s+(?:@\S+|[^\s/]+)\s+|\s+)(\S.*?\.(?:test|spec)\.[cm]?[jt]sx?)\s+\((\d+) tests?[^)]*\)\s+(?:(\d+)m\s*)?(\d+(?:\.\d+)?)\s*(ms|s)\b/;

const rounded = (seconds: number): number => Math.round(seconds * 1000) / 1000;

/** This function reads one line of a log, or gives `null` for a line of no test file. The line can have its time stamp and its color codes. */
export function testFileOfLine(line: string, { patterns = [] }: TestLogOptions = {}): LoggedTestFile | null {
  const text = logLineText(line);
  const vitest = VITEST_LINE.exec(text);
  if (vitest) {
    const [, folder, mark, name = "", tests, minutes = "0", value, unit] = vitest;
    return { file: folder === undefined ? name : `${folder}/${name}`, seconds: rounded(Number(minutes) * 60 + Number(value) / (unit === "ms" ? 1000 : 1)), tests: Number(tests), failed: mark !== "✓" };
  }
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    const { file, seconds, tests, failed } = pattern.exec(text)?.groups ?? {};
    if (file === undefined || seconds === undefined || !Number.isFinite(Number(seconds))) continue;
    return { file, seconds: rounded(Number(seconds)), tests: tests === undefined ? null : Number(tests), failed: failed !== undefined };
  }
  return null;
}

/**
 * This function gives the test files of a log, in the order of their paths. Two lines of one file, for example of two projects, make one
 * entry with the sum of the times and of the counts.
 *
 * @example
 * ```ts
 * const slow = testFilesOfLog(log.split("\n")).filter(({ seconds, failed }) => !failed && seconds > 30);
 * ```
 */
export function testFilesOfLog(lines: Iterable<string>, options: TestLogOptions = {}): LoggedTestFile[] {
  const files = new Map<string, LoggedTestFile>();
  for (const line of lines) {
    const one = testFileOfLine(line, options);
    if (one === null) continue;
    const before = files.get(one.file);
    const tests = before === undefined ? one.tests : before.tests === null || one.tests === null ? null : before.tests + one.tests;
    files.set(one.file, { file: one.file, seconds: rounded((before?.seconds ?? 0) + one.seconds), tests, failed: one.failed || (before?.failed ?? false) });
  }
  return [...files.values()].sort((a, b) => (a.file < b.file ? -1 : 1));
}
