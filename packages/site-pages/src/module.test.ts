/**
 * The tests of `@procedures/site-pages`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/site-pages";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { sitePagesManifest, sitePagesModule } from "./module.js";

const registry = createRegistry(sitePagesModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["sitePages", name], input, { registry }), ["sitePages", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A temporary folder for the procedures that read files. */
const folder = mkdtempSync(join(tmpdir(), "procedures-site-pages-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("@procedures/site-pages", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("parseVersion", { version: "1.2.0-rc.1" })).toEqual({ major: 1, minor: 2, patch: 0, prerelease: ["rc", "1"] });
    expect(await call("parseVersion", { version: "no version" })).toEqual(asJson(home.parseVersion("no version")));
    expect(await call("routeFiles", { route: { path: "docs/a" } })).toEqual(["docs/a.html", "docs/a/index.html"]);
    const markdown = "# @s/a\n\n## 1.1.0\n\n### Minor Changes\n\n- One.\n";
    expect(await call("parseChangelog", { markdown })).toEqual(asJson(home.parseChangelog(markdown)));
    const pages = ["https://example.com/", { url: "https://example.com/a", lastmod: "2026-01-02" }];
    expect(await call("sitemapXml", { pages })).toBe(home.sitemapXml(pages));
  });

  it("gives the value of the home for generated inputs", async () => {
    const version = fc.tuple(fc.nat(30), fc.nat(30), fc.nat(30)).map((parts) => parts.join("."));
    await fc.assert(
      fc.asyncProperty(version, version, fc.string({ maxLength: 20 }), async (a, b, text) => {
        expect(await call("compareVersions", { a, b })).toBe(home.compareVersions(a, b));
        expect(await call("slugOf", { text })).toBe(home.slugOf(text));
      }),
      { seed: seedOf("site-pages: generated inputs"), numRuns: 100 },
    );
  });

  it("reads the changelogs of a repository, and writes the file of its measures", async () => {
    mkdirSync(join(folder, "packages", "a"), { recursive: true });
    writeFileSync(join(folder, "packages", "a", "package.json"), JSON.stringify({ name: "@s/a", version: "1.1.0" }));
    writeFileSync(join(folder, "packages", "a", "CHANGELOG.md"), "# @s/a\n\n## 1.1.0\n\n- One.\n");
    const read = await call<home.ChangelogSource[]>("readChangelogs", { repoDir: folder });
    expect(read.map(({ name }) => name)).toEqual(["@s/a"]);
    expect(read).toEqual(asJson(home.readChangelogs(folder)));
    const at = "2026-01-02T03:04:05.000Z";
    const input = { project: "sample", at, commit: "a".repeat(40), measures: [{ id: "packages", value: 1 }] } satisfies home.KpiInput;
    const file = await call<string>("writeKpi", { out: folder, input, now: Date.parse(at) });
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual(asJson(home.kpiFile(input, Date.parse(at))));
  });

  it("refuses, under a file root, each procedure whose input can name a file outside the root", () => {
    const refused = sitePagesModule.procedures.filter((procedure) => (procedure.metadata as { fsRoot?: { refuse?: string } }).fsRoot?.refuse !== undefined);
    expect(refused.map(({ path }) => path.at(-1)).sort()).toEqual(["build", "globFiles", "readChangelogs", "readReleases", "readStatusBoard", "siteFonts"]);
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["compareVersions", { a: "1.0.0" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(sitePagesManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...sitePagesManifest.procedures, ...sitePagesManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 107 procedures, 12 exemptions", () => {
    expect(sitePagesManifest.procedures).toHaveLength(107);
    expect(sitePagesManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "answerRequest",
      "fontPreloadPlugin",
      "githubGreenRun",
      "githubOpenWork",
      "githubReleaseLag",
      "githubReleases",
      "npmPublishTimes",
      "parseBuildArgs",
      "prerenderRoutes",
      "renderImages",
      "runCli",
      "staticSitePlugin",
    ]);
    for (const procedure of sitePagesManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["sitePages"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { text: SECRET };
  const PATH = ["sitePages", "slugOf"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "sitePages.slugOf");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("sitePages.slugOf");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
