/**
 * The entry `@procedures/datastore/series`: values over time as a store. Each series is a table, and each value is a row with
 * its time, its hour and its day. The labels of the series are the other columns.
 *
 * The source keeps its values for a time, and the definition of the container shows it. The adapter only reads.
 * `sinkSeries` reads the metrics of `@procedures/sink`.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { DatastoreRow, StoreAdapter, StoreCondition } from "../contract/adapter.js";
import type { SummaryStep } from "../catalog/shapes.js";
import type { CapabilityList } from "../contract/capabilities.js";
import { placeOf } from "../contract/container-tables.js";
import { line, sourceAdapter, sourceCapabilities } from "../source/adapter.js";
import type { ContainerDraft } from "../source/import.js";

/** One value of a series. */
export interface SeriesPoint {
  /** The time in milliseconds since 1970-01-01T00:00:00Z. */
  readonly time: number;
  readonly value: number | null;
  /** The labels, for example the service and the route. */
  readonly labels: Readonly<Record<string, unknown>>;
  /** The id of the value. The default is a hash of the time and the labels. */
  readonly id?: string | undefined;
}

/** The time range of a read. The two ends are in the range. */
export interface SeriesRange {
  readonly since?: number | undefined;
  readonly until?: number | undefined;
}

/** The part of a store of series that the adapter reads. */
export interface SeriesSource {
  /** This method gives the values of a series in pages. The order is free. */
  pages(series: string, range: SeriesRange): AsyncIterable<readonly SeriesPoint[]>;
}

const NO_WRITE = "The rows are values that a source measured. The datastore only reads them.";

/** The capability list of the adapter of series. */
export const SERIES_CAPABILITIES: CapabilityList = /* @__PURE__ */ sourceCapabilities(NO_WRITE, {
  "time-rows": line("store", "Each series is a table, and the source gives the values of a time range."),
});

/** The milliseconds of one day. */
const DAY_MS = 86_400_000;

/** This function gives the time of a full time text or of a day. A text with a different form gives nothing, because its order is not the order of time. */
function timeOf(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d\.\d{3}Z)?$/.test(value)) return undefined;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(value) ? time : undefined;
}

/** This function gives the time range of a condition, or the reason why the source does not filter with it. */
function rangeOf({ column, operator, value }: StoreCondition): SeriesRange | string {
  if (column !== "$time" && column !== "$day") return "The source filters by time only.";
  const time = timeOf(value);
  if (time === undefined || operator === "$in") return "The source takes one time of the form 2026-01-31T00:00:00.000Z, or one day.";
  // A day ends one millisecond before the next day.
  const end = column === "$day" ? time + DAY_MS - 1 : time;
  if (operator === "$eq") return { since: time, until: end };
  return operator === "$gt" || operator === "$gte" ? { since: time } : { until: end };
}

/** This function gives the range that two ranges have in common. */
const narrower = (a: SeriesRange, b: SeriesRange): SeriesRange => {
  const since = Math.max(a.since ?? Number.NEGATIVE_INFINITY, b.since ?? Number.NEGATIVE_INFINITY);
  const until = Math.min(a.until ?? Number.POSITIVE_INFINITY, b.until ?? Number.POSITIVE_INFINITY);
  return { ...(Number.isFinite(since) ? { since } : {}), ...(Number.isFinite(until) ? { until } : {}) };
};

/** This function makes the row of a value. */
function pointRow({ time, value, labels, id }: SeriesPoint): DatastoreRow {
  const text = new Date(time).toISOString();
  return { id: id ?? canonicalHash({ time, labels }).slice(0, 20), values: { ...labels, $time: text, $value: value, $hour: `${text.slice(0, 13)}:00Z`, $day: text.slice(0, 10) } };
}

/** This function makes the adapter of a store of series. */
export function seriesAdapter({ source, system = "series" }: { readonly source: SeriesSource; readonly system?: string | undefined }): StoreAdapter {
  return sourceAdapter({
    system,
    capabilities: SERIES_CAPABILITIES,
    source: {
      takes: (_stored, condition) => {
        const range = rangeOf(condition);
        return typeof range === "string" ? range : true;
      },
      async *pages(stored, where) {
        const range = where.map((condition) => rangeOf(condition) as SeriesRange).reduce(narrower, {});
        if ((range.since ?? 0) > (range.until ?? Number.POSITIVE_INFINITY)) return;
        for await (const page of source.pages(placeOf(stored)?.type ?? stored, range)) yield page.map(pointRow);
      },
    },
  });
}

/** One metric point of a sink. The answer of `sink.points` of `@procedures/sink` has this form. */
export interface SinkPoint {
  readonly timeMs: number;
  readonly service: string;
  readonly metric: string;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly value: number | null;
}

/** The call of `sink.points`: the newest points of a time range, at most `limit`. */
export type SinkPointsCall = (input: { readonly name: string; readonly since: number; readonly until?: number | undefined; readonly limit: number }) => Promise<{ readonly points: readonly SinkPoint[] }>;

/** This function gives a label as a text, because the column of a label has the type text. */
const labelText = (value: unknown): string => (typeof value === "string" ? value : JSON.stringify(value) ?? "");

/** The most points of one answer of a sink. */
const SINK_LIMIT = 1000;

/**
 * This function makes the source of the metrics of a sink. A sink gives the newest points first, so each page ends at the
 * oldest time of the page before it.
 */
export function sinkSeries(call: SinkPointsCall, { limit = SINK_LIMIT }: { readonly limit?: number | undefined } = {}): SeriesSource {
  return {
    async *pages(name, { since = 0, until }) {
      // The next page starts with the points of the last time of this page, so these points come two times.
      let known = new Set<string>();
      // A time in the sink can have a part of a millisecond, and a row has none.
      for (let end = until === undefined ? undefined : until + 1; ; ) {
        const { points } = await call({ name, since, limit, ...(end === undefined ? {} : { until: end }) });
        const page = points.map(({ timeMs, service, attributes, value }) => {
          const labels = { ...Object.fromEntries(Object.entries(attributes).map(([label, text]) => [label, labelText(text)])), service };
          return { time: timeMs, value, labels, id: canonicalHash({ time: timeMs, labels }).slice(0, 20) };
        });
        yield page.filter(({ id }) => !known.has(id));
        if (points.length < limit) return;
        const oldest = Math.ceil(Math.min(...page.map(({ time }) => time)));
        if (oldest === end) throw new Error(`The sink has ${limit} points or more of ${name} at one time, and one answer cannot give them`);
        end = oldest;
        known = new Set(page.filter(({ time }) => time <= oldest).map(({ id }) => id));
      }
    },
  };
}

/** One series of a draft: its name, and the names of its labels. */
export interface SeriesType {
  readonly name: string;
  readonly labels: readonly string[];
}

/** This function gives the series of some points of a sink: each metric with the labels of its points. */
export function seriesOfPoints(points: readonly SinkPoint[]): SeriesType[] {
  const labels = new Map<string, Set<string>>();
  for (const { metric, attributes } of points) {
    const own = labels.get(metric) ?? new Set(["service"]);
    Object.keys(attributes).forEach((label) => own.add(label));
    labels.set(metric, own);
  }
  return [...labels].map(([name, own]) => ({ name, labels: [...own] }));
}

/** The parts of a draft of some series. */
export interface SeriesDraftInput {
  readonly name: string;
  readonly title: string;
  /** The time that the source keeps a measured value. */
  readonly keptSeconds?: number | undefined;
  /** The steps of the summaries that the source keeps, from the shortest to the longest. */
  readonly summarySteps?: readonly SummaryStep[] | undefined;
  readonly series: readonly SeriesType[];
}

/** This function gives the definitions of some series for `importChanges`. */
export function seriesDraft({ name, title, keptSeconds, summarySteps, series }: SeriesDraftInput): ContainerDraft {
  return {
    shape: "time",
    name,
    title,
    ...(keptSeconds === undefined ? {} : { timeLimit: { seconds: keptSeconds } }),
    ...(summarySteps === undefined ? {} : { summarySteps }),
    types: series.map((one) => ({ name: one.name, fields: one.labels.map((label) => ({ name: label, value: { type: "string" } })) })),
  };
}
