/**
 * The tests of `@procedures/collections-graph`. Each procedure gives the value of the function of the
 * home. The property tests compare the two on random graphs. The seeds come from `rigor-generators`,
 * so each run checks the same cases. The telemetry test holds the span of a call.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import * as home from "@mark1russell7/collections/graph";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { rationalModule } from "@procedures/rational";
import { collectionsGraphManifest, collectionsGraphModule } from "./module.js";

/** The edges of the fixture: the cycles 0-1-2 and 3-3, and the node 4 on no cycle. */
const NEXT: Readonly<Record<number, readonly number[]>> = { 0: [1, 4], 1: [2], 2: [0], 3: [3], 4: [] };
/** The successors of a node of the fixture: a pure function. */
const next = ({ node }: { readonly node: number }): readonly number[] => NEXT[node] ?? [];
/** A manifest with one pure procedure, `fixture.next`. A sub-program of a cycle search calls it. */
const fixtureManifest: ExportsManifest = {
  format: "procedures-exports/1",
  package: "fixture",
  version: "0.0.0",
  entry: ".",
  namespace: ["fixture"],
  $defs: {},
  procedures: [
    {
      name: "next",
      path: ["fixture", "next"],
      params: ["node"],
      input: { type: "object", properties: { node: { type: "number" } }, required: ["node"], additionalProperties: false },
      output: { type: "array", items: { type: "number" } },
      effects: { reads: [], writes: [] },
    },
  ],
  exempt: [],
  others: { classes: [], values: 0, types: 0 },
};

const registry = createRegistry(collectionsGraphModule, rationalModule, exportsModule(fixtureManifest, { next: (node: number) => next({ node }) }, { name: "fixture" }));
const call = async <T>(name: string, input: unknown): Promise<T> =>
  (await outputValue(await invokePath(["collections", "graph", name], input, { registry }), ["collections", "graph", name])) as T;

/**
 * The value of a function of the home in the JSON form of a call over HTTP. A map is a list of
 * entries, a set is a list, and a typed array is a list of numbers. A number that is not finite is
 * the string of its name, for example `"Infinity"`.
 */
const asJson = (value: unknown): unknown =>
  JSON.parse(
    JSON.stringify(value ?? null, (_key, item: unknown) =>
      item instanceof Map || item instanceof Set
        ? [...item]
        : ArrayBuffer.isView(item)
          ? Array.from(item as Int32Array)
          : typeof item === "number" && !Number.isFinite(item)
            ? String(item)
            : item,
    ),
  ) as unknown;

/** The number of runs of each property. */
const RUNS = 100;
/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`collections-graph: ${name}`), numRuns: RUNS });

/** A sub-program of an operation of the exact ring: one call of a procedure of `@procedures/rational`. */
const operation = (name: string) => ({ $proc: ["rational", name], input: { a: { $ref: "a" }, b: { $ref: "b" } }, $when: "$never" });
/** The ring of the exact rationals, as data: the operations are sub-programs. */
const RATIONAL_RING = {
  zero: { n: "0", d: "1" },
  one: { n: "1", d: "1" },
  add: operation("add"),
  sub: operation("sub"),
  mul: operation("mul"),
  compare: operation("compare"),
};
const HALF = { n: "1", d: "2" };

/** Random weighted edges between the nodes 0 to 5. */
const edges = fc.array(
  fc.record({ from: fc.integer({ min: 0, max: 5 }), to: fc.integer({ min: 0, max: 5 }), weight: fc.integer({ min: 0, max: 10 }) }),
  { maxLength: 14 },
);

describe("@procedures/collections-graph", () => {
  it("gives the same value as the function of the home", async () => {
    const roads = [
      { from: "a", to: "b", weight: 2 },
      { from: "b", to: "d", weight: 2 },
      { from: "a", to: "c", weight: 1 },
      { from: "c", to: "d", weight: 4 },
    ];
    expect(await call("shortestPath", { edges: roads, from: "a", to: "d" })).toEqual(asJson(home.shortestPath(roads, "a", "d")));
    expect(await call("alternativePaths", { edges: roads, from: "a", to: "d", options: { count: 2 } })).toEqual(
      asJson(home.alternativePaths(roads, "a", "d", { count: 2 })),
    );
    const tasks = [
      { id: "design", duration: 3 },
      { id: "build", duration: 5, after: ["design"] },
      { id: "test", duration: 2, after: ["build"] },
      { id: "docs", duration: 1, after: ["design"] },
    ];
    expect(await call("criticalPath", { tasks })).toEqual(asJson(home.criticalPath(tasks)));
    expect(await call("listSchedule", { tasks })).toEqual(asJson(home.listSchedule(tasks)));
    const sets = [["a", "b"], ["b", "c"], ["c", "d"]];
    expect(await call("minimumHittingSet", { sets })).toEqual(asJson(home.minimumHittingSet(sets)));
    const links = [{ a: 0, b: 1, weight: 2 }, { a: 1, b: 2 }, { a: 2, b: 3 }];
    expect(await call("hubBreadthFirstOrder", { n: 4, edges: links })).toEqual(home.hubBreadthFirstOrder(4, links));
    // The cycles 0-1 and 2-3, and the edge 1 to 2: the Int32Array `of` of the output is a list of numbers
    const start = [0, 1, 3, 4, 5];
    const targets = [1, 0, 2, 3, 2];
    const components = await call("strongComponentsCompact", { n: 4, start, targets });
    expect(components).toEqual({ of: [1, 1, 0, 0], list: [[2, 3], [0, 1]] });
    expect(components).toEqual(asJson(home.strongComponentsCompact(4, start, targets)));
  });

  it("gives the heights, the cycles and the reach of the components, from the output of strongComponentsCompact", async () => {
    // The cycle 0-1, the edge 1 to 2, the edge 2 to 3 and the node 4 alone
    const start = [0, 1, 3, 4, 4, 4];
    const targets = [1, 0, 2, 3];
    const components = await call<{ of: number[]; list: number[][] }>("strongComponentsCompact", { n: 5, start, targets });
    const ofHome = home.strongComponentsCompact(5, start, targets);
    const heights = await call<number[]>("componentHeights", { components, start, targets });
    expect(heights).toEqual(asJson(home.componentHeights(ofHome, start, targets)));
    expect([0, 1, 2, 3, 4].map((node) => heights[components.of[node] ?? -1])).toEqual([2, 2, 1, 0, 0]);
    const cyclic = await call<boolean[]>("cyclicComponents", { components, start, targets });
    expect(cyclic).toEqual(home.cyclicComponents(ofHome, start, targets));
    expect(cyclic.filter(Boolean)).toHaveLength(1);
    expect(await call("reachableCompact", { n: 5, start, targets, from: [2] })).toEqual([0, 0, 1, 1, 0]);
  });

  it("gives the postorder of a graph whose edges are a sub-program", async () => {
    // reachableCompact with no edges gives [1, 0] for the node 0, and [0, 1] for the node 1: the nodes that each one reaches
    const input = { n: 2, start: [0, 0, 0], targets: [] };
    const successors = { $proc: ["collections", "graph", "reachableCompact"], input: { ...input, from: [{ $ref: "node" }] }, $when: "$never" };
    const order = home.postorder(1, (node) => home.reachableCompact(input.n, input.start, input.targets, [node]));
    expect(order).toEqual([0, 1]);
    expect(await call("postorder", { from: 1, successors })).toEqual(order);
  });

  it("gives the exact reliability with the ring of the rationals, whose operations are sub-programs", async () => {
    // Two paths from s to t, each of two edges with the chance 1/2: 1 - (1 - 1/4)^2 = 7/16
    const network = [
      { from: "s", to: "a", chance: HALF },
      { from: "a", to: "t", chance: HALF },
      { from: "s", to: "b", chance: HALF },
      { from: "b", to: "t", chance: HALF },
    ];
    const result = await call<{ kind: string; value: unknown }>("twoTerminalReliability", { edges: network, source: "s", target: "t", ring: RATIONAL_RING });
    expect(result.kind).toBe("exact");
    expect(result.value).toEqual({ n: "7", d: "16" });
    const paths = await call<{ kind: string; value: unknown }>("pathSetReliability", { paths: [[0, 1], [2, 3]], chances: [HALF, HALF, HALF, HALF], ring: RATIONAL_RING });
    expect(paths.value).toEqual({ n: "7", d: "16" });
  });

  it("gives the same shortest path as the home on random graphs", async () => {
    await fc.assert(
      fc.asyncProperty(edges, fc.integer({ min: 0, max: 5 }), fc.integer({ min: 0, max: 5 }), async (graph, from, to) => {
        expect(await call("shortestPath", { edges: graph, from, to })).toEqual(asJson(home.shortestPath(graph, from, to)));
      }),
      params("shortestPath"),
    );
  });

  it("gives the same critical path and schedule as the home on random task graphs", async () => {
    // Each task can come after the tasks with a lower id, so the graph has no cycle
    const tasks = fc.array(fc.tuple(fc.integer({ min: 0, max: 9 }), fc.array(fc.nat(), { maxLength: 3 })), { minLength: 1, maxLength: 8 }).map((rows) =>
      rows.map(([duration, after], id) => ({ id, duration, after: id === 0 ? [] : after.map((index) => index % id) })),
    );
    await fc.assert(
      fc.asyncProperty(tasks, async (graph) => {
        expect(await call("criticalPath", { tasks: graph })).toEqual(asJson(home.criticalPath(graph)));
        expect(await call("listSchedule", { tasks: graph })).toEqual(asJson(home.listSchedule(graph)));
      }),
      params("schedules"),
    );
  });

  it("gives the same hitting set as the home on random families", async () => {
    const family = fc.array(fc.uniqueArray(fc.integer({ min: 0, max: 6 }), { minLength: 1, maxLength: 3 }), { maxLength: 6 });
    await fc.assert(
      fc.asyncProperty(family, async (sets) => {
        expect(await call("minimumHittingSet", { sets })).toEqual(asJson(home.minimumHittingSet(sets)));
      }),
      params("minimumHittingSet"),
    );
  });

  it("gives the order of the stops, with the string Infinity for the slack of a visit with no window", async () => {
    expect(collectionsGraphManifest.exempt).toEqual([]);
    const cost = [
      [0, 4, 2, 7],
      [4, 0, 3, 1],
      [2, 3, 0, 5],
      [7, 1, 5, 0],
    ];
    const order = await call<{ visits: Array<{ slack: unknown }> }>("stopOrder", { input: { cost } });
    expect(order).toEqual(asJson(home.stopOrder({ cost })));
    // With no time windows, the slack of each visit is Infinity
    expect(order.visits.map((visit) => visit.slack)).toContain("Infinity");
    // A window can close at Infinity: the string is the number again in the input
    const windows = [null, { open: 0, close: "Infinity" }, { open: 0, close: 6 }, null];
    expect(await call("stopOrder", { input: { cost, windows } })).toEqual(asJson(home.stopOrder({ cost, windows: [null, { open: 0, close: Infinity }, { open: 0, close: 6 }, null] })));
  });

  it("gives the cycles of a directed graph whose successors are a sub-program", async () => {
    const successors = { $proc: ["fixture", "next"], input: { node: { $ref: "node" } }, $when: "$never" };
    const nodes = [0, 1, 2, 3, 4];
    const cycles = home.directedCycles(nodes, (node) => next({ node }));
    expect(cycles.map(({ path }) => path).sort()).toEqual([[0, 1, 2, 0], [3, 3]]);
    expect(await call("directedCycles", { nodes, successors })).toEqual(asJson(cycles));
    for (const start of nodes) expect(await call("cycleThrough", { start, successors })).toEqual(asJson(home.cycleThrough(start, (node) => next({ node }))));
    expect(await call("cycleThrough", { start: 4, successors })).toBeNull();
  });

  it("has a procedure with no effect for each function of the entry", () => {
    expect(collectionsGraphManifest.entry).toBe("./graph");
    expect(collectionsGraphManifest.procedures).toHaveLength(19);
    for (const procedure of collectionsGraphManifest.procedures) {
      expect(procedure.path.slice(0, 2)).toEqual(["collections", "graph"]);
      expect(procedure.effects).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. The test checks that no span holds it. */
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
    const method = pathToMethod(["collections", "graph", "shortestPath"]);
    const out = await client.call<unknown, { nodes: string[] }>(method, { edges: [{ from: SECRET, to: "b", weight: 1 }], from: SECRET, to: "b" });
    expect(out.nodes).toEqual([SECRET, "b"]);

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === "@procedures/client");
    const paths = spans.filter((span) => span.name === "collections.graph.shortestPath" && span.kind === SpanKind.CLIENT);
    expect(paths).toHaveLength(1);
    expect(paths[0]?.attributes["rpc.method"]).toBe("collections.graph.shortestPath");
    expect(paths[0]?.attributes["rpc.system.name"]).toBe("procedures");
    for (const span of await capture.spans()) {
      expect(JSON.stringify({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
    }
  });
});
