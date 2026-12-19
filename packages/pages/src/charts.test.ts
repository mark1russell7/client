/**
 * The parity tests of `charts.check` and `charts.propose`. Each procedure gives the same answer as `checkChart` or
 * `proposeCharts` of the entry `/chart` of splay, for fixed inputs and for seeded random inputs.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import type { Source, SourceField } from "@mark1russell7/splay/bind";
import type { ComponentRecord } from "@mark1russell7/splay/catalog";
import { checkChart, proposeCharts, type ChartDoc } from "@mark1russell7/splay/chart";
import { SHAPES, type Shape } from "@mark1russell7/splay/shapes";
import { Client, createRegistry, invokePath, LocalTransport, outputValue, type ProcedureRegistry } from "@procedures/client";
import { CATALOG, TIME_SERIES_CHART } from "../test/catalog.js";
import { createPagesModule, pagesModule } from "./module.js";
import type { ChartsCheckOutput } from "./types.js";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`pages charts: ${name}`), numRuns: 200 });

/** A second chart viewer, so a proposal has more than one shape. */
const BARS: ComponentRecord = { ...TIME_SERIES_CHART, id: "chart.bars", order: 12, accepts: [{ shape: "categories" }], preview: { props: {}, rows: { items: [{ name: "a", value: 1 }] } }, tests: { fit: [], misfit: [] }, majors: [] };
/** A chart viewer that refuses empty options, so no proposal has it. */
const STRICT: ComponentRecord = { ...BARS, id: "chart.strict", props: { type: "object", required: ["title"], properties: { title: { type: "string" } } }, preview: { ...BARS.preview, props: { title: "Cost" } } };
const CHARTS: readonly ComponentRecord[] = [...CATALOG, BARS, STRICT];

const registry = createRegistry(createPagesModule({ catalog: CHARTS }));
const call = async <T>(name: string, input: unknown, on: ProcedureRegistry = registry): Promise<T> => (await outputValue(await invokePath(["charts", name], input, { registry: on }))) as T;

const SOURCE: Source = { kind: "query", name: "costs", args: { team: { $state: "team" } } };
const FIELDS: readonly SourceField[] = [
  { name: "day", kind: "time", role: "time" },
  { name: "cost", kind: "number", role: "measure" },
  { name: "team", kind: "text", role: "dimension" },
];
const CHART: ChartDoc = {
  format: "chart/1",
  title: "Cost by day",
  bind: { source: SOURCE, shape: "time-series", map: { points: { fields: { time: "day", value: "cost" } } } },
  compute: [{ name: "double", program: { tag: "app", op: "add", args: ["cost", "cost"] } }],
  view: { viewer: "chart.time-series", options: { unit: "USD" } },
  limits: [{ value: 100, label: "Budget" }],
};

describe("charts.check gives the answer of checkChart", () => {
  it.each<[string, unknown]>([
    ["a good chart", CHART],
    ["a value that is not a record", "chart"],
    ["an unknown field", { ...CHART, colour: "red" }],
    ["a blank title", { ...CHART, title: " " }],
    ["a bad shape", { ...CHART, bind: { ...CHART.bind, shape: "pie" } }],
    ["an unknown viewer", { ...CHART, view: { viewer: "chart.pie" } }],
    ["a viewer of another shape", { ...CHART, view: { viewer: "chart.bars" } }],
    ["options that the viewer refuses", { ...CHART, view: { viewer: "chart.time-series", options: { unit: 3 } } }],
    ["a limit with no label", { ...CHART, limits: [{ value: 1 }] }],
  ])("for %s", async (_name, chart) => {
    expect(await call("check", { chart })).toEqual(checkChart(chart, { catalog: CHARTS }));
  });

  it("names the path of the first bad field", async () => {
    expect(await call("check", { chart: CHART })).toEqual({ tag: "ok", value: CHART });
    expect(await call("check", { chart: { ...CHART, view: { viewer: "chart.time-series", options: { unit: 3 } } } })).toMatchObject({ tag: "err", error: { path: ["view", "options", "unit"] } });
  });

  it("does not check the viewer when the host gives no catalog", async () => {
    const chart = { ...CHART, view: { viewer: "chart.pie" } };
    expect(await call("check", { chart }, createRegistry(pagesModule))).toEqual(checkChart(chart));
    expect(await call("check", { chart }, createRegistry(pagesModule))).toMatchObject({ tag: "ok" });
    expect(await call("check", { chart }, createRegistry(createPagesModule({ catalog: [] })))).toEqual(checkChart(chart, { catalog: [] }));
  });

  it("uses the shapes of the host", async () => {
    const shapes: readonly Shape[] = SHAPES.filter((shape) => shape.id !== "time-series");
    const own = createRegistry(createPagesModule({ catalog: [BARS], shapes }));
    const answer = await call<ChartsCheckOutput>("check", { chart: CHART }, own);
    expect(answer).toEqual(checkChart(CHART, { catalog: [BARS], shapes }));
    expect(answer).toMatchObject({ tag: "err", error: { path: ["bind", "shape"] } });
  });

  it("does not run a procedure ref in a chart", async () => {
    const program = { $proc: ["components", "list"], input: {} };
    const client = new Client(new LocalTransport({ registry })).useRegistry(registry);
    const chart = { ...CHART, compute: [{ name: "own", program }] };
    expect(await client.exec({ $proc: ["charts", "check"], input: { chart } })).toEqual({ tag: "ok", value: chart });
  });
});

describe("charts.propose gives the answer of proposeCharts", () => {
  it("for the fields of a source", async () => {
    const charts = await call<ChartDoc[]>("propose", { source: SOURCE, fields: FIELDS });
    expect(charts).toEqual(proposeCharts(SOURCE, FIELDS, CHARTS));
    expect(charts.map((chart) => chart.view.viewer).sort()).toEqual(["chart.bars", "chart.time-series"]);
  });

  it("with the shapes of the host, and with no chart for an empty catalog", async () => {
    const shapes = SHAPES.filter((shape) => shape.id !== "time-series");
    const own = createRegistry(createPagesModule({ catalog: [BARS], shapes }));
    const charts = await call<ChartDoc[]>("propose", { source: SOURCE, fields: FIELDS }, own);
    expect(charts).toEqual(proposeCharts(SOURCE, FIELDS, [BARS], shapes));
    expect(charts).toHaveLength(1);
    expect(await call("propose", { source: SOURCE, fields: FIELDS }, createRegistry(pagesModule))).toEqual([]);
  });

  it.each<[string, unknown]>([
    ["a source with no name", { source: { kind: "query" }, fields: FIELDS }],
    ["a blank name of a field", { source: SOURCE, fields: [{ name: " ", kind: "number" }] }],
    ["an unknown kind of a field", { source: SOURCE, fields: [{ name: "cost", kind: "money" }] }],
    ["an unknown input field", { source: SOURCE, fields: FIELDS, colour: "red" }],
  ])("refuses %s", async (_name, input) => {
    await expect(call("propose", input)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("the parity for seeded inputs", () => {
  const name = fc.constantFrom("day", "cost", "team", "time", "value", "name", "series", "n 1");
  const field: fc.Arbitrary<SourceField> = fc.record(
    {
      name,
      kind: fc.constantFrom("number" as const, "text" as const, "key" as const, "time" as const, "point" as const),
      role: fc.constantFrom("measure" as const, "dimension" as const, "time" as const, "id" as const, "ref" as const, "position" as const, "label" as const),
      optional: fc.boolean(),
    },
    { requiredKeys: ["name", "kind"] },
  );
  const fields = fc.uniqueArray(field, { selector: (one) => one.name, maxLength: 8 });

  it("charts.propose equals proposeCharts, and charts.check accepts each proposed chart", async () => {
    let proposed = 0;
    await fc.assert(
      fc.asyncProperty(fields, async (list) => {
        const charts = await call<ChartDoc[]>("propose", { source: SOURCE, fields: list });
        expect(charts).toEqual(proposeCharts(SOURCE, list, CHARTS));
        for (const chart of charts) expect(await call("check", { chart })).toEqual({ tag: "ok", value: chart });
        proposed += charts.length;
      }),
      params("propose"),
    );
    expect(proposed).toBeGreaterThan(0);
  });

  /** Charts with another value in some fields, so the two answers of a check occur. */
  const chart = fc.record(
    {
      format: fc.oneof({ weight: 8, arbitrary: fc.constant("chart/1") }, fc.jsonValue({ maxDepth: 1 })),
      title: fc.oneof({ weight: 8, arbitrary: fc.string({ minLength: 1, maxLength: 8 }) }, fc.jsonValue({ maxDepth: 1 })),
      bind: fc.oneof({ weight: 8, arbitrary: fc.constant(CHART.bind) }, fc.jsonValue({ maxDepth: 2 })),
      compute: fc.oneof({ weight: 8, arbitrary: fc.constant(CHART.compute) }, fc.jsonValue({ maxDepth: 2 })),
      view: fc.oneof({ weight: 8, arbitrary: fc.constant(CHART.view) }, fc.record({ viewer: fc.constantFrom("chart.bars", "chart.time-series", "chart.pie"), options: fc.jsonValue({ maxDepth: 1 }) })),
      limits: fc.oneof({ weight: 8, arbitrary: fc.constant(CHART.limits) }, fc.jsonValue({ maxDepth: 2 })),
    },
    { requiredKeys: ["format", "title", "bind", "view"] },
  );

  it("charts.check equals checkChart", async () => {
    const tags = new Set<string>();
    await fc.assert(
      fc.asyncProperty(fc.oneof({ weight: 9, arbitrary: chart }, fc.jsonValue({ maxDepth: 2 })), async (value) => {
        const answer = await call<ChartsCheckOutput>("check", { chart: value });
        expect(answer).toEqual(checkChart(value, { catalog: CHARTS }));
        tags.add(answer.tag);
      }),
      params("check"),
    );
    expect([...tags].sort()).toEqual(["err", "ok"]);
  });
});
