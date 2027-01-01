/**
 * The tests of the generated procedures of the entry `/select` of `@mark1russell7/conventions`: the choice of the jobs,
 * the scripts and the test files of a change. The cases have the main procedures and each procedure with an effect. Each of them
 * gives the value of its function, through JSON. All procedures come from the one generator.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { gitFixtures } from "@mark1russell7/rigor-testkit/git-fixture";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import * as home from "@mark1russell7/conventions/select";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import fc from "fast-check";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import unwrapped from "../wraps.unwrapped.json" with { type: "json" };
import { conventionsModule, conventionsSelectManifest } from "./module.js";

const registry = createRegistry(conventionsModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["conventions", "select", name];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

const PATHS = ["packages/a/src/a.ts", "packages/a/src/a.test.ts", "packages/b/src/b.ts", "packages/b/src/b.test.ts", "docs/guide.md"];
const PACKAGES = [
  { id: "packages/a", name: "@s/a", private: false, deps: [] },
  { id: "packages/b", name: "@s/b", private: false, deps: ["packages/a"] },
];
const LOADS = { "packages/a/src/a.test.ts": ["packages/a/src/a.ts"], "packages/b/src/b.test.ts": ["packages/b/src/b.ts", "packages/a/src/a.ts"] };
const TESTS = Object.entries(LOADS).map(([path, loads]) => ({ path, loads: [path, ...loads], inputs: path.includes("/a/") ? ["docs/**"] : [] }));

/** The input of `selectWork` as JSON data. `asHome` gives the same input with the sets that the function takes. */
const work = (paths: readonly string[]) => ({
  base: "a".repeat(40),
  head: "b".repeat(40),
  root: "",
  files: paths.map((path) => ({ path, status: "M" })),
  packages: PACKAGES,
  jobs: [{ workflow: ".github/workflows/ci.yml", job: "docs", packages: "none" as const, paths: ["docs/**"] }],
  global: [{ glob: "tsconfig.base.json", reason: "each package reads it" }],
  scripts: { scripts: [{ name: "lint", paths: ["**/*.ts"] }], packageScripts: [{ name: "build", paths: ["src/**"] }], unread: ["docs/**"] },
  tests: { reach: { tests: TESTS } },
});
const asHome = (input: ReturnType<typeof work>): home.WorkInput => ({ ...input, tests: { reach: { tests: TESTS.map((test) => ({ ...test, loads: new Set(test.loads) })) } } });

/** The record of the files that one test read. */
const TRACED = { format: "test-inputs/1", test: "packages/a/src/a.test.ts", files: ["docs/guide.md"], folders: ["docs"] };
const CHANGES = [{ path: "packages/b/src/b.ts" }, { path: "docs/guide.md" }];
const TABLE = home.reachTable(TESTS.map((test) => ({ ...test, loads: new Set(test.loads) })));
const CONFIG = { path: "package.json", before: '{"scripts":{"lint":"a"}}', after: '{"scripts":{"lint":"b"}}' };

/** One call of each procedure of the choice: the input, and the value of the function of the home. */
const CASES: Readonly<Record<string, readonly [input: unknown, value: unknown]>> = {
  selectWork: [{ input: work(["packages/a/src/a.ts"]) }, home.selectWork(asHome(work(["packages/a/src/a.ts"])))],
  selectReach: [{ input: { tests: TESTS, changes: CHANGES } }, home.selectReach({ tests: TESTS.map((test) => ({ ...test, loads: new Set(test.loads) })), changes: CHANGES })],
  selectScripts: [
    { input: { files: ["docs/guide.md"], scripts: [{ name: "lint", paths: ["**/*.ts"] }], packages: [] } },
    home.selectScripts({ files: ["docs/guide.md"], scripts: [{ name: "lint", paths: ["**/*.ts"] }], packages: [] }),
  ],
  configFacts: [{ texts: CONFIG }, home.configFacts(CONFIG)],
  reachTable: [{ tests: TESTS }, TABLE],
  isReachTable: [{ value: TABLE }, true],
  testOfSnapshot: [{ path: "src/__snapshots__/a.test.ts.snap" }, "src/a.test.ts"],
};

describe("the generated procedures of the choice of a change", () => {
  it.each(Object.entries(CASES))("conventions.select.%s gives the value of its function", async (name, [input, value]) => {
    expect(value).toBeDefined();
    expect(await call(name, input)).toEqual(asJson(value));
  });

  it("have a procedure or a decision for each function of the entry", () => {
    const functions = Object.entries(home).filter(([, value]) => typeof value === "function").map(([name]) => name);
    const decisions = Object.keys(unwrapped.homes["@mark1russell7/conventions/select"]);
    expect([...conventionsSelectManifest.procedures.map(({ name }) => name), ...decisions].sort()).toEqual(functions.sort());
  });

  it("read nothing, except the traced records, the event of a pull request and git, which a host root limits", () => {
    const readers = conventionsSelectManifest.procedures.filter(({ effects }) => (effects?.reads?.length ?? 0) > 0 || (effects?.writes?.length ?? 0) > 0);
    expect(readers.map(({ name }) => name).sort()).toEqual(["pullRequestChange", "readTraced", "selectFromGit"]);
    for (const { name, fsRoot } of readers) expect(fsRoot, name).toBeDefined();
  });

  it("give each test and each script with the file that selects it", async () => {
    const choice = await call<home.WorkChoice>("selectWork", { input: work(["packages/a/src/a.ts"]) });
    expect(choice.everything).toBe(false);
    expect(choice.tests.map(({ path, via, way }) => [path, via, way])).toEqual([
      ["packages/a/src/a.test.ts", "packages/a/src/a.ts", "import"],
      ["packages/b/src/b.test.ts", "packages/a/src/a.ts", "import"],
    ]);
    expect(choice.jobs).toMatchObject([{ job: "docs", run: false }]);
    expect(choice.scripts.find(({ name }) => name === "lint")).toMatchObject({ run: true, because: { kind: "paths", files: ["packages/a/src/a.ts"] } });
  });

  it("select everything for a file that no rule places", async () => {
    const choice = await call<home.WorkChoice>("selectWork", { input: work(["packages/a/src/a.ts", "strange.bin"]) });
    expect(choice.everything).toBe(true);
    expect(choice.unplaced.map(({ path }) => path)).toEqual(["strange.bin"]);
    expect(choice.jobs.every(({ run }) => run) && choice.scripts.every(({ run }) => run)).toBe(true);
    expect(choice.tests).toHaveLength(choice.testCount);
  });

  it("give the same choice as the function for each set of changes", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uniqueArray(fc.constantFrom(...PATHS, "tsconfig.base.json", "strange.bin")), async (paths) => {
        expect(await call("selectWork", { input: work(paths) })).toEqual(asJson(home.selectWork(asHome(work(paths)))));
      }),
      { seed: seedOf("conventions: select work"), numRuns: 100 },
    );
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "@procedures/conventions, the choice of a change",
    registry,
    capture: captureTelemetry(),
    cases: [
      { path: ["conventions", "select", "selectWork"], input: { input: work(["secret-file.ts"]) }, secret: "secret-file" },
      { path: ["conventions", "select", "selectWork"], input: { input: { files: "secret-file" } }, error: "VALIDATION_ERROR", secret: "secret-file" },
    ],
  },
);

describe("the procedures that read files or git", () => {
  const fixtures = gitFixtures("procedures-conventions-select-");
  let root = "";
  let base = "";
  beforeAll(() => {
    const manifest = (name: string) => ({ name, version: "1.0.0" });
    root = fixtures.fixture({ "package.json": { name: "root", private: true }, "pnpm-workspace.yaml": "packages:\n  - packages/*\n", "packages/a/package.json": manifest("@s/a"), "packages/b/package.json": manifest("@s/b"), "packages/a/src/a.ts": "export const a = 1;\n" });
    fixtures.commitAll(root);
    base = fixtures.commitOf(root);
    fixtures.write(root, { "packages/a/src/a.ts": "export const a = 2;\n" });
    fixtures.git(root, "commit", "-qam", "a change");
  });
  afterEach(() => void (vi.unstubAllEnvs(), vi.restoreAllMocks()));
  afterAll(() => fixtures.remove());

  it("selectFromGit gives the packages of the change between two commits", async () => {
    const input: home.GitSelectInput = { cwd: root, base, head: "HEAD", root: "" };
    const value = await call("selectFromGit", { input });
    expect(value).toEqual(asJson(home.selectFromGit(input)));
    expect(JSON.stringify(value)).toContain("packages/a/src/a.ts");
  });

  it("pullRequestChange gives the paths and the added lines of a pull request, and nothing for a push", async () => {
    const event = join(fixtures.fixture({ "event.json": { pull_request: { number: 1 } } }), "event.json");
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.stubEnv("GITHUB_EVENT_PATH", event);
    vi.stubEnv("GITHUB_EVENT_NAME", "pull_request");
    expect(await call("pullRequestChange", {})).toEqual({ paths: ["packages/a/src/a.ts"], added: ["export const a = 2;"] });
    vi.stubEnv("GITHUB_EVENT_NAME", "push");
    expect(await call("pullRequestChange", {})).toBeNull();
  });

  it("readTraced gives the files and the folders that each test read, as pairs in JSON", async () => {
    const folder = fixtures.fixture({ "0.json": TRACED });
    const value = await call<[string, { files: string[]; folders: string[] }][]>("readTraced", { folder });
    expect(value).toEqual([...home.readTraced(folder)].map(([test, { files, folders }]) => [test, { files: [...files], folders: [...folders] }]));
    expect(value).toEqual([["packages/a/src/a.test.ts", { files: ["docs/guide.md"], folders: ["docs"] }]]);
  });
});
