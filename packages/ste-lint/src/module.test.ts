/**
 * The tests of `@procedures/ste-lint`. Each procedure gives the value of the function of the home.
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
import * as home from "@mark1russell7/ste-lint";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { steLintManifest, steLintModule } from "./module.js";

const registry = createRegistry(steLintModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["steLint", name], input, { registry }), ["steLint", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

/** A temporary folder for the procedures that read files. */
const folder = mkdtempSync(join(tmpdir(), "procedures-ste-lint-"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("@procedures/ste-lint", () => {
  it("gives the same value as the function of the home", async () => {
    const config = home.resolveConfig({}, { root: "" });
    const text = "You should do it; e.g. this.";
    expect(await call("resolveConfig", { file: {}, options: { root: "" } })).toEqual(asJson(config));
    const findings = home.lintText(text, "a.md", config);
    expect(findings.map(({ ruleId }) => ruleId)).toEqual(["modal-verb", "semicolon", "latin-abbreviation"]);
    expect(await call("lintText", { text, path: "a.md", config: asJson(config) })).toEqual(asJson(findings));
    const summary = home.summarize(findings, 1);
    expect(await call("summarize", { findings, files: 1 })).toEqual(asJson(summary));
    expect(await call("formatText", { findings, summary })).toBe(home.formatText(findings, summary));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), fc.constantFrom("a.md", "a.ts", "a.tsx"), async (text, path) => {
        const config = home.resolveConfig({}, { root: "" });
        expect(await call("lintText", { text, path, config: asJson(config) })).toEqual(asJson(home.lintText(text, path, config)));
        expect(await call("extractCode", { text, path })).toEqual(asJson(home.extractCode(text, path)));
        expect(await call("isRuleId", { value: text })).toBe(home.isRuleId(text));
      }),
      { seed: seedOf("ste-lint: generated inputs"), numRuns: 100 },
    );
  });

  it("gives the voice of a text", async () => {
    const text = "The daemon starts the job. The job is started by the daemon. Start the job.";
    const voice = home.textVoice(text);
    expect(await call("textVoice", { text })).toEqual(asJson(voice));
    // The value tells a passive sentence from an active one, so it changes with the text
    expect(voice).not.toEqual(home.textVoice("The daemon starts the job."));
  });

  it("reads the configuration of a folder", async () => {
    writeFileSync(join(folder, home.CONFIG_FILE_NAME), JSON.stringify({ rules: { semicolon: "off" } }));
    const config = await call<home.ResolvedConfig>("loadConfig", { options: { cwd: folder } });
    expect(config.rules.semicolon).toBe("off");
    expect(config).toEqual(asJson(home.loadConfig({ cwd: folder })));
    expect(await call("findConfigFile", { cwd: folder })).toBe(home.findConfigFile(folder));
  });

  it("refuses, under a file root, each procedure whose input can name a file outside the root", () => {
    const refused = steLintModule.procedures.filter((procedure) => (procedure.metadata as { fsRoot?: { refuse?: string } }).fsRoot?.refuse !== undefined);
    expect(refused.map(({ path }) => path.at(-1)).sort()).toEqual(["findConfigFile", "loadConfig"]);
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["lintText", { text: "a", path: "a.md" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(steLintManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...steLintManifest.procedures, ...steLintManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 17 procedures, 3 exemptions", () => {
    expect(steLintModule.procedures).toHaveLength(17);
    expect(steLintManifest.exempt.map(({ name }) => name).sort()).toEqual(["buildLexicon", "getRule", "runCli"]);
    for (const procedure of steLintManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["steLint"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { value: SECRET };
  const PATH = ["steLint", "isRuleId"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "steLint.isRuleId");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("steLint.isRuleId");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
