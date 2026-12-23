/** The adapter of series on the points of a sink: its definitions, its time ranges and its pages. */

import { rejects } from "@mark1russell7/rigor-testkit";
import type { SinkPointsInput, SinkPointsOutput } from "@procedures/sink";
import fc from "fast-check";
import { expect, it } from "vitest";
import { fakeSink } from "../../test/fake-sink.js";
import { EMPTY, fieldLines, imported, rowsOf } from "../../test/imports.js";
import { applyChanges, catalogRows, checkCatalog, recordsIn, undoChanges } from "../catalog/index.js";
import { openDatastore, type StoreCondition } from "../contract/index.js";
import { importChanges } from "../source/index.js";
import { seriesAdapter, seriesDraft, seriesOfPoints, sinkSeries, type SeriesPoint, type SinkPoint, type SinkPointsCall } from "./index.js";

const at = (time: string): number => Date.parse(`2026-03-04T${time}Z`);
const point = (time: string, value: number, attributes: SinkPoint["attributes"] = { route: "/a" }): SinkPoint => ({ timeMs: at(time), service: "web", metric: "http.duration", attributes, value });
const POINTS = [point("08:10:00", 10), point("08:50:00", 20), point("09:00:00", 40), point("09:00:00", 60, { route: "/b", code: 200 }), point("10:59:59.999", 5)];
const catalog = imported(EMPTY, seriesDraft({ name: "sink", title: "The metrics", keptSeconds: 7 * 86_400, series: seriesOfPoints(POINTS) }));
const TABLE = "http-duration";

/** This function gives the value of a result. It throws when the result is an error. */
const valueOf = <T>(result: { readonly tag: "ok"; readonly value: T } | { readonly tag: "err"; readonly error: unknown }): T => {
  if (result.tag === "err") throw new Error(JSON.stringify(result.error));
  return result.value;
};

const condition = (column: string, operator: StoreCondition["operator"], value: unknown): StoreCondition => ({ column, type: "text", operator, value });

it("takes the call of the package of the sink", () => {
  // The compiler checks the two forms here. The test has no sink.
  const call: SinkPointsCall = (input) => ({ run: (_all: SinkPointsInput): Promise<SinkPointsOutput> => Promise.resolve({ points: [] }) }).run({ ...input, timeoutMs: 1000 });
  expect(sinkSeries(call)).toHaveProperty("pages");
});

it("shows each metric with its labels, and the time that the sink keeps a value", () => {
  expect(recordsIn(catalog, "containers")).toMatchObject([{ shape: "time", name: "sink", timeLimit: { seconds: 604_800 } }]);
  expect(fieldLines(catalog)).toEqual(["type http.duration", "field http.duration > service string", "field http.duration > route string", "field http.duration > code string"]);
  expect(seriesDraft({ name: "a", title: "A", series: [] })).not.toHaveProperty("timeLimit");
});

it("holds the steps of the summaries in the definition, and an import and its undo change them", () => {
  const input = { name: "sink", title: "The metrics", keptSeconds: 86_400, series: seriesOfPoints(POINTS) };
  const summarySteps = [{ seconds: 300, keptSeconds: 30 * 86_400 }, { seconds: 3600 }];
  const first = imported(EMPTY, seriesDraft({ ...input, summarySteps }));
  expect(recordsIn(first, "containers")).toMatchObject([{ shape: "time", timeLimit: { seconds: 86_400 }, summarySteps }]);
  expect(checkCatalog(first).problems).toEqual([]);
  expect(catalogRows(first)["catalog-containers"][0]!.cells).toMatchObject({ summarySteps });
  const changes = importChanges(first, seriesDraft({ ...input, summarySteps: summarySteps.slice(1) }));
  const next = valueOf(applyChanges(first, changes));
  expect(recordsIn(next, "containers")[0]).toHaveProperty("summarySteps", [{ seconds: 3600 }]);
  expect(valueOf(applyChanges(next, valueOf(undoChanges(first, changes))))).toEqual(first);
  expect(recordsIn(imported(first, seriesDraft(input)), "containers")[0]).not.toHaveProperty("summarySteps");
});

it("gives the average for each hour, and reads only the time range of the query", async () => {
  const sink = fakeSink(POINTS);
  const store = openDatastore({ catalog, adapter: seriesAdapter({ source: sinkSeries(sink.call, { limit: 3 }), system: "sink" }) });
  const hours = { from: { table: TABLE }, group: { by: [`${TABLE}.hour`], totals: [{ as: "mean", fn: "mean", column: `${TABLE}.value` }] }, order: [{ column: `${TABLE}.hour` }], select: [{ column: `${TABLE}.hour`, as: "hour" }, { column: "mean" }] };
  expect(await rowsOf(store, hours)).toEqual([{ hour: "2026-03-04T08:00Z", mean: 15 }, { hour: "2026-03-04T09:00Z", mean: 50 }, { hour: "2026-03-04T10:00Z", mean: 5 }]);
  sink.inputs.length = 0;
  expect(await rowsOf(store, { ...hours, where: { [`${TABLE}.time`]: { $gte: "2026-03-04T09:00:00.000Z", $lt: "2026-03-04T10:00:00.000Z" } } })).toEqual([{ hour: "2026-03-04T09:00Z", mean: 50 }]);
  expect(sink.inputs[0]).toEqual({ name: "http.duration", since: at("09:00:00"), until: at("10:00:00") + 1, limit: 3 });
  expect(await rowsOf(store, { from: { table: TABLE }, where: { [`${TABLE}.code`]: "200" }, select: [{ column: `${TABLE}.route`, as: "route" }] })).toEqual([{ route: "/b" }]);
});

it("reads no page for a range with no time", async () => {
  const sink = fakeSink(POINTS);
  const adapter = seriesAdapter({ source: sinkSeries(sink.call) });
  expect(await adapter.select!({ collection: "http.duration", where: [condition("$time", "$gt", "2026-03-05"), condition("$day", "$lt", "2026-03-01")], maxRows: 10 })).toEqual([]);
  expect(sink.inputs).toEqual([]);
});

it("takes the full times and the days, and tells the reason of each other condition", () => {
  const { takes } = seriesAdapter({ source: sinkSeries(fakeSink([]).call) });
  const other = "The source takes one time of the form 2026-01-31T00:00:00.000Z, or one day.";
  for (const [value, answer] of [["2026-03-04", true], ["2026-03-04T08:00:00.000Z", true], ["2026-02-30", other], ["2026-03", other], ["2026-03-04T08:00:00Z", other], [5, other], ["2026-13-01", other]] as const) {
    expect([value, takes!("a", condition("$time", "$gte", value))]).toEqual([value, answer]);
  }
  expect(takes!("a", condition("$day", "$in", ["2026-03-04"]))).toBe(other);
  expect(takes!("a", condition("$value", "$gt", 1))).toBe("The source filters by time only.");
});

it("gives each point one time for each page size, also when points have one time", async () => {
  const times = fc.array(fc.tuple(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 9 })), { maxLength: 30 });
  await fc.assert(
    fc.asyncProperty(times, fc.integer({ min: 11, max: 14 }), async (pairs, limit) => {
      const points = pairs.map(([time, label]): SinkPoint => ({ timeMs: time + label / 20, service: "web", metric: "m", attributes: { label }, value: 1 }));
      const found: SeriesPoint[] = [];
      // At most ten labels have one time, so each limit from 11 on moves.
      for await (const page of sinkSeries(fakeSink([...new Map(points.map((one) => [JSON.stringify(one), one])).values()]).call, { limit }).pages("m", {})) found.push(...page);
      expect(found.map(({ id }) => id).sort()).toEqual([...new Set(found.map(({ id }) => id))].sort());
      expect(found).toHaveLength(new Set(points.map((one) => JSON.stringify(one))).size);
    }),
    { seed: 11, numRuns: 60 },
  );
});

it("gives a value with no id the same id at each read, and an empty label no text", async () => {
  const points = [1, 2].map((bed): SeriesPoint => ({ time: 5, value: null, labels: { bed } }));
  const adapter = seriesAdapter({ source: { pages: async function* () { yield points; } } });
  const ids = (await adapter.collection("m").getAll()).map(({ id }) => id);
  expect(new Set(ids).size).toBe(2);
  expect((await adapter.collection("m").getAll()).map(({ id }) => id)).toEqual(ids);
  const odd = { timeMs: 5, service: "web", metric: "m", attributes: { route: undefined }, value: 1 } as unknown as SinkPoint;
  for await (const [one] of sinkSeries(fakeSink([odd]).call).pages("m", {})) expect(one!.labels).toEqual({ service: "web", route: "" });
});

it("fails when one answer cannot give the points of one time", async () => {
  const points = [1, 2, 3].map((label): SinkPoint => ({ timeMs: 5, service: "web", metric: "m", attributes: { label }, value: 1 }));
  const adapter = seriesAdapter({ source: sinkSeries(fakeSink(points).call, { limit: 2 }) });
  expect(await rejects(() => adapter.collection("m").getAll(), "a page with one time")).toMatchObject({ message: "The sink has 2 points or more of m at one time, and one answer cannot give them" });
});

it("gives the same rows as a filter in the core, for each range", async () => {
  const day = fc.constantFrom("2026-01-01", "2026-01-02", "2026-01-03", "2026-01-02T12:00:00.000Z", "2026-01-02T00:00:00.000Z");
  const conditions = fc.array(fc.tuple(fc.constantFrom("$time", "$day"), fc.constantFrom("$eq", "$gt", "$gte", "$lt", "$lte"), day), { maxLength: 3 });
  const points = Array.from({ length: 18 }, (_, index): SinkPoint => ({ timeMs: Date.parse("2025-12-31T12:00:00.000Z") + index * 4 * 3_600_000, service: "web", metric: "m", attributes: { index }, value: index }));
  const adapter = seriesAdapter({ source: sinkSeries(fakeSink(points).call) });
  const holds = { $eq: (a: string, b: string) => a === b, $gt: (a: string, b: string) => a > b, $gte: (a: string, b: string) => a >= b, $lt: (a: string, b: string) => a < b, $lte: (a: string, b: string) => a <= b };
  await fc.assert(
    fc.asyncProperty(conditions, async (list) => {
      const follow = (rows: readonly { id: string; values: Readonly<Record<string, unknown>> }[]) => rows.filter(({ values }) => list.every(([column, operator, value]) => holds[operator](values[column] as string, value))).map(({ id }) => id);
      const where = list.map(([column, operator, value]) => condition(column, operator, value));
      expect(follow(await adapter.select!({ collection: "m", where, maxRows: 100 }))).toEqual(follow(await adapter.collection("m").getAll()));
    }),
    { seed: 13, numRuns: 100 },
  );
});
