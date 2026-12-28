/** The points of a sink, and the series that they have. A page can load this file, because it has no adapter. */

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
