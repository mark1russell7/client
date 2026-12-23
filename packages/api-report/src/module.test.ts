/**
 * The tests of `@procedures/api-report`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/api-report";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { apiReportManifest, apiReportModule } from "./module.js";

const registry = createRegistry(apiReportModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["apiReport", name], input, { registry }), ["apiReport", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A temporary folder for the procedures that read files. */
const folder = mkdtempSync(join(tmpdir(), "procedures-api-report-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("@procedures/api-report", () => {
  it("gives the same value as the function of the home", async () => {
    const before = "a\nb\nc\n";
    const after = "a\nd\nc\n";
    expect(await call("unifiedDiff", { before, after })).toEqual(asJson(home.unifiedDiff(before, after)));
    expect(await call("patternMatch", { pattern: "./*", subpath: "./x" })).toBe("x");
    expect(await call("declarationPathOf", { path: "./dist/index.js" })).toEqual(asJson(home.declarationPathOf("./dist/index.js")));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom("a", "b", "c")), fc.array(fc.constantFrom("a", "b", "c")), async (before, after) => {
        expect(await call("diffLines", { before, after })).toEqual(asJson(home.diffLines(before, after)));
        expect(await call("unifiedDiff", { before: before.join("\n"), after: after.join("\n") })).toEqual(asJson(home.unifiedDiff(before.join("\n"), after.join("\n"))));
        expect(await call("byCode", { a: before.join(""), b: after.join("") })).toBe(home.byCode(before.join(""), after.join("")));
      }),
      { seed: seedOf("api-report: generated inputs"), numRuns: 100 },
    );
  });

  it("reports the public API of a package folder", async () => {
    writeFileSync(join(folder, "package.json"), JSON.stringify({ name: "sample", version: "1.0.0", type: "module", exports: { ".": { types: "./index.d.ts", default: "./index.js" } } }));
    writeFileSync(join(folder, "index.d.ts"), "/** The sum of two numbers. */\nexport declare function add(a: number, b: number): number;\n");
    writeFileSync(join(folder, "index.js"), "export const add = (a, b) => a + b;\n");
    const report = await call("packageReport", { dir: folder });
    expect(JSON.stringify(report)).toContain("export declare function add(a: number, b: number): number;");
    expect(report).toEqual(asJson(home.packageReport(folder)));
    expect(await call("readConfig", { root: folder })).toEqual(asJson(home.readConfig(folder)));
  });

  it("refuses, under a file root, each procedure whose input can name a file outside the root", () => {
    const refused = apiReportModule.procedures.filter((procedure) => (procedure.metadata as { fsRoot?: { refuse?: string } }).fsRoot?.refuse !== undefined);
    expect(refused.map(({ path }) => path.at(-1)).sort()).toEqual(["apiReport", "entriesOf", "globFolders", "packageFolders", "reportFolders", "runReports"]);
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["byCode", { a: "a" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(apiReportManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...apiReportManifest.procedures, ...apiReportManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 26 procedures, 3 exemptions", () => {
    expect(apiReportModule.procedures).toHaveLength(26);
    expect(apiReportManifest.exempt.map(({ name }) => name).sort()).toEqual(["globToRegExp", "referencePage", "runCli"]);
    for (const procedure of apiReportManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["apiReport"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { a: SECRET, b: "b" };
  const PATH = ["apiReport", "byCode"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "apiReport.byCode");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("apiReport.byCode");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
