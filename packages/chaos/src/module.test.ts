/**
 * The tests of `@procedures/chaos`. Each procedure gives the value of the function of the home.
 * A property test compares the two, with a seed from `rigor-generators`. The telemetry tests hold
 * the client span and the server span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/rigor-chaos";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import { chaosManifest, chaosModule } from "./module.js";

const registry = createRegistry(chaosModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["chaos", name], input, { registry }), ["chaos", name])) as T;

/** The value of a function of the home, as a call over HTTP gives it: through JSON, with `null` for `undefined`. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value ?? null)) as unknown;

describe("@procedures/chaos", () => {
  it("gives the same value as the function of the home", async () => {
    const spec: home.FaultSpec = { connections: 2, perConnection: 2, kinds: { delay: 1, cut: 1 }, within: { byte: 1000 } };
    const plan = await call("faultPlan", { spec, seed: 7 });
    expect(plan).toEqual(asJson(home.faultPlan(spec, 7)));
    expect(await call("checkFaultPlan", { plan })).toEqual([]);
    const profile = await call("ramp", { from: 1, to: 5, ms: 1000 });
    expect(profile).toEqual(asJson(home.ramp(1, 5, 1000)));
    expect(await call("expectedArrivals", { profile })).toBe(home.expectedArrivals(home.ramp(1, 5, 1000)));
  });

  it("gives the value of the home for generated inputs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 1_000_000 }), fc.integer({ min: 1, max: 4 }), async (seed, connections) => {
        const spec: home.FaultSpec = { connections, perConnection: 2, kinds: { delay: 1, reset: 1 }, within: { frame: 20 } };
        expect(await call("faultPlan", { spec, seed })).toEqual(asJson(home.faultPlan(spec, seed)));
        expect(await call("constant", { rate: connections, ms: seed + 1 })).toEqual(asJson(home.constant(connections, seed + 1)));
      }),
      { seed: seedOf("chaos: generated inputs"), numRuns: 100 },
    );
  });

  it("refuses an input that does not match the schema", async () => {
    const [name, input] = ["faultPlan", { seed: 7 }] as const;
    await expect(call(name, input)).rejects.toThrow();
  });

  it("has a procedure or an exemption for each function of the home", () => {
    const classes = new Set<string>(chaosManifest.others.classes);
    const functions = Object.entries(home)
      .filter(([name, value]) => typeof value === "function" && !classes.has(name))
      .map(([name]) => name)
      .sort();
    const named = [...chaosManifest.procedures, ...chaosManifest.exempt].map(({ name }) => name).sort();
    expect(named).toEqual(functions);
  });

  it("keeps each procedure: 34 procedures, 0 exemptions", () => {
    expect(chaosModule.procedures).toHaveLength(34);
    expect(chaosManifest.exempt.map(({ name }) => name).sort()).toEqual([]);
    for (const procedure of chaosManifest.procedures) expect(procedure.path.slice(0, 1)).toEqual(["chaos"]);
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span holds it. */
  const SECRET = "s3cr3t-fixture";
  const INPUT = { spec: { connections: 1, perConnection: 1, kinds: { delay: 1 }, within: { byte: 10 } }, seed: SECRET };
  const PATH = ["chaos", "faultPlan"];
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
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === "chaos.faultPlan");
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe("chaos.faultPlan");
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
