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
import { graphFault } from "./graph-faults.js";
import { highwaysManifest, highwaysModule } from "./module.js";
import { readyRoute } from "./route.js";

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

/** This function routes a graph with the plain functions of the library. A step with no routes of its own has a strategy that carries it. */
function plainRoute(graph: home.Graph, key: string): object {
  const found = home.strategyOfKey(key);
  if (!found.ok) throw new Error(found.reason);
  const { strategy } = found;
  const whole = (options: object): object => {
    const { graph: board, result } = home.getStrategy(home.KEYED_STRATEGIES, "whole", strategy.step === "whole" ? strategy.name : "pipeline").run(graph, options);
    return { ...result, board };
  };
  if (strategy.step === "router") return home.asRouter(strategy).route(graph);
  if (strategy.step === "group") return home.sectionsRouter({ name: "sections", group: strategy }).route(graph);
  if (strategy.step === "room") return whole({ room: strategy });
  if (strategy.step === "whole") return whole({});
  if (strategy.step !== "curve") return home.asRouter(home.stepRouterStrategy(strategy)).route(graph);
  const result = home.cornersRouter({ name: "corners" }).route(graph);
  const boxOf = (id: string): home.Box => graph.nodes.find((node) => node.id === id)!.box;
  const curves = result.routes.map(({ edge, points: way }) => {
    const { source, target } = graph.edges.find(({ id }) => id === edge)!;
    const startNormal = home.SIDE_NORMAL[home.nearestSide(boxOf(source.node), way[0]!)];
    const endNormal = home.SIDE_NORMAL[home.nearestSide(boxOf(target.node), way.at(-1)!)];
    return { edge, segments: strategy.run({ points: way, startNormal, endNormal, space: home.curveSpace(graph.nodes.map(({ box }) => box)) }, {}) };
  });
  return { ...result, curves };
}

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

  it("runs each strategy of highways.strategies, and gives the result of the plain functions", async () => {
    const { graph } = home.highwaysRegistry().generate("tiny-uniform", 1);
    const { strategies } = await call<{ strategies: { key: string }[] }>("strategies", {});
    for (const { key } of strategies) expect(await call("route", { graph, strategy: key }), key).toEqual(json(plainRoute(graph, key)));
    expect(strategies.length).toBeGreaterThan(190);
  }, 60_000);

  it("takes the key of a strategy in an option, with the options of that strategy", async () => {
    const group = home.getStrategy(home.KEYED_STRATEGIES, "group", "kd");
    const options = { group: "group/kd", groupOptions: { cap: 1 } };
    expect(await call("route", { graph: GRAPH, strategy: "router/sections", options })).toEqual(json(home.sectionsRouter({ name: "sections", group, groupOptions: { cap: 1 } }).route(GRAPH)));
    // A strategy in the options of a member
    const router = "router/corners";
    const plug = home.getStrategy(home.KEYED_STRATEGIES, "plugs", "spread");
    const whole = await call<home.Result>("route", { graph: GRAPH, strategy: "whole/pipeline", options: { router, routerOptions: { plug: "plugs/spread" } } });
    expect(whole.routes).toEqual(json(home.cornersRouter({ name: "corners", plug }).route(GRAPH).routes));
  });

  it("gives the path of each wrong field", async () => {
    const [a, b, c] = GRAPH.nodes;
    const broken = { ...GRAPH, nodes: [a, b, { ...c, box: { ...c!.box, w: "60" } }] };
    const corners = { graph: GRAPH, strategy: "router/corners" };
    const sections = { graph: GRAPH, strategy: "router/sections" };
    const whole = { graph: GRAPH, strategy: "whole/pipeline" };
    for (const [input, text] of [
      [{ graph: broken }, "graph.nodes[2].box.w: Invalid input: expected number, received string"],
      [{ graph: { ...GRAPH, edges: [{ id: "ab", source: { node: "a" } }] } }, "graph.edges[0].target: Invalid input"],
      [{ graph: GRAPH, router: "router/corners" }, 'Unrecognized key: "router"'],
      [{ graph: GRAPH, strategy: "router/none" }, "strategy: The library has no strategy with this key."],
      [{ graph: GRAPH, strategy: "corners" }, "strategy: The library has no strategy with this key."],
      [{ ...corners, options: { nope: 1 } }, 'options.nope: The strategy "corners" has no option "nope".'],
      [{ ...corners, options: { margin: "5" } }, 'options.margin: The option "margin" takes a number.'],
      [{ graph: GRAPH, options: { rule: "none" } }, 'options.rule: The option "rule" takes collection, all.'],
      [{ ...sections, options: { group: {} } }, "options.group: The value is the key of a strategy, a text."],
      [{ ...sections, options: { group: "plugs/spread" } }, "options.group: The strategy is not of the step group."],
      [{ ...sections, options: { groupOptions: 1 } }, "options.groupOptions: The option"],
      [{ ...whole, options: { routerOptions: { margin: "5" } } }, 'options.routerOptions.margin: The option "margin" takes a number.'],
    ] as const) {
      const error = await call("route", input).then(() => undefined, (thrown: unknown) => thrown);
      expect(error, text).toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining(`Input validation failed for highways.route: ${text}`) as unknown });
    }
  });
});

describe("a graph that the library refuses", () => {
  const [a, b, c] = GRAPH.nodes as [home.Node, home.Node, home.Node];
  const plug = (port: Omit<home.Port, "id">): home.Graph => ({ ...GRAPH, nodes: [a, { ...b, ports: [{ id: "free" }, { id: "p", ...port }] }, c] });
  const inner: home.Graph = { nodes: [{ ...a, ports: [{ id: "p" }] }, { ...b, parent: "a" }], edges: [{ id: "ab", source: { node: "a", port: "p" }, target: { node: "b" } }] };

  it.each([
    ["an along value outside the side", plug({ side: "east", along: 5 }), "graph.nodes[1].ports[1].along: The along value is a number from 0 to 1."],
    ["an along value with no side", plug({ along: 0.5 }), "graph.nodes[1].ports[1].along: The along value"],
    ["a range with its start after its end", plug({ range: [0.9, 0.1] }), "graph.nodes[1].ports[1].range: The range is two numbers"],
    ["a negative row height", plug({ rowHeight: -1 }), "graph.nodes[1].ports[1].rowHeight: The row height"],
    ["a parent that names no node", { ...GRAPH, nodes: [a, { ...b, parent: "s3cr3t" }, c] }, "graph.nodes[1].parent: The parent names no node of the graph."],
    ["a cycle of parents", { ...GRAPH, nodes: [{ ...a, parent: "b" }, { ...b, parent: "a" }, c] }, "graph.nodes: The parents of a node make a cycle."],
    ["a box outside its frame", inner, "graph.nodes[1].box: The box is not in the box of its parent."],
  ])("names the field of %s, as the plain function refuses it", async (_, graph, text) => {
    expect(() => plainRoute(graph, "router/corners")).toThrow(RangeError);
    const error = await call("route", { graph, strategy: "router/corners" }).then(() => undefined, (thrown: unknown) => thrown);
    expect(error).toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining(`Input validation failed for highways.route: ${text}`) as unknown });
  });

  it("gives the path of the graph for a fault with no known field", () => {
    const held = { ...GRAPH, nodes: [a, { ...b, parent: "a", box: { x: 10, y: 10, w: 20, h: 20 } }, c] };
    expect(graphFault(held).field).toBe("graph");
    expect(graphFault({ ...held, nodes: [a, { ...b, parent: "a", box: { x: 10, y: 10, w: 20, h: 200 } }, c] }).field).toBe("graph.nodes[1].box");
    expect(graphFault(GRAPH)).toEqual({ field: "graph", reason: "The library refuses the graph with this strategy and these options." });
  });

  it("lets a fault that is not of the graph through", () => {
    const broken = { ...GRAPH, get nodes(): never { throw new TypeError("not of the graph"); } };
    expect(() => readyRoute("router/corners").route(broken)).toThrow(TypeError);
  });
});

describe("highways.strategies", () => {
  interface Listed {
    strategies: { key: string; step: string; name: string; carrier?: string; maxNodes?: number; options: { key: string; value?: unknown }[] }[];
  }

  it("lists each strategy of the registry with a key of its own", async () => {
    const { strategies } = await call<Listed>("strategies", {});
    const expected = home.STEPS.flatMap((step) => (home.KEYED_STRATEGIES[step] ?? []).map(({ name }) => `${step}/${name}`));
    expect(strategies.map(({ key }) => key)).toEqual(expected);
    expect(new Set(expected).size).toBe(expected.length);
  });

  it("gives the default value of each option", async () => {
    const { strategies } = await call<Listed>("strategies", { step: "router" });
    expect(strategies.every(({ step, carrier }) => step === "router" && carrier === undefined)).toBe(true);
    const corners = strategies.find(({ name }) => name === "corners")!;
    expect(corners.options.find(({ key }) => key === "margin")!.value).toBe(5);
  });

  it("names the strategy that carries a step with no routes", async () => {
    const { strategies } = await call<Listed>("strategies", {});
    const carriers = new Map(strategies.map(({ step, carrier }) => [step, carrier]));
    expect(Object.fromEntries([...carriers].filter(([, carrier]) => carrier !== undefined))).toEqual({ group: "router/sections", curve: "router/corners", room: "whole/pipeline" });
    expect(strategies.find(({ key }) => key === "router/corners")!.maxNodes).toBe(home.getStrategy(home.KEYED_STRATEGIES, "router", "corners").maxNodes);
  });

  it("gives data only: a key for a strategy, and a name for a function", async () => {
    const { strategies } = await call<Listed>("strategies", {});
    const values = strategies.flatMap(({ key, options }) => options.map((option) => [`${key} ${option.key}`, option.value] as const));
    expect(values.filter(([, value]) => typeof value === "function" || typeof (value as { run?: unknown } | undefined)?.run === "function")).toEqual([]);
    const defaults = new Map(values);
    expect(defaults.get("whole/pipeline router")).toBe("router/corners");
    expect(defaults.get("router/shared rule")).toBe("collection");
    expect(defaults.get("group/keys key")).toBeUndefined();
  });
});

describe("highways.families and highways.board", () => {
  it("lists each family, and makes its default board as the library does", async () => {
    const plain = home.createFamilyRegistry([...home.HIGHWAYS_FAMILIES, ...home.CELL_FAMILIES]);
    const { families } = await call<{ families: { name: string; dimensions: unknown }[] }>("families", {});
    expect(families.map(({ name }) => name)).toEqual(plain.families().map(({ name }) => name));
    for (const { name, dimensions } of families) {
      expect(dimensions, name).toEqual(json(plain.family(name).dimensions));
      expect(await call("board", { family: name }), name).toEqual(json(plain.generate(name, 1)));
    }
  });

  it("takes the seed and the dimensions, and the board goes to highways.route", async () => {
    const input = { family: "tiny-uniform", seed: 7, dims: { nodes: 4 } };
    const { graph } = await call<home.HighwaysBoard>("board", input);
    expect(graph).toEqual(json(home.highwaysRegistry().generate("tiny-uniform", 7, { nodes: 4 }).graph));
    expect((await call<home.Result>("route", { graph })).routes).toHaveLength(graph.edges.length);
  });

  it("gives the path of each wrong field", async () => {
    for (const [input, text] of [
      [{ family: "nope" }, "family: The library has no family with this name."],
      [{ family: "tiny-uniform", seed: 1.5 }, "seed: Invalid input"],
      [{ family: "tiny-uniform", dims: { nodes: 1e9 } }, 'dims: The family "tiny-uniform" version 1: the dimension "nodes" is bad'],
      [{ family: "tiny-uniform", dims: { nodes: [] } }, "dims.nodes: Invalid input"],
    ] as const) {
      await expect(call("board", input), text).rejects.toThrow(`Input validation failed for highways.board: ${text}`);
    }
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
