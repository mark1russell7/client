/**
 * The tests of the procedures of `@procedures/highways`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "@mark1russell7/highways";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { highwaysManifest, highwaysModule } from "./module.js";

const registry = createRegistry(highwaysModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["highways", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`highways: ${name}`), numRuns });

const coordinate = fc.integer({ min: -100, max: 100 });
const points = fc.array(fc.record({ x: coordinate, y: coordinate }), { minLength: 2, maxLength: 8 });
/** A graph of boxes on a grid, so no two boxes overlap, with edges between them in two collections. */
const graphs: fc.Arbitrary<home.Graph> = fc
  .record({ size: fc.integer({ min: 2, max: 9 }), pairs: fc.array(fc.tuple(fc.nat(), fc.nat(), fc.constantFrom("a", "b")), { minLength: 1, maxLength: 6 }) })
  .map(({ size, pairs }) => ({
    nodes: Array.from({ length: size }, (_, at) => ({ id: `n${at}`, box: { x: (at % 3) * 160, y: Math.floor(at / 3) * 120, w: 80, h: 40 } })),
    edges: pairs.map(([from, step, collection], at) => ({ id: `e${at}`, source: { node: `n${from % size}` }, target: { node: `n${((from % size) + 1 + (step % (size - 1))) % size}` }, data: { collection } })),
  }));
const GRAPH: home.Graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 80, h: 40 } },
    { id: "b", box: { x: 240, y: 120, w: 80, h: 40 } },
    { id: "c", box: { x: 120, y: 60, w: 60, h: 40 } },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};

describe("the generated procedures of highways", () => {
  it("gives the curves of generated routes as the home does", async () => {
    await fc.assert(
      fc.asyncProperty(points, fc.integer({ min: 1, max: 20 }), async (list, radius) => {
        const curve = await call<ReturnType<typeof home.roundedCurve>>("roundedCurve", { points: list, options: { radius } });
        expect(curve).toEqual(json(home.roundedCurve(list, { radius })));
        expect(await call("toSvgPath", { segments: curve })).toBe(home.toSvgPath(curve));
        expect(await call("polylineLength", { p: list })).toBe(home.polylineLength(list));
      }),
      params("curves"),
    );
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("roundedCurve", { points: "a" })).rejects.toThrow();
    await expect(call("toSvgPath", {})).rejects.toThrow();
  });
});

describe("highways.route", () => {
  it("routes generated graphs as the router of the home, and measures them", async () => {
    await fc.assert(
      fc.asyncProperty(graphs, fc.constantFrom("shared", "corners", "straight", "sections"), async (graph, name) => {
        const expected = home.asRouter(home.getStrategy(home.KEYED_STRATEGIES, "router", name)).route(graph);
        const result = await call<home.Result>("route", { graph, strategy: `router/${name}` });
        expect(result).toEqual(json(expected));
        expect(result.routes.map(({ edge }) => edge).sort()).toEqual(graph.edges.map(({ id }) => id).sort());
        expect(await call("measureQuality", { graph, result })).toEqual(json(home.measureQuality(graph, expected)));
      }),
      params("route", 40),
    );
  });

  it("uses the router shared when the call names no strategy", async () => {
    expect(await call("route", { graph: GRAPH })).toEqual(await call("route", { graph: GRAPH, strategy: "router/shared" }));
  });

  it("goes around a box", async () => {
    const { routes } = await call<home.Result>("route", { graph: GRAPH, strategy: "router/corners" });
    const box = GRAPH.nodes[2]!.box;
    expect(routes[0]!.points.some(({ x, y }) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h)).toBe(false);
    expect(routes[0]!.points.length).toBeGreaterThan(2);
  });

  it("routes with a strategy of another step", async () => {
    for (const strategy of ["highway/zipper", "plugs/spread", "levels/depths", "whole/pipeline"]) {
      expect((await call<home.Result>("route", { graph: GRAPH, strategy })).routes.map(({ edge }) => edge)).toEqual(["ab"]);
    }
  });

  it("takes the options of the strategy, and names an option that it does not have", async () => {
    const wide = await call<home.Result>("route", { graph: GRAPH, strategy: "router/corners", options: { margin: 20 } });
    expect(wide).not.toEqual(await call("route", { graph: GRAPH, strategy: "router/corners" }));
    await expect(call("route", { graph: GRAPH, strategy: "router/corners", options: { nope: 1 } })).rejects.toThrow('has no option "nope"');
  });

  it("gives the reason for a key with no routes", async () => {
    await expect(call("route", { graph: GRAPH, strategy: "router/none" })).rejects.toThrow("no strategy none");
    await expect(call("route", { graph: GRAPH, strategy: "curve/rounded" })).rejects.toThrow("The strategies of the step curve give no routes.");
  });
});

describe("highways.strategies", () => {
  interface Listed {
    strategies: { key: string; step: string; name: string; routes: boolean; options: { key: string; value?: unknown }[] }[];
  }

  it("lists each strategy of the registry with a key of its own", async () => {
    const { strategies } = await call<Listed>("strategies", {});
    const expected = home.STEPS.flatMap((step) => (home.KEYED_STRATEGIES[step] ?? []).map(({ name }) => `${step}/${name}`));
    expect(strategies.map(({ key }) => key)).toEqual(expected);
    expect(new Set(expected).size).toBe(expected.length);
  });

  it("gives the default value of each option", async () => {
    const { strategies } = await call<Listed>("strategies", { step: "router" });
    expect(strategies.every(({ step, routes }) => step === "router" && routes)).toBe(true);
    const corners = strategies.find(({ name }) => name === "corners")!;
    expect(corners.options.find(({ key }) => key === "margin")!.value).toBe(5);
  });

  it("tells that a curve gives no routes", async () => {
    expect((await call<Listed>("strategies", { step: "curve" })).strategies.some(({ routes }) => routes)).toBe(false);
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of the home", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[highwaysManifest, home]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["highways", "utf8"];
  const NAME = PATH.join(".");
  const INPUT = { text: SECRET };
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual([...home.utf8(SECRET)]);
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
