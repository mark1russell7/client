/**
 * The tests of the generated procedures of `@procedures/vex-domains-quantity`: the entry `./quantity`
 * of `@mark1russell7/vex-domains`. The procedure gives the value of the function of the home. The
 * property test compares the two on generated values. Its seed comes from `rigor-generators`, so
 * each run checks the same cases. The telemetry test holds the span of a call.
 */

import * as home from "@mark1russell7/vex-domains/quantity";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { vexDomainsQuantityManifest, vexDomainsQuantityModule } from "./module.js";

const PATH = ["vex", "domains", "quantity", "isQuantityValue"];
const registry = createRegistry(vexDomainsQuantityModule);
const check = async (u: unknown): Promise<boolean> => (await outputValue(await invokePath(PATH, { u }, { registry }), PATH)) as boolean;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`vex-domains-quantity: ${name}`), numRuns: 100 });

describe("the generated procedures of @mark1russell7/vex-domains/quantity", () => {
  it("gives the same answer as the function of the home", async () => {
    expect(await check({ value: 155, unit: "mm" })).toBe(true);
    expect(await check({ value: 155, unit: "mm", note: "x" })).toBe(home.isQuantityValue({ value: 155, unit: "mm", note: "x" }));
    expect(await check({ value: "155", unit: "mm" })).toBe(false);
    expect(await check(155)).toBe(false);
    expect(await check(null)).toBe(false);
  });

  it("gives the same answer as the home for generated values", async () => {
    const unit = fc.constantFrom("mm", "cm", "m", "kg", "s", "h", "millimetre", "", "MM");
    const value = fc.oneof(
      fc.record({ value: fc.double({ noNaN: true, noDefaultInfinity: true }), unit }),
      fc.record({ value: fc.integer(), unit, extra: fc.boolean() }),
      fc.record({ value: fc.string({ maxLength: 3 }), unit }),
      fc.oneof(fc.integer(), fc.string({ maxLength: 3 }), fc.constant(null), fc.array(fc.integer(), { maxLength: 2 })),
    );
    await fc.assert(
      fc.asyncProperty(value, async (u) => {
        // The JSON form of -0 is 0, so the home gets the value of the JSON round trip too
        expect(await check(u)).toBe(home.isQuantityValue(JSON.parse(JSON.stringify(u))));
      }),
      params("check"),
    );
  });

  it("refuses an input that is not in the schema", async () => {
    const raw = async (input: unknown): Promise<unknown> => outputValue(await invokePath(PATH, input, { registry }), PATH);
    await expect(raw({})).rejects.toThrow();
    await expect(raw({ u: 1, more: 2 })).rejects.toThrow();
  });

  it("has a procedure with no effect for each function of the entry", () => {
    expect(vexDomainsQuantityManifest.procedures.map((procedure) => procedure.name)).toEqual(["isQuantityValue"]);
    for (const procedure of vexDomainsQuantityManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    expect(vexDomainsQuantityManifest.exempt).toEqual([]);
  });
});

describe("the telemetry of a call", () => {
  /** A unit text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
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

  it("gives one client span for each call, with the RPC attributes and no value of the input", async () => {
    const client = new Client({ transport: new LocalTransport({ registry }) });
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), { u: { value: 1, unit: SECRET } })).toBe(false);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const calls = spans.filter((span) => span.name === PATH.join(".") && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe(PATH.join("."));
    expect(calls[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
