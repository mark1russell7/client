/**
 * The tests of `@procedures/package-id`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/package-id";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { packageIdManifest, packageIdModule } from "./module.js";

const registry = createRegistry(packageIdModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["packageId", name], input, { registry }), ["packageId", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/package-id", () => {
  it("gives the same value as the function of the home", async () => {
    const text = "pkg:npm/%40scope/name@1.2.3";
    expect(await call("parsePurl", { text })).toEqual(asJson(home.parsePurl(text)));
    const purl = home.parsePurl(text)!;
    expect(await call("normalizePurl", { purl })).toEqual(asJson(home.normalizePurl(purl)));
    expect(await call("compareSemver", { a: "1.2.0", b: "1.10.0" })).toBe(home.compareSemver("1.2.0", "1.10.0"));
    const vers = await call<home.Vers>("parseVers", { text: "vers:npm/>=1.0.0|<2.0.0" });
    expect(await call("versContains", { vers, version: "1.4.0" })).toBe(true);
    expect(await call("versContains", { vers, version: "2.0.0" })).toBe(false);
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), fc.string(), async (a, b) => {
        expect(await call("parsePurl", { text: a })).toEqual(asJson(home.parsePurl(a)));
        expect(await call("compareSemver", { a, b })).toEqual(asJson(home.compareSemver(a, b)));
        expect(await call("parseVers", { text: b })).toEqual(asJson(home.parseVers(b)));
      }),
      { seed: seedOf("package-id: generated inputs"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["compareSemver", { a: "1.0.0" }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(packageIdManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...packageIdManifest.procedures, ...packageIdManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 26 procedures of the root entry, 0 exemptions", () => {
    expect(packageIdManifest.procedures).toHaveLength(26);
    expect(packageIdManifest.exempt.map(({ name }) => name).sort()).toEqual([]);
    for (const procedure of packageIdManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["packageId"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { text: `pkg:npm/${SECRET}@1.0.0` };
  const PATH = ["packageId", "parsePurl"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "packageId.parsePurl");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("packageId.parsePurl");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
