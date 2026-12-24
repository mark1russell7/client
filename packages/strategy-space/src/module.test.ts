/**
 * The tests of the generated procedures of `@procedures/strategy-space`. Each procedure gives the
 * value of the function of the home. The property tests compare the two on seeded samples of a
 * space. Their seeds come from `rigor-generators`, so each run checks the same cases. The telemetry
 * test holds the span of a call.
 */

import * as home from "@mark1russell7/strategy-space";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { strategySpaceManifest, strategySpaceModule } from "./module.js";

const registry = createRegistry(strategySpaceModule);
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["strategy", "space", name], input, { registry }), ["strategy", "space", name])) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`strategy-space: ${name}`), numRuns: 100 });

/** A space with a stage of two options, one with an int param, and an optional stage. */
const SPACE: home.StrategySpace = {
  schema: "strategy-space/1",
  engine: "fixture",
  version: "1",
  stages: [
    {
      name: "order",
      options: [
        { id: "area", params: [{ name: "passes", kind: "int", min: 1, max: 4, default: 1 }] },
        { id: "height", params: [] },
      ],
    },
    { name: "polish", optional: true, options: [{ id: "swap", params: [] }] },
  ],
  constraints: [{ if: { stage: "order", option: "height" }, then: { not: { stage: "polish", option: "swap" } } }],
};

describe("the generated procedures of @mark1russell7/strategy-space", () => {
  it("gives the same value as the function of the home", async () => {
    expect(await call("checkSpace", { space: SPACE })).toEqual(home.checkSpace(SPACE));
    const grid = await call<home.StrategyConfig[]>("enumerateSpace", { space: SPACE, options: { mode: "grid", levels: 2 } });
    expect(grid).toEqual(home.enumerateSpace(SPACE, { mode: "grid", levels: 2 }));
    for (const config of grid) expect(await call("configId", { space: SPACE, config })).toBe(home.configId(SPACE, config));
    // A bigint count is its decimal string in JSON
    expect(await call("spaceSize", { space: SPACE, options: { levels: 2 } })).toEqual({ base: String(home.spaceSize(SPACE, { levels: 2 }).base), meta: "0" });
  });

  it("gives the same seeded sample and config ids as the home", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 2 ** 31 - 1 }), fc.integer({ min: 0, max: 6 }), async (seed, n) => {
        const options = { mode: "sample", n, seed } as const;
        const sample = await call<home.StrategyConfig[]>("enumerateSpace", { space: SPACE, options });
        expect(sample).toEqual(home.enumerateSpace(SPACE, options));
        for (const config of sample) expect(await call("configId", { space: SPACE, config })).toBe(home.configId(SPACE, config));
      }),
      params("sample"),
    );
  });

  it("sweeps the options of a declared strategy by a key", async () => {
    const strategy = { name: "pack", defaults: { gap: 2 }, schema: { gap: { describe: "The gap between two boxes.", type: "number", min: 0, max: 8, marks: [0, 2, 8] } } };
    const sweep = await call("sweepOf", { strategy, key: "gap" });
    expect(sweep).toEqual(home.sweepOf(strategy as home.DeclaredStrategy<{ gap: number }>, "gap"));
    expect(await call("sweepGrid", { strategy, keys: ["gap"] })).toEqual(home.sweepGrid(strategy as home.DeclaredStrategy<{ gap: number }>, ["gap"]));
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("configId", { space: SPACE, config: { space: "fixture" } })).rejects.toThrow();
    await expect(call("enumerateSpace", { space: SPACE, options: { mode: "all" } })).rejects.toThrow();
    await expect(call("sweepOf", { strategy: { name: "pack", defaults: {} }, key: 3 })).rejects.toThrow();
  });

  it("has a procedure with no effect for each function of the home, and two exemptions", () => {
    expect(strategySpaceManifest.procedures).toHaveLength(37);
    for (const procedure of strategySpaceManifest.procedures) expect(procedure.effects).toEqual({ reads: [], writes: [] });
    expect(strategySpaceManifest.exempt.map((entry) => entry.name)).toEqual(["listOptions", "saltelliDesign"]);
  });
});

describe("the telemetry of a call", () => {
  /** An engine name of the input. No span can hold it. */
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
    const out = await client.call<unknown, unknown>(pathToMethod(["strategy", "space", "checkSpace"]), { space: { ...SPACE, engine: SECRET } });
    expect(out).toEqual(home.checkSpace({ ...SPACE, engine: SECRET }));

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const calls = spans.filter((span) => span.name === "strategy.space.checkSpace" && span.kind === SpanKind.CLIENT);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.attributes["rpc.method"]).toBe("strategy.space.checkSpace");
    expect(calls[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
