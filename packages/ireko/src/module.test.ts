/**
 * The tests of the procedures of `@procedures/ireko`. Each generated procedure gives the value of the function
 * of the home. The property tests compare the two on seeded cases. Their seeds come from
 * `rigor-generators`, so each run checks the same cases. The telemetry test holds the spans of a call.
 */

import * as home from "ireko";
import * as render from "ireko/render";
import * as svg from "ireko/svg";
import * as text from "ireko/text";
import * as shapes from "ireko/shapes";
import * as strategiesForce from "ireko/strategies/force";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { context, SpanKind } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, pathToMethod, tracingInterceptor } from "@procedures/client";
import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { irekoManifest, irekoRenderManifest, irekoSvgManifest, irekoTextManifest, irekoShapesManifest, irekoStrategiesForceManifest, irekoModule } from "./module.js";

const registry = createRegistry(irekoModule);
const call = async <T>(name: string, input: unknown): Promise<T> => {
  const path = ["ireko", ...name.split(".")];
  return (await outputValue(await invokePath(path, input, { registry }), path)) as T;
};
/** The JSON form of a value: a field with no value is not there. */
const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string, numRuns = 100): fc.Parameters<T> => ({ seed: seedOf(`ireko: ${name}`), numRuns });

const NAMES = ["web", "api", "db", "auth", "queue", "mail"];
/** A tree of two levels: each container has its own strategy and its own mode. */
const trees: fc.Arbitrary<home.NodeSpec> = fc
  .tuple(
    fc.constantFrom("grid", "radial", "tree", "columns"),
    fc.array(fc.record({ layout: fc.constantFrom("grid", "radial", "tree", "columns"), mode: fc.constantFrom("linked", "nested"), leaves: fc.integer({ min: 0, max: 5 }) }), { minLength: 1, maxLength: 5 }),
  )
  .map(([layout, parts]) => ({
    id: "root",
    layout,
    children: parts.map((part, at) => ({ id: NAMES[at]!, layout: part.layout, mode: part.mode, children: Array.from({ length: part.leaves }, (_, leaf) => ({ id: `${NAMES[at]!}-${leaf}` })) })),
  }));

describe("the generated procedures of ireko", () => {
  it("gives the layout and the image of the home for generated trees", async () => {
    await fc.assert(
      fc.asyncProperty(trees, fc.constantFrom("straight", "orthogonal", "avoid"), async (root, router) => {
        const expected = home.layout({ root }, { router });
        const layout = await call<home.Layout>("layout", { input: { root }, options: { router } });
        expect(layout).toEqual(json(expected));
        expect(layout.nodes.length).toBeGreaterThan(1);
        expect(await call("svg.toSVG", { layout })).toBe(svg.toSVG(expected));
      }),
      params("layout", 60),
    );
  });

  it("builds a container with each builder", async () => {
    for (const name of ["grid", "radial", "tree", "columns", "layers"] as const) {
      expect(await call(name, { id: "a", options: { gap: 8 }, children: ["b", { id: "c", label: "C" }] })).toEqual((home[name] as typeof home.grid)("a", { gap: 8 }, "b", { id: "c", label: "C" }));
    }
    expect(await call("strategies.force", { id: "a", options: { iterations: 5 }, children: ["b"] })).toEqual(strategiesForce.force("a", { iterations: 5 }, "b"));
  });

  it("reads a text and writes it back", async () => {
    const source = 'system nested {\n  web\n  api { auth orders }\n}\nweb -> orders "checkout"';
    const parsed = await call<text.ParseResult>("text.parse", { text: source });
    expect(parsed).toEqual(json(text.parse(source)));
    const input = parsed as unknown as { input: home.LayoutInput };
    expect(await call("text.print", { input: input.input })).toBe(text.print(input.input));
  });

  it("gives a frame between two layouts", async () => {
    const [from, to] = [home.layout({ root: home.grid("a", "b", "c") }), home.layout({ root: home.radial("a", "b", "c") })].map((one) => json(one)) as [home.Layout, home.Layout];
    const frame = await call("render.frameOf", { layout: from });
    expect(frame).toEqual(json(render.frameOf(from)));
    expect(await call("render.interpolate", { from: frame, to, t: 0.5 })).toEqual(json(render.interpolate(render.frameOf(from), to, 0.5)));
  });

  it("has the lanes of the strategy layers, which came with 0.3 of the home", async () => {
    const children = [{ id: "web", data: { repo: "app" } }, { id: "api", data: { repo: "core" } }, { id: "db", data: { repo: "core" } }];
    const root = await call<home.NodeSpec>("layers", { id: "a", options: { lanes: "repo", laneOrder: "core,app" }, children });
    const input = { root, edges: [{ source: "web", target: "api" }] };
    const layout = await call<home.Layout>("layout", { input });
    expect(layout.lanes?.map(({ name }) => name)).toEqual(["core", "app"]);
    expect(layout).toEqual(json(home.layout(input)));
    expect(await call("svg.toSVG", { layout })).toBe(svg.toSVG(home.layout(input)));
  });

  it("gives the layout of the shapes entry", async () => {
    const root = home.grid.nested("a", "b", "c");
    expect(await call("shapes.layout", { input: { root } })).toEqual(json(shapes.layout({ root })));
  });

  it("refuses an input that is not in the schema", async () => {
    await expect(call("layout", { input: { root: { id: 3 } } })).rejects.toThrow();
    await expect(call("estimateWidth", { text: "a" })).rejects.toThrow();
  });
});

describe("ireko.strategies.layout", () => {
  const root = { id: "network", layout: "force", mode: "nested", children: [{ id: "a" }, { id: "b" }, { id: "c" }] } as const;
  const edges = [{ source: "a", target: "b" }];

  it("gives the layout of an engine with the strategy force", async () => {
    const expected = home.createEngine({ strategies: [strategiesForce.forceStrategy] }).layout({ root, edges }, { router: "avoid" });
    const layout = await call<home.Layout>("strategies.layout", { input: { root, edges }, options: { router: "avoid" } });
    expect(layout).toEqual(json(expected));
    expect(layout.issues).toEqual([]);
    // The default engine does not have the strategy, so its audit names it
    expect((await call<home.Layout>("layout", { input: { root, edges } })).issues.length).toBeGreaterThan(0);
  });

  it("takes the limits of the engine", async () => {
    const layout = await call<home.Layout>("strategies.layout", { input: { root }, limits: { maxChildren: 2 } });
    expect(layout.issues.length).toBeGreaterThan(0);
  });
});

describe("the coverage of the home", () => {
  it("has a procedure with no effect or an exemption for each function of each entry", () => {
    const functionsOf = (entry: object): string[] => Object.entries(entry).flatMap(([name, value]) => (typeof value === "function" && !/^class\b/.test(Function.prototype.toString.call(value)) ? [name] : [])).sort();
    for (const [manifest, entry] of [[irekoManifest, home], [irekoRenderManifest, render], [irekoSvgManifest, svg], [irekoTextManifest, text], [irekoShapesManifest, shapes], [irekoStrategiesForceManifest, strategiesForce]] as const) {
      expect([...manifest.procedures, ...manifest.exempt].map(({ name }) => name).sort()).toEqual(functionsOf(entry));
      for (const procedure of manifest.procedures) expect(procedure.effects, procedure.name).toEqual({ reads: [], writes: [] });
    }
  });
});

describe("the telemetry of a call", () => {
  /** A text of the input. No span can hold it. */
  const SECRET = "s3cr3t-fixture";
  const PATH = ["ireko", "text", "parse"];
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
    expect(await client.call<unknown, unknown>(pathToMethod(PATH), INPUT)).toEqual(json(text.parse(SECRET)));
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
