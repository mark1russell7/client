/**
 * The nightly lane of the mutation tests runs one time a day, so a wrong lane file costs a night. This test reads the lane
 * file on each pull request. It holds that each package has a gate, that each source file of a package with parts is in
 * one part, and that each test file with a reason in `notRead` is on the disk.
 *
 * A mutant outside a function starts each of the 4,071 tests of the datastore, and such mutants took 87 % of the planned
 * time. Thus the datastore has `ignoreStatic`, as `@procedures/client` has.
 * The sink has it too: 2,378 of its 3,000 mutants are outside functions, and the plan with them passes the target time.
 * The gates of `sink` (87) and `optional-read` (97) come from a run on one computer on 2026-12-29, not from a nightly run. The
 * scores were 90.13 and 100. `optional-read` has 4 mutants, so one survivor gives 75. Without the tests of that day, the
 * scores were 83.93 and 50, and both gates failed. Compare the two gates with the first nightly run.
 *
 * The gate of `json` (80) comes from a run on one computer on 2027-01-01 with the score 83.13. Its bench gate counts the blocks of
 * the code, and a mutant adds blocks. Thus `vitest.mutation.config.ts` names the tests of the lane.
 *
 * The job stops a part after 110 minutes. The nightly run of 2026-12-25 stopped five parts of the datastore. From the share
 * that they ended, they need 106 to 366 minutes. Thus `cuts` divides four of them by the cost maps of `mutation-costs.json`,
 * and it also divides the wrap generator, which took 107 minutes. The tool cuts a file only after a function of the top level,
 * and `openDatastore` is one function of 744 lines. Thus five parts, `open-*`, take line ranges of its file. A range can go
 * through a changed function, and the only loss is a mutant that crosses the line. The plan of 2026-12-25 gives the ranges
 * 311, 277, 334, 241 and 238 planned minutes. That is 48 minutes or less at 7 planned minutes for each minute, and 67 at 5.
 *
 * A minute of the clock did 5 to 13 planned minutes in the parts of that run. `planPerClock` is 7, near the lower end.
 * After a large change of a part, make its plan again with `rigor-mutation config <part> --plan`, and write the cost maps
 * with `rigor-mutation costs`. The numbers of a plan come from the times of the tests on one computer.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { describe, it } from "node:test";
import { packageRuns, parseLane, partErrors } from "@mark1russell7/rigor-mutation";
import { trackedFiles, type TrackedFile } from "./lib/tracked-files.ts";

type Lane = ReturnType<typeof parseLane>;

/**
 * This function gives each problem of a lane file. The function `filesOf` gives the source files of a folder, from that folder.
 * The function `linesOf` gives the count of the lines of a file, so a line after the last range of a file is a problem too.
 */
function problemsOf(lane: Lane, filesOf: (dir: string) => readonly string[], exists: (path: string) => boolean, linesOf?: (path: string) => number): string[] {
  return Object.entries(lane.packages).flatMap(([name, { dir, gate, gateOver, notRead = {} }]) => [
    ...(gate === undefined ? [`${name}: it has no gate, so no score fails`] : []),
    // With no "gateOver", one weak part fails the package. Each package of this lane reads its parts together.
    ...(packageRuns(lane, name).length > 1 && gateOver !== "package" ? [`${name}: its gate does not read the parts together`] : []),
    ...partErrors(lane, name, filesOf(dir), linesOf && ((file) => linesOf(`${dir}/${file}`))),
    ...Object.keys(notRead).filter((file) => !exists(`${dir}/${file}`)).map((file) => `${name}: ${file} is not on the disk`),
  ]);
}

/** An address of the source: `new URL("../src", import.meta.url)`. */
const ADDRESS = /new URL\("(\.[^"]*)", import\.meta\.url\)/g;

/**
 * This function gives each address of a folder that the mutation tool reads as an import of its index file. The tool then
 * expects each test of that index in the report of a part, and the part fails as "no read". An end slash stops this:
 * `new URL("../src/", import.meta.url)` names the folder only.
 */
function folderAddresses(lane: Lane, files: readonly TrackedFile[], exists: (path: string) => boolean): string[] {
  return Object.values(lane.packages).flatMap(({ dir, notRead = {} }) =>
    files
      .filter(({ path }) => path.startsWith(`${dir}/`) && notRead[path.slice(dir.length + 1)] === undefined)
      .flatMap(({ path, text }) =>
        [...text.matchAll(ADDRESS)]
          .map(([, address = ""]) => address)
          .filter((address) => !address.endsWith("/") && exists(posix.join(posix.dirname(path), address, "index.ts")))
          .map((address) => `${path}: the address "${address}" of a folder needs an end slash`),
      ),
  );
}

describe("the lane file of the mutation tests", () => {
  it("has no address of a folder that the tool reads as an import of the index file", () => {
    const lane = parseLane(JSON.parse(readFileSync("mutation.json", "utf8")));
    assert.deepEqual([...new Set(folderAddresses(lane, trackedFiles("packages/*.ts"), existsSync))], []);
  });

  it("shows an address of a folder with an index file and no end slash", () => {
    const lane = parseLane({ packages: { one: { dir: "packages/one", mutate: ["src/**/*.ts"], notRead: { "src/text.test.ts": "it reads only text" } } } });
    const at = (path: string, address: string): TrackedFile => ({ path, text: `const SRC = new URL("${address}", import.meta.url);` });
    const files = [
      at("packages/one/test/a.ts", "../src"),
      at("packages/one/test/b.ts", "../src/"),
      at("packages/one/test/c.ts", "../data"),
      at("packages/one/src/text.test.ts", "."),
      at("packages/two/test/a.ts", "../src"),
    ];
    const index = new Set(["packages/one/src/index.ts", "packages/two/src/index.ts"]);
    assert.deepEqual(folderAddresses(lane, files, (path) => index.has(path)), ['packages/one/test/a.ts: the address "../src" of a folder needs an end slash']);
  });

  it("has a gate for each package, and one part for each source file", () => {
    const files = trackedFiles("packages/*.ts");
    const paths = files.map(({ path }) => path);
    const lines = new Map(files.map(({ path, text }) => [path, text.split("\n").length]));
    const filesOf = (dir: string): string[] => paths.filter((path) => path.startsWith(`${dir}/`)).map((path) => path.slice(dir.length + 1));
    assert.deepEqual(problemsOf(parseLane(JSON.parse(readFileSync("mutation.json", "utf8"))), filesOf, existsSync, (path) => lines.get(path) ?? 0), []);
  });

  it("holds each part of a cut under the target of the lane, under its cost map", () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["node_modules/@mark1russell7/rigor-mutation/build/cli.js", "cost-check"], { encoding: "utf8" });
    assert.equal(status, 0, stdout + stderr);
    // With no cut in the lane, the check reads nothing. Thus the test names one part of each cut package.
    assert.match(stdout, /compiler\.generate\.1:[\s\S]*datastore\.catalog\.1:/);
  });

  it("shows a line that no range of a cut file has", () => {
    const lane = parseLane({ packages: { one: { dir: "packages/one", mutate: ["src/**/*.ts"], gate: 80, gateOver: "package", parts: { a: ["src/a.ts:1-10"], b: ["src/a.ts:11-20"] } } } });
    assert.deepEqual(problemsOf(lane, () => ["src/a.ts"], () => true, () => 20), []);
    assert.match(problemsOf(lane, () => ["src/a.ts"], () => true, () => 21).join("\n"), /lines 21-21/);
  });

  it("shows a package with no gate, a file in no part and a reason for a lost test", () => {
    const lane = parseLane({ packages: { one: { dir: "packages/one", mutate: ["src/**/*.ts"], parts: { a: ["src/a.ts"], b: ["src/b.ts"] }, notRead: { "src/lost.test.ts": "it needs a server" } } } });
    const problems = problemsOf(lane, () => ["src/a.ts", "src/b.ts", "src/new.ts"], () => false);
    assert.equal(problems.length, 4, problems.join("\n"));
    assert.match(problems.join("\n"), /no gate[\s\S]*together[\s\S]*src\/new\.ts[\s\S]*src\/lost\.test\.ts/);
  });
});
