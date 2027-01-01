/**
 * The nightly lane of the mutation tests runs one time a day, so a wrong lane file costs a night. This test reads the lane
 * file on each pull request. It holds that each package has a gate, and that each source file of a package with parts is in
 * one part. Each test file starts for one selection, or it has a reason in `notRead` and is on the disk.
 *
 * A mutant outside a function starts each of the 4,071 tests of the datastore, and such mutants took 87 % of the planned
 * time. Thus the datastore has `ignoreStatic`, as `@procedures/client` has.
 * The sink has it too: 2,378 of its 3,000 mutants are outside functions, and the plan with them passes the target time.
 * The gates of `sink` (87) and `optional-read` (97) come from a run on one computer on 2026-12-29, not from a nightly run. The
 * scores were 90.13 and 100. `optional-read` has 4 mutants, so one survivor gives 75. Without the tests of that day, the
 * scores were 83.93 and 50, and both gates failed. Compare the two gates with the first nightly run.
 *
 * The job stops a part after 110 minutes. The nightly run of 2026-12-25 stopped five parts of the datastore. From the share
 * that they ended, they need 106 to 366 minutes. Thus `cuts` divides four of them by the cost maps of `mutation-costs.json`,
 * and it also divides the wrap generator, which took 107 minutes. The tool cuts a file only after a function of the top level,
 * and `openDatastore` is one function of 744 lines. Thus five parts, `open-*`, take line ranges of its file. A range can go
 * through a changed function, and the only loss is a mutant that crosses the line. The plan of 2026-12-25 gives the ranges
 * 311, 277, 334, 241 and 238 planned minutes. That is 48 minutes or less at 7 planned minutes for each minute, and 67 at 5.
 *
 * A minute of the clock did 5 to 13 planned minutes in the parts of that run. `planPerClock` is 7, near the lower end.
 * The runner changes the time of a part by a factor of 1.8. The part `rows` had the same 1,784 mutants in two nightly runs.
 * In run 52044757871, its tests took 126 s with no mutant, and its job took 74 minutes. In run 52210136220, they took 223 s,
 * and the job stopped after 110 minutes. Thus a part of over 60 minutes on a fast runner can stop on a slow one.
 *
 * In those two runs and run 51884194252, five selections took 91 to 111 minutes. They are `rows`, `shapes` and `documents.2`
 * of the datastore, `core` of the compiler and the package `apps`. Thus each of them has more parts.
 *
 * In run 52886853826, the planned minutes of `rows` were 462 for `rows.ts` and `refusal.ts`, 531 for `schema.ts` and
 * `search.ts`, and 39 for the live files. Thus the first two groups are different parts. The part `stores` took 96 minutes,
 * and half of its 616 planned minutes were in the blob and S3 stores. The package `shell` tested 3,869 of its 6,223 mutants
 * before the stop at 110 minutes, so its cost map gives four parts of 46 minutes or less.
 *
 * After a large change of a part, make its plan again with `rigor-mutation config <part> --plan`, and write the cost maps
 * with `rigor-mutation costs`. The numbers of a plan come from the times of the tests on one computer.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { describe, it } from "node:test";
import { changedFiles, packageRuns, parseLane, partErrors, relatedTestFiles, select } from "@mark1russell7/rigor-mutation";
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

/** An address of any file or folder: `new URL("../page.ts", import.meta.url)`. The global flag is for `replaceAll`. */
const ANY_ADDRESS = /new URL\((["'`])\.[^"'`]*\1, import\.meta\.url\)/g;
const TEST_FILE = /\.(?:test|spec)\.[cm]?tsx?$/;

/**
 * This function gives each test file that makes a report fail as "no read". The nightly run finds such a file only after
 * the mutants ran, and then the gate of the whole package fails. There are two forms:
 *
 * - No selection of the package starts the test file, because the file loads no mutated file.
 * - The tool expects the test file in the report of a selection, and Vitest does not start it. The tool follows the
 *   address of a file, `new URL("./page.ts", import.meta.url)`, and the related mode of Vitest follows only imports.
 */
function unreadTests(lane: Lane, files: readonly TrackedFile[]): string[] {
  return Object.entries(lane.packages).flatMap(([name, { dir, notRead = {}, stryker }]) => {
    // With `related: false`, the run starts each test file
    if ((stryker?.["vitest"] as { readonly related?: boolean } | undefined)?.related === false) return [];
    const own = files.filter(({ path }) => path.startsWith(`${dir}/`)).map(({ path, text }) => ({ file: path.slice(dir.length + 1), text }));
    const imports = own.map(({ file, text }) => ({ file, text: text.replaceAll(ANY_ADDRESS, "undefined") }));
    const sources = own.filter(({ file }) => !TEST_FILE.test(file)).map(({ file }) => `${dir}/${file}`);
    const runs = packageRuns(lane, name).map((run) => {
      const mutated = new Set(changedFiles(select(lane, run), sources).map((entry) => entry.replace(/:\d+-\d+$/, "")));
      const selected = (file: string): boolean => mutated.has(file);
      return { run, expected: relatedTestFiles(own, selected), started: new Set(relatedTestFiles(imports, selected)) };
    });
    return own
      .map(({ file }) => file)
      .filter((file) => TEST_FILE.test(file) && notRead[file] === undefined)
      .flatMap((file) => {
        const lost = runs.filter(({ expected, started }) => expected.includes(file) && !started.has(file)).map(({ run }) => run);
        if (lost.length > 0) return [`${dir}/${file}: ${lost.join(", ")} expects it for the address of a file, and Vitest does not start it. Use join(import.meta.dirname, ...)`];
        return runs.some(({ started }) => started.has(file)) ? [] : [`${dir}/${file}: no selection of ${name} starts it, and "notRead" does not give the reason`];
      });
  });
}

describe("the lane file of the mutation tests", () => {
  it("has no address of a folder that the tool reads as an import of the index file", () => {
    const lane = parseLane(JSON.parse(readFileSync("mutation.json", "utf8")));
    assert.deepEqual([...new Set(folderAddresses(lane, trackedFiles("packages/*.ts"), existsSync))], []);
  });

  it("starts each test file that has no reason in notRead, and expects no other one", () => {
    const lane = parseLane(JSON.parse(readFileSync("mutation.json", "utf8")));
    assert.deepEqual(unreadTests(lane, trackedFiles("packages/*.ts", "packages/*.tsx")), []);
  });

  it("shows a test file that no selection starts, and one that a selection expects only for the address of a file", () => {
    const one = { dir: "packages/one", mutate: ["src/**/*.ts"], gate: 80 };
    const files: TrackedFile[] = [
      { path: "packages/one/src/a.ts", text: "export const a = 1;" },
      { path: "packages/one/src/b.ts", text: "export const b = 2;" },
      { path: "packages/one/src/a.test.ts", text: 'import { a } from "./a.js";' },
      { path: "packages/one/src/text.test.ts", text: 'import { readFileSync } from "node:fs";' },
      { path: "packages/one/src/page.test.ts", text: 'import { a } from "./a.js";\nconst PAGE = new URL("../test/page.ts", import.meta.url);' },
      { path: "packages/one/test/page.ts", text: 'import { b } from "../src/b.js";' },
      { path: "packages/two/src/c.test.ts", text: "" },
    ];
    const laneOf = (more: object): Lane => parseLane({ packages: { one: { ...one, ...more } } });
    const lost = 'packages/one/src/text.test.ts: no selection of one starts it, and "notRead" does not give the reason';
    // The one selection of the package has both files, and the import of a.ts starts the test
    assert.deepEqual(unreadTests(laneOf({}), files), [lost]);
    assert.deepEqual(unreadTests(laneOf({ notRead: { "src/text.test.ts": "it reads only text" } }), files), []);
    // The part b expects the test for the address of the page, and Vitest starts it only for the part a
    const problems = unreadTests(laneOf({ gateOver: "package", parts: { a: ["src/a.ts"], b: ["src/b.ts"] } }), files);
    assert.equal(problems.length, 2, problems.join("\n"));
    assert.match(problems.join("\n"), /page\.test\.ts: one\.b expects it for the address of a file/);
    // With `related: false`, the run starts each test file
    assert.deepEqual(unreadTests(laneOf({ stryker: { vitest: { related: false } } }), files), []);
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
    assert.match(stdout, /compiler\.generate\.1:[\s\S]*shell\.all\.1:[\s\S]*datastore\.catalog\.1:/);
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
