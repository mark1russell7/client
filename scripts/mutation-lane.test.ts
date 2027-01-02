/**
 * The nightly lane of the mutation tests runs one time a day, so a wrong lane file costs a night. This test reads the lane
 * file on each pull request. It holds these rules:
 *
 * - Each package has a lane, or a reason in `noLane` of `mutation-gaps.json`.
 * - Each lane has a gate, or its name is in `noGate` of that file. A gate comes from the scores of the nightly runs, and
 *   `node scripts/mutation-nights.ts floors --write` writes it. Thus a new lane has no gate before its first two nights. After
 *   the day `until` of `noGate`, a lane with no gate fails this test.
 * - Each source file of a package with a lane is in a lane, or it has a reason in `notMutated` of that file.
 * - Each source file of a package with parts is in one part.
 * - Each test file starts for one selection, or it has a reason in `notRead` and is on the disk.
 * - No selection starts a test that measures the source in a new process (`bench/chain-step-heap-arm.ts`). The mutation tool adds
 *   code to the source, so such a test goes over its limit and the run stops before its first mutant.
 * - A selection takes 30 minutes or less, and the lane has 256 selections or fewer. That is the limit of one matrix. The cost
 *   maps give the minutes of a numbered part, and `minutes` of `mutation-gaps.json` gives those of each other selection.
 * - The whole lane takes 22 hours or less with its three runners. The next nightly run starts after 24 hours.
 *
 * The counts of the cuts give parts of 22 minutes or less, and the limit is 30. The 8 minutes are for the code that comes later:
 * with a limit of 20 minutes and no such space, the code of two days broke seven parts.
 *
 * A mutant outside a function starts each of the 4,071 tests of the datastore, and such mutants took 87 % of the planned
 * time. Thus the datastore has `ignoreStatic`, as `@procedures/client` has.
 *
 * The time of a part is the time of the clock in the nightly run of 2026-12-31, and not the planned time. In the run of 2026-12-29, a
 * minute of the clock did 1.3 to 28 planned minutes. `node scripts/mutation-nights.ts clock` reads the time of each mutant
 * from the reports of a run, and `rigor-mutation costs` writes the cost maps from it. Thus `planPerClock` is 1. The cost
 * map of a package that had no lane then is an estimate: 0.2 seconds for each mutant, and 1/8 of its planned time. After
 * a nightly run with that package, write its map from the clock. The run of 2026-12-31 stopped `shell`, `apps` and
 * `datastore.rows` after 110 minutes. Their mutants that did not run have a part of the estimate of the tool: 176, 115 and 113 minutes.
 *
 * The tool cuts a file only after a function of the top level, and some functions take more than 30 minutes. An example is
 * `openDatastore`, a function of 744 lines. Thus `parts` divides such files by line ranges. A range can go through a changed
 * function, and the only loss is a mutant that crosses the end of a range. The runner changes the time of a part by a
 * factor of 1.8, so a part can take 54 minutes on the slowest runner. The run stops a part after 110 minutes.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { matchesGlob, posix, resolve } from "node:path";
import { describe, it } from "node:test";
import { pathToFileURL } from "node:url";
import { changedFiles, cutByCost, packageRuns, parseCostMaps, parseLane, partErrors, relatedTestFiles, runSelections, select, weightedFiles } from "@mark1russell7/rigor-mutation";
import { trackedFiles, type TrackedFile } from "./lib/tracked-files.ts";

type Lane = ReturnType<typeof parseLane>;

/** The packages with no lane and the lanes with no gate: `mutation-gaps.json`. */
interface Gaps {
  /** Each group has one reason. With `maxLines`, a package that grows over that count of code lines needs a lane. */
  readonly noLane: readonly { readonly reason: string; readonly maxLines?: number; readonly packages: readonly string[] }[];
  /** The source files that no lane mutates, by globs with one reason. */
  readonly notMutated: readonly { readonly reason: string; readonly files: readonly string[] }[];
  /** The lanes that wait for the scores of the nightly runs. */
  readonly noGate: { readonly reason: string; readonly until: string; readonly lanes: readonly string[] };
  /** The minutes of each selection that is no numbered part of a cut. */
  readonly minutes: { readonly reason: string; readonly selections: Readonly<Record<string, number>> };
}

/** The most minutes of the whole lane. The jobs after the lane and the start of the next night need the other two hours of a day. */
const LANE_MINUTES = 22 * 60;
/** The count of runners of the lane at one time: `max-parallel` of `reusable-mutation.yml`. */
const RUNNERS = 3;
/** The minutes of a selection before its first mutant: the install, the build and the run of the tests. The runs of 2026-12-29 took 1.5 to 5. */
const START_MINUTES = 3;

type CostMaps = ReturnType<typeof parseCostMaps>;
const costsOfDisk = (): CostMaps => parseCostMaps(JSON.parse(readFileSync("mutation-costs.json", "utf8")));
const laneOfDisk = (): Lane => parseLane(JSON.parse(readFileSync("mutation.json", "utf8")));
const gapsOfDisk = (): Gaps => JSON.parse(readFileSync("mutation-gaps.json", "utf8")) as Gaps;

const NO_LOGIC = /\.(?:test|spec)\.[cm]?tsx?$|^src\/(?:index|register|manifest)\.ts$|^src\/manifests\//;

/** This function gives the count of the code lines of a package: no empty line, comment, test, index file or generated manifest. */
function codeLines(dir: string, files: readonly TrackedFile[]): number {
  return files
    .filter(({ path }) => path.startsWith(`${dir}/src/`) && !NO_LOGIC.test(path.slice(dir.length + 1)))
    .reduce((sum, { text }) => sum + text.split("\n").filter((line) => !/^\s*(?:$|\/\/|\/?\*)/.test(line)).length, 0);
}

/** This function gives each package with no lane and no reason, and each reason that is not true now. */
function laneGaps(lane: Lane, gaps: Pick<Gaps, "noLane"> & { readonly noGate: Pick<Gaps["noGate"], "lanes"> }, dirs: readonly string[], linesOf: (dir: string) => number): string[] {
  const lanes = new Set(Object.values(lane.packages).map(({ dir }) => dir));
  const reasons = gaps.noLane.flatMap(({ maxLines, packages }) => packages.map((dir) => ({ dir, maxLines })));
  const known = new Set(reasons.map(({ dir }) => dir));
  return [
    ...dirs.filter((dir) => !lanes.has(dir) && !known.has(dir)).map((dir) => `${dir}: it has no lane in mutation.json, and noLane does not give the reason`),
    ...reasons.flatMap(({ dir, maxLines }) => [
      ...(dirs.includes(dir) ? [] : [`${dir}: noLane names it, and it is not a package`]),
      ...(lanes.has(dir) ? [`${dir}: noLane names it, and it has a lane`] : []),
      ...(maxLines !== undefined && linesOf(dir) > maxLines ? [`${dir}: it has ${linesOf(dir)} code lines, and the reason in noLane holds for ${maxLines}. Give it a lane.`] : []),
    ]),
    ...gaps.noGate.lanes.filter((name) => lane.packages[name] === undefined || lane.packages[name].gate !== undefined).map((name) => `${name}: noGate names it, and it is not a lane with no gate`),
  ];
}

/**
 * This function gives each source file of a package with a lane that no lane mutates and that has no reason. It also gives each
 * glob of `notMutated` that holds no such file, so a reason goes when a lane takes the file.
 */
function unmutatedFiles(lane: Lane, notMutated: Gaps["notMutated"], paths: readonly string[]): string[] {
  const lanes = Object.values(lane.packages);
  const mutated = (path: string): boolean =>
    lanes.some(({ dir, mutate }) => {
      if (!path.startsWith(`${dir}/`)) return false;
      const holds = (glob: string): boolean => matchesGlob(path.slice(dir.length + 1), glob);
      return mutate.some((glob) => !glob.startsWith("!") && holds(glob)) && !mutate.some((glob) => glob.startsWith("!") && holds(glob.slice(1)));
    });
  const dirs = [...new Set(lanes.map(({ dir }) => dir))];
  const left = paths.filter((path) => dirs.some((dir) => path.startsWith(`${dir}/src/`) && !NO_LOGIC.test(path.slice(dir.length + 1))) && !path.endsWith(".d.ts") && !mutated(path));
  const globs = notMutated.flatMap(({ files }) => files);
  return [
    ...left.filter((path) => !globs.some((glob) => matchesGlob(path, glob))).map((path) => `${path}: no lane mutates it, and notMutated does not give the reason`),
    ...globs.filter((glob) => !left.some((path) => matchesGlob(path, glob))).map((glob) => `${glob}: notMutated names it, and it holds no file without a lane`),
  ];
}

/**
 * This function gives each problem of a lane file. The function `filesOf` gives the source files of a folder, from that folder.
 * The function `linesOf` gives the count of the lines of a file, so a line after the last range of a file is a problem too.
 */
function problemsOf(lane: Lane, filesOf: (dir: string) => readonly string[], exists: (path: string) => boolean, linesOf?: (path: string) => number, noGate: readonly string[] = []): string[] {
  return Object.entries(lane.packages).flatMap(([name, { dir, gate, gateOver, notRead = {} }]) => [
    ...(gate === undefined && !noGate.includes(name) ? [`${name}: it has no gate, so no score fails`] : []),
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
/** The text of a test that starts a measuring process: the string "bench/chain-step-heap-arm.ts". */
const MEASURING_PROCESS = /"[^"\n]*-arm\.ts"/;

/** This function gives the files of each numbered part of a cut, by the cost maps, as the tool cuts them. */
function cutterOf(lane: Lane, files: readonly TrackedFile[], costs: CostMaps): NonNullable<Parameters<typeof select>[2]> {
  const cuts = new Map<string, readonly (readonly string[])[]>();
  return (pkg, { group, count, index }) => {
    const key = `${pkg}.${group}`;
    let parts = cuts.get(key);
    if (parts === undefined) {
      const { dir = "" } = lane.packages[pkg] ?? {};
      const texts = new Map(files.filter(({ path }) => path.startsWith(`${dir}/`) && !TEST_FILE.test(path)).map(({ path, text }) => [path.slice(dir.length + 1), text]));
      // The tool walks the folders, so `src/brokers/wire.ts` comes before `src/brokers.ts`
      const place = (path: string): string => path.replaceAll("/", "\0");
      const mutated = changedFiles(select(lane, key), [...texts.keys()].map((file) => `${dir}/${file}`)).sort((a, b) => (place(a) < place(b) ? -1 : 1));
      parts = cutByCost(weightedFiles(mutated.map((path) => ({ path, text: texts.get(path) ?? "" })), costs[pkg]), count);
      cuts.set(key, parts);
    }
    return parts[index] ?? [];
  };
}

/**
 * This function gives each test file that makes a report fail as "no read". The nightly run finds such a file only after
 * the mutants ran, and then the gate of the whole package fails. There are two forms:
 *
 * - No selection of the package starts the test file, because the file loads no mutated file.
 * - The tool expects the test file in the report of a selection, and Vitest does not start it. The tool follows the
 *   address of a file, `new URL("./page.ts", import.meta.url)`, and the related mode of Vitest follows only imports.
 *   The Vitest config of the lane can also leave the file out (`includes`).
 *
 * It also gives each test file that starts and measures the source in a new process: that run stops before its first mutant.
 */
function unreadTests(lane: Lane, files: readonly TrackedFile[], includes: (name: string, file: string) => boolean = () => true, costs: CostMaps = {}): string[] {
  const cutOf = cutterOf(lane, files, costs);
  return Object.entries(lane.packages).flatMap(([name, { dir, notRead = {}, stryker }]) => {
    // With `related: false`, the run starts each test file
    if ((stryker?.["vitest"] as { readonly related?: boolean } | undefined)?.related === false) return [];
    const own = files.filter(({ path }) => path.startsWith(`${dir}/`)).map(({ path, text }) => ({ file: path.slice(dir.length + 1), text }));
    const imports = own.map(({ file, text }) => ({ file, text: text.replaceAll(ANY_ADDRESS, "undefined") }));
    const sources = own.filter(({ file }) => !TEST_FILE.test(file)).map(({ file }) => `${dir}/${file}`);
    const mutatedBy = packageRuns(lane, name).map((run) => ({ run, mutated: new Set(changedFiles(select(lane, run, cutOf), sources).map((entry) => entry.replace(/:\d+-\d+$/, ""))) }));
    const mutated = new Set(mutatedBy.flatMap((one) => [...one.mutated]));
    const started = new Set(relatedTestFiles(imports, (file) => mutated.has(file)));
    // The tool and Vitest differ only for a test that loads a file with an address. The other tests need no walk for each run.
    const addressed = new Set(own.filter(({ text }) => text.search(ANY_ADDRESS) >= 0).map(({ file }) => file));
    const apart = new Set([...addressed, ...relatedTestFiles(own, (file) => addressed.has(file))]);
    const walked = (one: { readonly file: string }): boolean => !TEST_FILE.test(one.file) || apart.has(one.file);
    const ownWalked = own.filter(walked);
    const importsWalked = imports.filter(walked);
    const runs = mutatedBy.map((one) => {
      const selected = (file: string): boolean => one.mutated.has(file);
      return { run: one.run, expected: relatedTestFiles(ownWalked, selected), started: new Set(relatedTestFiles(importsWalked, selected)) };
    });
    const measuring = own
      .filter(({ file, text }) => TEST_FILE.test(file) && started.has(file) && includes(name, file) && MEASURING_PROCESS.test(text))
      .map(({ file }) => `${dir}/${file}: it measures the source in a new process, and ${name} starts it. Move the measure to a test file that imports no source`);
    const unread = own
      .map(({ file }) => file)
      .filter((file) => TEST_FILE.test(file) && notRead[file] === undefined)
      .flatMap((file) => {
        const lost = runs.filter(({ expected, started }) => expected.includes(file) && !started.has(file)).map(({ run }) => run);
        if (!includes(name, file) && (started.has(file) || runs.some(({ expected }) => expected.includes(file)))) return [`${dir}/${file}: the Vitest config of ${name} does not start it, and "notRead" does not give the reason`];
        if (lost.length > 0) return [`${dir}/${file}: ${lost.join(", ")} expects it for the address of a file, and Vitest does not start it. Use join(import.meta.dirname, ...)`];
        return started.has(file) ? [] : [`${dir}/${file}: no selection of ${name} starts it, and "notRead" does not give the reason`];
      });
    return [...measuring, ...unread];
  });
}

/** This function gives each selection that takes too long or has no time. `parts` holds the minutes of the numbered parts. */
function minuteFaults(lane: Lane, minutes: Readonly<Record<string, number>>, parts: readonly number[]): string[] {
  const uncut = runSelections(lane).filter((name) => select(lane, name).cut === undefined);
  const { targetMinutes = 100 } = lane;
  const work = [...parts, ...uncut.map((name) => minutes[name] ?? 0)];
  const hours = work.reduce((sum, one) => sum + one + START_MINUTES, 0) / RUNNERS / 60;
  return [
    ...uncut.flatMap((name) => {
      const time = minutes[name];
      if (time === undefined) return [`${name}: minutes does not give its time`];
      return time > targetMinutes ? [`${name}: it takes ${time} minutes, and the target is ${targetMinutes}. Give it a cut.`] : [];
    }),
    ...Object.keys(minutes).filter((name) => !uncut.includes(name)).map((name) => `${name}: minutes names it, and it is no selection with a time`),
    ...(hours * 60 > LANE_MINUTES ? [`the lane takes ${hours.toFixed(1)} hours with ${RUNNERS} runners, and the limit is ${LANE_MINUTES / 60}`] : []),
  ];
}

interface VitestConfig {
  readonly default: { readonly test?: { readonly include?: readonly string[]; readonly exclude?: readonly string[] } };
}

/** This function reads the test files of the Vitest config of each lane. A package with no config starts each test file. */
async function includedTests(lane: Lane): Promise<(name: string, file: string) => boolean> {
  const configs = new Map<string, VitestConfig["default"]["test"]>();
  for (const [name, { dir, vitestConfig = "vitest.config.ts" }] of Object.entries(lane.packages)) {
    const path = `${dir}/${vitestConfig}`;
    if (existsSync(path)) configs.set(name, ((await import(pathToFileURL(resolve(path)).href)) as VitestConfig).default.test);
  }
  return (name, file) => {
    const { include, exclude = [] } = configs.get(name) ?? {};
    return (include?.some((glob) => matchesGlob(file, glob)) ?? true) && !exclude.some((glob) => matchesGlob(file, glob));
  };
}

describe("the lane file of the mutation tests", () => {
  it("has a lane or a reason for each package", () => {
    const files = trackedFiles("packages/*.ts", "packages/*.tsx");
    const dirs = trackedFiles("packages/*/package.json").map(({ path }) => posix.dirname(path)).filter((dir) => dir.split("/").length === 2);
    assert.ok(dirs.length > 100, `${dirs.length} packages`);
    assert.deepEqual(laneGaps(laneOfDisk(), gapsOfDisk(), dirs, (dir) => codeLines(dir, files)), []);
  });

  it("has a lane or a reason for each source file of a package with a lane", () => {
    const paths = trackedFiles("packages/*.ts", "packages/*.tsx").map(({ path }) => path);
    assert.deepEqual(unmutatedFiles(laneOfDisk(), gapsOfDisk().notMutated, paths), []);
  });

  it("shows a source file that no lane mutates, and a reason that holds no file", () => {
    const lane = parseLane({ packages: { one: { dir: "packages/one", mutate: ["src/a.ts"] }, "one-rest": { dir: "packages/one", mutate: ["src/**/*.ts", "!src/a.ts", "!src/c.ts"] } } });
    const paths = ["packages/one/src/a.ts", "packages/one/src/b.ts", "packages/one/src/b.test.ts", "packages/one/src/index.ts", "packages/one/src/c.ts", "packages/one/src/page.tsx", "packages/two/src/d.ts"];
    const reason = (...files: string[]) => [{ reason: "a page", files }];
    assert.deepEqual(unmutatedFiles(lane, reason("packages/one/src/*.tsx", "packages/one/src/c.ts"), paths), []);
    assert.deepEqual(unmutatedFiles(lane, reason("packages/one/src/*.tsx", "packages/one/src/b.ts"), paths), [
      "packages/one/src/c.ts: no lane mutates it, and notMutated does not give the reason",
      "packages/one/src/b.ts: notMutated names it, and it holds no file without a lane",
    ]);
  });

  it("shows a package with no lane and no reason, and a reason that is not true now", () => {
    const lane = parseLane({ packages: { one: { dir: "packages/one", mutate: ["src/**/*.ts"], gate: 80 }, two: { dir: "packages/two", mutate: ["src/**/*.ts"] } } });
    const dirs = ["packages/one", "packages/two", "packages/wrap", "packages/new"];
    const gaps = (packages: readonly string[], lanes: readonly string[]) => ({ noLane: [{ reason: "a wrap", maxLines: 40, packages }], noGate: { reason: "new", lanes } });
    const files: TrackedFile[] = [
      { path: "packages/wrap/src/module.ts", text: "/**\n * A wrap.\n */\n\nexport const a = 1;\n// A note\nexport const b = 2;\n" },
      { path: "packages/wrap/src/module.test.ts", text: "test();\n" },
      { path: "packages/wrap/src/manifest.ts", text: "export const manifest = {};\n" },
    ];
    assert.equal(codeLines("packages/wrap", files), 2);
    assert.deepEqual(laneGaps(lane, gaps(["packages/wrap", "packages/new"], ["two"]), dirs, () => 40), []);
    assert.deepEqual(laneGaps(lane, gaps(["packages/wrap"], ["two"]), dirs, () => 40), ["packages/new: it has no lane in mutation.json, and noLane does not give the reason"]);
    const problems = laneGaps(lane, gaps(["packages/wrap", "packages/new", "packages/one", "packages/lost"], ["one", "three"]), dirs, (dir) => (dir === "packages/wrap" ? 41 : 0));
    assert.equal(problems.length, 5, problems.join("\n"));
    assert.match(problems.join("\n"), /wrap: it has 41 code lines[\s\S]*one: noLane names it, and it has a lane[\s\S]*lost: noLane names it, and it is not a package[\s\S]*one: noGate[\s\S]*three: noGate/);
  });

  it("has no more selections than one matrix of GitHub Actions can have", () => {
    const { length } = runSelections(laneOfDisk());
    assert.ok(length <= 256, `${length} selections. Join parts of a package, or raise targetMinutes.`);
  });

  it("has no address of a folder that the tool reads as an import of the index file", () => {
    const lane = laneOfDisk();
    assert.deepEqual([...new Set(folderAddresses(lane, trackedFiles("packages/*.ts"), existsSync))], []);
  });

  it("starts each test file that has no reason in notRead, and expects no other one", async () => {
    const lane = laneOfDisk();
    assert.deepEqual(unreadTests(lane, trackedFiles("packages/*.ts", "packages/*.tsx"), await includedTests(lane), costsOfDisk()), []);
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
    // The Vitest config of the lane leaves the test out
    const noPage = (_name: string, file: string): boolean => file !== "src/page.test.ts";
    assert.match(unreadTests(laneOf({ notRead: { "src/text.test.ts": "it reads only text" } }), files, noPage).join("\n"), /page\.test\.ts: the Vitest config of one does not start it/);
    // The part b expects the test for the address of the page, and Vitest starts it only for the part a
    const problems = unreadTests(laneOf({ gateOver: "package", parts: { a: ["src/a.ts"], b: ["src/b.ts"] } }), files);
    assert.equal(problems.length, 2, problems.join("\n"));
    assert.match(problems.join("\n"), /page\.test\.ts: one\.b expects it for the address of a file/);
    // A numbered part has only its own files, so the same fault shows for the second part of a cut
    const cut = unreadTests(laneOf({ gateOver: "package", cuts: { all: { files: ["src/**/*.ts"], count: 2 } } }), files);
    assert.match(cut.join("\n"), /page\.test\.ts: one\.all\.2 expects it for the address of a file/);
    // A test of the bytes of the source reads the code that the mutation tool adds, also when "notRead" names it
    const heap = (text: string): TrackedFile[] => [...files.filter(({ path }) => !path.endsWith("page.test.ts")), { path: "packages/one/src/heap.test.ts", text }];
    const notRead = { "src/text.test.ts": "it reads only text", "src/heap.test.ts": "it counts bytes" };
    assert.deepEqual(unreadTests(laneOf({ notRead }), heap('const ARM = "bench/heap-arm.ts";')), []);
    assert.match(unreadTests(laneOf({ notRead }), heap('import { a } from "./a.js";\nconst ARM = "bench/heap-arm.ts";')).join("\n"), /^packages\/one\/src\/heap\.test\.ts: it measures the source in a new process/);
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
    assert.deepEqual(problemsOf(laneOfDisk(), filesOf, existsSync, (path) => lines.get(path) ?? 0, gapsOfDisk().noGate.lanes), []);
  });

  it("holds each part of a cut under the target of the lane, under its cost map", () => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ["node_modules/@mark1russell7/rigor-mutation/build/cli.js", "cost-check"], { encoding: "utf8" });
    assert.equal(status, 0, stdout + stderr);
    // With no cut in the lane, the check reads nothing. Thus the test names one part of each cut package.
    assert.match(stdout, /compiler\.all\.1:[\s\S]*datastore\.all\.1:/);
    const parts = [...stdout.matchAll(/with an estimate of (\d+) minutes/g)].map(([, minutes]) => Number(minutes));
    const lane = laneOfDisk();
    // A new text of the tool must not read as a time of zero
    assert.equal(parts.length, runSelections(lane).filter((name) => select(lane, name).cut !== undefined).length);
    assert.deepEqual(minuteFaults(lane, gapsOfDisk().minutes.selections, parts), []);
  });

  it("shows a selection with no minutes, one that is too long and a lane that does not end in a day", () => {
    const lane = parseLane({ targetMinutes: 20, packages: { one: { dir: "one", mutate: ["src/**/*.ts"] }, two: { dir: "two", mutate: ["src/**/*.ts"] } } });
    assert.deepEqual(minuteFaults(lane, { one: 20, two: 3 }, []), []);
    const faults = minuteFaults(lane, { one: 21, old: 2 }, [4_000]).join("\n");
    assert.match(faults, /one: it takes 21 minutes[\s\S]*two: minutes does not give its time[\s\S]*old: minutes names it[\s\S]*the lane takes 22\.4 hours/);
  });

  it("has a gate for each lane after the last day without one", () => {
    const { until, lanes } = gapsOfDisk().noGate;
    assert.ok(lanes.length === 0 || new Date().toISOString().slice(0, 10) <= until, `${lanes.length} lanes have no gate, and the last day was ${until}. Load the logs of the last five nightly gate jobs, and start: node scripts/mutation-nights.ts floors --write <log>...`);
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
