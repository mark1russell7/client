/**
 * Each test that needs a server of its own reads the address from a variable, and it does not start without the variable.
 * Thus a variable that no job sets makes tests that do not start, and the results stay green. This test holds that each
 * variable has a job. A job that a maintainer must apply first is in a patch of `notes/`.
 */

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { trackedFiles, type TrackedFile } from "./lib/tracked-files.ts";

const VARIABLE = /process\.env(?:\["|\.)([A-Z0-9_]+_TEST_(?:URL|ENDPOINT|FOLDER))\b/g;

/** This function gives the variables that the tests read, each with one file that reads it. */
function variablesOf(files: readonly TrackedFile[]): Map<string, string> {
  return new Map(files.flatMap(({ path, text }) => [...text.matchAll(VARIABLE)].map((found): [string, string] => [found[1]!, path])));
}

/** This function gives the variables that no job sets. */
function withoutJob(variables: ReadonlyMap<string, string>, jobs: readonly string[]): string[] {
  return [...variables].filter(([name]) => !jobs.some((text) => new RegExp(`\\b${name}[:=]`).test(text))).map(([name, path]) => `${name} of ${path}`);
}

describe("the tests that need a server", () => {
  const variables = variablesOf(trackedFiles("packages/*.ts"));
  const workflows = trackedFiles(".github/*.yml").map(({ text }) => text);
  /** Only the added lines of a patch are a job. */
  const patches = trackedFiles("notes/*.patch").map(({ text }) => text.split("\n").filter((line) => line.startsWith("+")).join("\n"));

  it("have a job that sets the address of the server", () => {
    assert.ok(variables.size >= 7, `the scan found only ${[...variables.keys()].join(", ")}`);
    assert.deepEqual(withoutJob(variables, [...workflows, ...patches]), []);
  });

  it("are found when no job sets the address", () => {
    const wrong = variablesOf([{ path: "a.test.ts", text: 'const url = process.env["LOST_TEST_URL"];' }]);
    assert.deepEqual(withoutJob(wrong, ["env:\n  OTHER_LOST_TEST_URL: x", "# LOST_TEST_URL is not set"]), ["LOST_TEST_URL of a.test.ts"]);
    assert.deepEqual(withoutJob(wrong, ["env:\n  LOST_TEST_URL: x"]), []);
  });
});
