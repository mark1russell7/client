/**
 * The tests of the procedures of `@procedures/packing`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/packing";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packingManifest, packingModule } from "./module.js";

const registry = createRegistry(packingModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["packing", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`packing: ${name}`), numRuns });

const boxes = fc
  .array(fc.record({ w: fc.integer({ min: 1, max: 40 }), h: fc.integer({ min: 1, max: 40 }) }), { minLength: 1, maxLength: 12 })
  .map((list) => list.map((one, at) => ({ id: `b${at}`, ...one })));
type Input = Parameters<typeof home.packDefault>[0];
type Output = ReturnType<typeof home.packDefault>;
/** An output without the times of its trace: they are different in each run. */
const timeless = (output: Output): unknown => json({ ...output, trace: (output.trace ?? []).map(({ ms: _, ...stage }) => stage) });
const inWidth = (items: Input["items"], w: number): Input => ({ items, container: { fixed: "width", w } }) as Input;

describe("the generated procedures of packing", () => {
  it("places generated boxes as the home does, with no broken hard rule", async () => {
    await fc.assert(
      fc.asyncProperty(boxes, fc.integer({ min: 40, max: 120 }), fc.constantFrom("rows", "skyline", "shelf", "maxrects", "guillotine"), async (items, w, id) => {
        const input = inWidth(items, w);
        const output = await call<Output>("packWith", { id, input });
        expect(timeless(output)).toEqual(timeless(home.packWith(id, input)));
        expect(output.placements).toHaveLength(items.length);
        expect(await call("hardBreaks", { input, output })).toBe(0);
        expect(await call("outputHash", { output })).toBe(home.outputHash(output));
      }),
      params("packWith", 60),
    );
  });

  it("packs with the default strategy, and measures the output", async () => {
    const input = inWidth([{ id: "a", w: 30, h: 10 }, { id: "b", w: 20, h: 20 }], 50);
    const output = await call<Output>("packDefault", { input });
    expect(output.size).toEqual({ w: 50, h: 20 });
    expect(await call("measure", { input, output })).toEqual(json(home.measure(input, output)));
    expect(await call("checkHard", { input, output })).toEqual({ "no-overlap": 0, "in-container": 0, "locked-kept": 0, complete: 0 });
  });

  it("finds an overlap of two boxes", async () => {
    const input = inWidth([{ id: "a", w: 30, h: 10 }, { id: "b", w: 20, h: 20 }], 50);
    const output = { ...home.packDefault(input), placements: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 0, y: 0 }] };
    expect(await call("checkHard", { input, output })).toMatchObject({ "no-overlap": 1 });
  });

  it("gives the reason for a strategy that does not exist", async () => {
    await expect(call("packWith", { id: "nope", input: inWidth([], 50) })).rejects.toThrow('The registry has no strategy "nope"');
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("packDefault", { input: { items: "a", container: {} } })).rejects.toThrow();
    await expect(call("sortKey", { order: "input" })).rejects.toThrow();
  });
});

describe("packing.strategies", () => {
  interface Listed {
    strategies: { id: string; kind: string; supports: Record<string, string[]>; defaults: unknown }[];
  }

  it("lists each strategy of the home with its defaults", async () => {
    const { strategies } = await call<Listed>("strategies", {});
    expect(strategies.map(({ id }) => id)).toEqual(home.allStrategies.map(({ id }) => id));
    expect(strategies.find(({ id }) => id === "skyline")!.defaults).toEqual(json(home.strategy("skyline").defaults));
  });

  it("lists only the strategies of a kind", async () => {
    const { strategies } = await call<Listed>("strategies", { kind: "shape" });
    expect(strategies.map(({ id }) => id)).toEqual(["hole-degree", "circle-quasi-physical"]);
  });

  it("lists only the strategies that support an input, and each one of the kind single packs it", async () => {
    const input = inWidth([{ id: "a", w: 30, h: 10 }, { id: "b", w: 20, h: 20 }], 50);
    const { strategies } = await call<Listed>("strategies", { kind: "single", input });
    expect(strategies.length).toBeGreaterThan(5);
    expect(strategies.length).toBeLessThan(home.allStrategies.filter((one) => one.kind === "single").length);
    for (const { id } of strategies) expect((await call<Output>("packWith", { id, input })).placements).toHaveLength(2);
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of the home", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[packingManifest, home]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["packing", "turnItem"];
  const NAME = PATH.join(".");
  const INPUT = { item: { id: SECRET, w: 1, h: 2 } };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(json(home.turnItem({ id: SECRET, w: 1, h: 2 })));
    await outputValue(await invokePath(PATH, INPUT, { registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }), PATH);

    const all = await capture.spans();
    const named = all.filter((span) => span.instrumentationScope.name === "@procedures/client" && span.name === NAME);
    for (const kind of [SpanKind.CLIENT, SpanKind.SERVER]) {
      const [span, ...more] = named.filter((one) => one.kind === kind);
      expect(more, SpanKind[kind]).toEqual([]);
      expect(span?.attributes["rpc.method"], SpanKind[kind]).toBe(NAME);
    }
    for (const span of all) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
