/**
 * The tests of `@procedures/market`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/market";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { marketManifest, marketModule } from "./module.js";

const registry = createRegistry(marketModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["market", name], input, { registry }), ["market", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/market", () => {
  it("gives the same value as the function of the home", async () => {
    for (const text of ["036000291452", "0360-0029-1452", "not a code"]) expect(await call("parseGtin", { text })).toEqual(asJson(home.parseGtin(text)));
    expect(await call("gtinCheckDigit", { body: "03600029145" })).toBe(home.gtinCheckDigit("03600029145"));
    const size = "24 ct / 16.9 fl oz";
    expect(await call("parseSize", { text: size })).toEqual(asJson(home.parseSize(size)));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.string(), async (text) => {
        expect(await call("foldCode", { text })).toBe(home.foldCode(text));
        expect(await call("parseGtin", { text })).toEqual(asJson(home.parseGtin(text)));
      }),
      { seed: seedOf("market: generated inputs"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["foldCode", { text: 7 }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(marketManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...marketManifest.procedures, ...marketManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 33 procedures of the root entry, 0 exemptions", () => {
    expect(marketManifest.procedures).toHaveLength(33);
    expect(marketManifest.exempt.map(({ name }) => name).sort()).toEqual([]);
    for (const procedure of marketManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["market"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { text: SECRET };
  const PATH = ["market", "foldCode"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "market.foldCode");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("market.foldCode");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
