/**
 * The nightly lane of the mutation tests runs one time a day, so a wrong lane file costs a night. This test reads the lane
 * file on each pull request. It holds that each package has a gate, that each source file of a package with parts is in
 * one part, and that each test file with a reason in `notRead` is on the disk.
 *
 * The parts of the datastore come from a plan of Stryker of 2026-12-24. A mutant outside a function starts each of the
 * 3,998 tests, and such mutants took 87 % of the planned time. Thus the datastore has `ignoreStatic`, as `@procedures/client`
 * has. The plan gives each part 52 to 78 minutes, and the job stops a part after 110 minutes. To make a plan of a slow part,
 * use `rigor-mutation config <part> --plan` and `rigor-mutation plan-check <part>`.
 */

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { packageRuns, parseLane, partErrors } from "@mark1russell7/rigor-mutation";
import { trackedFiles } from "./lib/tracked-files.ts";

type Lane = ReturnType<typeof parseLane>;

/** This function gives each problem of a lane file. The function `filesOf` gives the source files of a folder, from that folder. */
function problemsOf(lane: Lane, filesOf: (dir: string) => readonly string[], exists: (path: string) => boolean): string[] {
  return Object.entries(lane.packages).flatMap(([name, { dir, gate, gateOver, notRead = {} }]) => [
    ...(gate === undefined ? [`${name}: it has no gate, so no score fails`] : []),
    // With no "gateOver", one weak part fails the package. Each package of this lane reads its parts together.
    ...(packageRuns(lane, name).length > 1 && gateOver !== "package" ? [`${name}: its gate does not read the parts together`] : []),
    ...partErrors(lane, name, filesOf(dir)),
    ...Object.keys(notRead).filter((file) => !exists(`${dir}/${file}`)).map((file) => `${name}: ${file} is not on the disk`),
  ]);
}

describe("the lane file of the mutation tests", () => {
  it("has a gate for each package, and one part for each source file", () => {
    const paths = trackedFiles("packages/*.ts").map(({ path }) => path);
    const filesOf = (dir: string): string[] => paths.filter((path) => path.startsWith(`${dir}/`)).map((path) => path.slice(dir.length + 1));
    assert.deepEqual(problemsOf(parseLane(JSON.parse(readFileSync("mutation.json", "utf8"))), filesOf, existsSync), []);
  });

  it("shows a package with no gate, a file in no part and a reason for a lost test", () => {
    const lane = parseLane({ packages: { one: { dir: "packages/one", mutate: ["src/**/*.ts"], parts: { a: ["src/a.ts"], b: ["src/b.ts"] }, notRead: { "src/lost.test.ts": "it needs a server" } } } });
    const problems = problemsOf(lane, () => ["src/a.ts", "src/b.ts", "src/new.ts"], () => false);
    assert.equal(problems.length, 4, problems.join("\n"));
    assert.match(problems.join("\n"), /no gate[\s\S]*together[\s\S]*src\/new\.ts[\s\S]*src\/lost\.test\.ts/);
  });
});
