/**
 * The tests of `@procedures/conventions`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/conventions";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { conventionsManifest, conventionsModule } from "./module.js";

const registry = createRegistry(conventionsModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["conventions", name], input, { registry }), ["conventions", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A temporary folder for the procedures that read files. */
const folder = mkdtempSync(join(tmpdir(), "procedures-conventions-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("@procedures/conventions", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("minorOf", { version: "1.2.3" })).toEqual([1, 2]);
    expect(await call("minorOf", { version: "no version" })).toEqual(asJson(home.minorOf("no version")));
    expect(await call("npmUrl", { name: "@s/a", version: "1.0.0" })).toBe(home.npmUrl("@s/a", "1.0.0"));
    expect(await call("isPinned", { spec: "actions/checkout@v4", fullSha: true })).toBe(false);
    const homes = home.findHomes("seeded random numbers");
    expect(homes.length).toBeGreaterThan(0);
    expect(await call("findHomes", { query: "seeded random numbers" })).toEqual(asJson(homes));
  });

  it("gives the value of the home for generated inputs", async () => {
    const part = fc.nat(50);
    await fc.assert(
      fc.asyncProperty(fc.constantFrom("@s/a", "b"), part, part, part, fc.integer({ min: 1, max: 3 }), async (name, major, minor, patch, packageCount) => {
        const version = `${major}.${minor}.${patch}`;
        expect(await call("minorOf", { version })).toEqual([major, minor]);
        expect(await call("tagName", { name, version, packageCount })).toBe(home.tagName(name, version, packageCount));
        expect(await call("scheduleMinute", { repository: name, file: `${version}.yml` })).toBe(home.scheduleMinute(name, `${version}.yml`));
      }),
      { seed: seedOf("conventions: generated inputs"), numRuns: 100 },
    );
  });

  it("reads the files of a repository, and gives the result of a rule on it", async () => {
    writeFileSync(join(folder, "pnpm-workspace.yaml"), "packages:\n  - packages/*\n");
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "root", private: true }));
    mkdirSync(join(folder, "packages", "a"), { recursive: true });
    writeFileSync(join(folder, "packages", "a", "package.json"), JSON.stringify({ name: "@s/a", dependencies: { b: "github:o/b" } }));
    writeFileSync(join(folder, "tsconfig.json"), "// a comment\n{ \"files\": [] }\n");
    expect(await call("workspaceGlobs", { root: folder })).toEqual(["packages/*"]);
    expect(await call("readJsonc", { file: join(folder, "tsconfig.json") })).toEqual({ files: [] });
    expect(await call("packageFolders", { root: folder })).toEqual(asJson(home.packageFolders(folder)));
    const options = { root: folder, only: ["pinned-git-deps"], today: "2026-01-01", env: {} };
    const result = home.runChecks(options);
    expect(result.rules.map(({ id, status }) => [id, status])).toEqual([["pinned-git-deps", "break"]]);
    expect(await call("runChecks", { options })).toEqual(asJson(result));
  });

  it("refuses, under a file root, each procedure whose input can name a file outside the root", () => {
    const refused = conventionsModule.procedures.filter((procedure) => (procedure.metadata as { fsRoot?: { refuse?: string } }).fsRoot?.refuse !== undefined);
    expect(refused.map(({ path }) => path.at(-1)).sort()).toEqual([
      "fixRepository",
      "globFolders",
      "isServerPackage",
      "mergeViews",
      "packageFolders",
      "publishedPackages",
      "pullRequestChange",
      "reportFolders",
      "repositoryIsPublic",
      "runChecks",
      "runFix",
      "selectFromGit",
      "templateTexts",
    ]);
  });

  it("names the effects of each procedure that reads files, writes files or starts a program", () => {
    const effects = Object.fromEntries(conventionsManifest.procedures.flatMap(({ name, effects: { reads = [], writes = [] } = {} }) => (reads.length + writes.length === 0 ? [] : [[name, [reads.join(" "), writes.join(" ")]]])));
    const all = "fs process network clock env";
    expect(effects).toEqual({
      fixRepository: [all, "fs"],
      globFolders: ["fs", ""],
      hasFile: ["fs", ""],
      isServerPackage: ["fs", ""],
      licenseFileOf: ["fs", ""],
      mergeViews: ["fs process env", "fs"],
      packageFolders: ["fs", ""],
      publishedPackages: ["fs", ""],
      readConfig: ["fs", ""],
      readJsonc: ["fs", ""],
      readOverlay: ["fs", ""],
      repositoryIsPublic: ["fs", ""],
      runChecks: [all, ""],
      runFix: [all, "fs"],
      templateTexts: ["fs", ""],
      workspaceGlobs: ["fs", ""],
    });
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["tagName", { name: "@s/a" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(conventionsManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...conventionsManifest.procedures, ...conventionsManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("gives the raw loops of a source text, and the breaks of the loops with no valid marker", async () => {
    const text = 'const note = "setInterval(";\nsetInterval(() => poll(), 1000);\n';
    const today = "2026-01-02";
    expect(home.rawLoops(text)).toEqual([{ line: 2, kind: "interval" }]);
    expect(await call("rawLoops", { text })).toEqual(asJson(home.rawLoops(text)));
    expect(home.rawLoopBreaks("src/a.ts", text, today)).toHaveLength(1);
    expect(await call("rawLoopBreaks", { file: "src/a.ts", text, today })).toEqual(asJson(home.rawLoopBreaks("src/a.ts", text, today)));
    expect(await call("maskText", { text })).toBe(home.maskText(text));
    expect(home.maskText(text)).toHaveLength(text.length);
  });

  it("keeps each procedure of the root entry: 175 procedures, 22 exemptions", () => {
    expect(conventionsManifest.procedures).toHaveLength(175);
    expect(conventionsManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "callPermissionsRule",
      "createContext",
      "defaultOptions",
      "githubFetch",
      "globToRegExp",
      "installHook",
      "npmLookup",
      "npmManifests",
      "parseConfig",
      "parseRuleConfig",
      "prePush",
      "publishedMinorRule",
      "runCli",
      "runGit",
      "runGitShow",
      "runPrePushArgs",
      "securityBumpsRule",
      "sharedDocsRule",
      "showFiles",
      "signaturesOf",
      "steLint",
      "unreleasedChangeRule",
    ]);
    for (const procedure of conventionsManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["conventions"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { name: SECRET, version: "1.0.0", packageCount: 2 };
  const PATH = ["conventions", "tagName"];
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  it("gives a client span and a server span, with no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    await client.call<unknown, unknown>(pathToMethod(PATH), INPUT);
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "conventions.tagName");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("conventions.tagName");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
