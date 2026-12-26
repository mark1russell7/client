/** The series that have a value in a window of time, and an answer that a host keeps for a short time. */

import { seriesOfPoints, type SeriesType, type SinkPoint, type SinkPointsCall } from "../series/points.js";

/** The reads of `seriesInWindow`. The procedures `sink.names` and `sink.points` of `@procedures/sink` have these forms. */
export interface WindowReads {
  /** This method gives the names of the metrics with a value after `since`. */
  readonly names: (input: { readonly of: "metrics"; readonly since: number; readonly limit: number }) => Promise<{ readonly names: readonly { readonly name: string }[] }>;
  /** This method gives the newest points of a metric. The name `*` gives the points of each metric. */
  readonly points: SinkPointsCall;
}

/** The window of `seriesInWindow`. */
export interface WindowOptions {
  /** The start of the window, in milliseconds since 1970-01-01T00:00:00Z. */
  readonly since: number;
  /** The most names, and the most points of the first read. The default is 1000. */
  readonly most?: number | undefined;
}

/** The answer of `seriesInWindow`. */
export interface WindowSeries {
  readonly series: readonly SeriesType[];
  /** This property is false when the sink gave as many names as one read takes. The window can then have more series. */
  readonly isWhole: boolean;
}

/** The newest points of one metric whose labels go into the definitions. */
const LABEL_POINTS = 100;

/** The reads that operate at one time. */
const LANES = 8;

/**
 * This function gives the series with a value in a window, with their labels, for `seriesDraft`. The newest points of all metrics
 * give most of the labels in one read. A metric with few points in that read gets a small read, because its other points can have more labels. The names and the labels are in one order, so
 * each series gets the same id and the same place at each read.
 */
export async function seriesInWindow({ names, points }: WindowReads, { since, most = 1000 }: WindowOptions): Promise<WindowSeries> {
  const [known, newest] = await Promise.all([names({ of: "metrics", since, limit: most }), points({ name: "*", since, limit: most })]);
  const all: SinkPoint[] = [...newest.points];
  const counts = new Map<string, number>();
  for (const { metric } of all) counts.set(metric, (counts.get(metric) ?? 0) + 1);
  // A first read that is not full has each point of the window
  const enough = all.length < most ? 1 : LABEL_POINTS;
  const rest = [...new Set([...known.names.map(({ name }) => name), ...counts.keys()])].filter((name) => (counts.get(name) ?? 0) < enough);
  for (let at = 0; at < rest.length; at += LANES) {
    const pages = await Promise.all(rest.slice(at, at + LANES).map((name) => points({ name, since, limit: LABEL_POINTS })));
    all.push(...pages.flatMap((page) => page.points));
  }
  const series = seriesOfPoints(all)
    .map(({ name, labels }) => ({ name, labels: [...labels].sort() }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));
  return { series, isWhole: known.names.length < most };
}

/** An answer that a host keeps for a short time. */
export interface KeptAnswer<T> {
  /** This method gives the kept answer, or it does the read. Calls at the same time share one read. */
  readonly read: (read: () => Promise<T>) => Promise<T>;
}

/**
 * This function makes a place for one answer. It keeps the answer from the start of its read for a time in milliseconds. A
 * failed read is not kept, so the next call reads again.
 */
export function keptFor<T>(ms: number, now: () => number = Date.now): KeptAnswer<T> {
  let kept: { readonly until: number; readonly answer: Promise<T> } | undefined;
  return {
    read: (read) => {
      const time = now();
      if (kept !== undefined && time < kept.until) return kept.answer;
      const own = { until: time + ms, answer: read() };
      kept = own;
      own.answer.catch(() => {
        if (kept === own) kept = undefined;
      });
      return own.answer;
    },
  };
}
