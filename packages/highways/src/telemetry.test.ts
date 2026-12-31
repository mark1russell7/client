/**
 * The telemetry of the hand-written procedures `highways.*`. A test exporter holds the spans, the points and the log
 * records of each call. A route has one span with its strategy and its counts, and one point of each duration metric.
 * No signal holds an id of the graph.
 */

import { cornersRouter, highwaysRegistry, KEYED_STRATEGIES, measureQuality, type Graph } from "@mark1russell7/highways";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { describeCallTelemetry } from "@procedures/client/testing";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { highwaysModule } from "./module.js";
import { HIGHWAYS_DURATION_METRIC, HIGHWAYS_FAILURE_EVENT, HIGHWAYS_SCOPE } from "./telemetry.js";

/** An id of the caller. No signal can hold it. */
const SECRET = "s3cr3t-fixture";
const BOX = { x: 0, y: 0, w: 80, h: 40 };
const GRAPH: Graph = {
  nodes: [
    { id: SECRET, box: BOX },
    { id: "b", box: { ...BOX, x: 240, y: 120 } },
    { id: "c", box: { ...BOX, x: 120, y: 60 } },
  ],
  edges: [
    { id: "one", source: { node: SECRET }, target: { node: "b" } },
    { id: "two", source: { node: "c" }, target: { node: "b" } },
  ],
};
const registry = createRegistry(highwaysModule);
const registerContext = (): void => void context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());

describe("the span and the duration of a route", () => {
  const capture = captureTelemetry();
  const client = new Client({ transport: new LocalTransport({ registry }) });
  const call = (name: string, input: unknown): Promise<unknown> => client.call<unknown, unknown>(pathToMethod(["highways", name]), input);
  let unregister: () => void = () => undefined;

  beforeAll(() => {
    registerContext();
    unregister = capture.register();
  });

  afterEach(() => capture.reset());

  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });

  /** This function gives the spans of the package, and the client span of the call. */
  const spansOf = async () => {
    const all = await capture.spans();
    return { own: all.filter((span) => span.instrumentationScope.name === HIGHWAYS_SCOPE), client: all.find((span) => span.kind === SpanKind.CLIENT)! };
  };

  it("has the strategy and the counts of the boxes, the edges and the routes", async () => {
    await call("route", { graph: GRAPH, strategy: "router/corners" });
    const { own, client: caller } = await spansOf();
    expect(own.map(({ name, kind }) => [name, kind])).toEqual([["highways.route", SpanKind.INTERNAL]]);
    expect(own[0]!.attributes).toMatchObject({ "rpc.method": "highways.route", "highways.strategy": "router/corners", "highways.boxes": 3, "highways.edges": 2, "highways.routes": 2 });
    expect(own[0]!.parentSpanContext?.spanId).toBe(caller.spanContext().spanId);
  });

  it("has the key of the strategy for a strategy of each step", async () => {
    const { graph } = highwaysRegistry().generate("tiny-uniform", 1, { nodes: 3 });
    const keys = Object.entries(KEYED_STRATEGIES).map(([step, strategies]) => `${step}/${strategies[0]!.name}`);
    for (const strategy of keys) await call("route", { graph, strategy });
    const { own } = await spansOf();
    expect(own.map(({ attributes }) => attributes["highways.strategy"])).toEqual(keys);
    expect(keys).toHaveLength(8);
  });

  it("gives one point of the duration of the client and one of the package, with no key of a strategy", async () => {
    await call("route", { graph: GRAPH });
    const points = await capture.metricPoints();
    const of = (metric: string) => points.filter(({ name }) => name === metric).map(({ attributes }) => attributes);
    expect(of("rpc.client.call.duration")).toMatchObject([{ "rpc.method": "highways.route" }]);
    expect(of(HIGHWAYS_DURATION_METRIC)).toEqual([{ "rpc.method": "highways.route", "rpc.system.name": "procedures" }]);
  });

  it("gives an error status and one log record for a refused strategy, and not the refused key", async () => {
    await expect(call("route", { graph: GRAPH, strategy: `router/${SECRET}` })).rejects.toThrow("no strategy with this key");
    const { own } = await spansOf();
    expect(own[0]!.status.code).toBe(SpanStatusCode.ERROR);
    expect(own[0]!.attributes).toMatchObject({ "error.type": "VALIDATION_ERROR", "highways.boxes": 3, "highways.edges": 2 });
    expect(own[0]!.attributes).not.toHaveProperty("highways.strategy");
    const records = (await capture.logRecords()).filter(({ eventName }) => eventName === HIGHWAYS_FAILURE_EVENT);
    expect(records.map(({ body, spanContext }) => [body, spanContext?.spanId])).toEqual([["highways.route failed: VALIDATION_ERROR", own[0]!.spanContext().spanId]]);
  });

  it("gives no span, no point and no record for the plain functions of the library", async () => {
    measureQuality(GRAPH, cornersRouter({ name: "corners" }).route(GRAPH));
    expect(await capture.spans()).toEqual([]);
    expect(await capture.metricPoints()).toEqual([]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("has the family and the counts of a generated board", async () => {
    await call("board", { family: "tiny-uniform", dims: { nodes: 4 } });
    const { graph } = highwaysRegistry().generate("tiny-uniform", 1, { nodes: 4 });
    expect((await spansOf()).own[0]!.attributes).toMatchObject({ "rpc.method": "highways.board", "highways.family": "tiny-uniform", "highways.boxes": 4, "highways.edges": graph.edges.length });
  });
});

describeCallTelemetry(
  { describe, it, beforeAll, afterAll, expect },
  {
    name: "highways",
    registry: () => registry,
    capture: captureTelemetry(),
    registerContext,
    cases: [
      { path: ["highways", "route"], input: { graph: GRAPH }, secret: SECRET, output: (output) => expect((output as { routes: unknown[] }).routes).toHaveLength(2) },
      { path: ["highways", "route"], input: { graph: GRAPH, strategy: `router/${SECRET}` }, secret: SECRET, error: "VALIDATION_ERROR" },
      { path: ["highways", "route"], input: { graph: GRAPH, strategy: "router/corners", options: { margin: SECRET } }, secret: SECRET, error: "VALIDATION_ERROR" },
      { path: ["highways", "route"], input: { graph: GRAPH, strategy: "router/shared", options: { rule: SECRET } }, secret: SECRET, error: "VALIDATION_ERROR" },
      { path: ["highways", "route"], input: { graph: { ...GRAPH, nodes: GRAPH.nodes.map((node) => ({ ...node, parent: `${SECRET}-parent` })) } }, secret: SECRET, error: "VALIDATION_ERROR" },
      { path: ["highways", "board"], input: { family: SECRET }, secret: SECRET, error: "VALIDATION_ERROR" },
      { path: ["highways", "strategies"], input: { step: "room" } },
      { path: ["highways", "families"], input: {} },
      { path: ["highways", "measureQuality"], input: { graph: GRAPH, result: { routes: [] } }, secret: SECRET },
    ],
  },
);
