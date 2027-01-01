/**
 * The tests of `@procedures/files`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/files";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootDecisionOf } from "@procedures/fs/module";
import { filesManifest, filesModule } from "./module.js";

const registry = createRegistry(filesModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["files", name], input, { registry }), ["files", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/files", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("matchesGlob", { path: "src/a/b.ts", glob: "src/**/*.ts" })).toBe(true);
    expect(await call("globBase", { glob: "src/a/*.ts" })).toBe(home.globBase("src/a/*.ts"));
    expect(await call("joinUrlPath", { parts: ["/client/", "guide", "a/"] })).toBe(home.joinUrlPath("/client/", "guide", "a/"));
    expect(await call("expandHome", { path: "~/a", home: "/home/u" })).toBe(home.expandHome("~/a", "/home/u"));
    expect(await call("statMode", { mode: "644" })).toBe(home.statMode("644"));
  });

  it("walks a folder on disk", async () => {
    const folder = mkdtempSync(join(tmpdir(), "files-wrap-"));
    try {
      mkdirSync(join(folder, "src"));
      writeFileSync(join(folder, "src", "a.ts"), "");
      const options = { root: folder, include: ["**/*.ts"] };
      expect(await call("findFiles", { options })).toEqual(home.findFiles(options));
      expect(await call("findEntries", { options })).toEqual(home.findEntries(options));
      expect(await call("findUp", { name: "src", from: join(folder, "src") })).toBe(join(folder, "src"));
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  it("declares each walk of the disk as a read of files, which a host root refuses", () => {
    const generated = ["findEntries", "findEntriesAsync", "findFiles", "findFilesAsync", "findUp"];
    const walks = [...generated, "findEntriesReport"];
    for (const procedure of filesModule.procedures) {
      const name = procedure.path[1] ?? "";
      expect(rootDecisionOf(procedure).kind, name).toBe(walks.includes(name) ? "refused" : "unchanged");
    }
    const reads = Object.fromEntries(filesManifest.procedures.map(({ name, effects }) => [name, effects?.reads ?? []]));
    for (const name of generated) expect(reads[name], name).toEqual(["fs"]);
    expect([reads["expandHome"], reads["resolvePath"]]).toEqual([["env"], ["env"]]);
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), fc.string(), async (path, glob) => {
        expect(await call("isGlob", { pattern: glob })).toEqual(asJson(home.isGlob(glob)));
        expect(await call("withEndSlash", { path })).toBe(home.withEndSlash(path));
        expect(await call("withoutEndSlash", { path })).toBe(home.withoutEndSlash(path));
      }),
      { seed: seedOf("files: generated inputs"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["matchesGlob", { path: "a" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(filesManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...filesManifest.procedures, ...filesManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure of the root entry: 24 procedures, 5 exemptions", () => {
    expect(filesManifest.procedures).toHaveLength(24);
    expect(filesManifest.exempt.map(({ name }) => name).sort()).toEqual([
      "compileIgnore",
      "globToRegExp",
      "isIgnored",
      "isIgnoredPath",
      "walk",
    ]);
    for (const procedure of filesManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["files"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { path: SECRET };
  const PATH = ["files", "withEndSlash"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "files.withEndSlash");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("files.withEndSlash");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
