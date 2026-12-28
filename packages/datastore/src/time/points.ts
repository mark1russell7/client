/** The pages of the values of a series, with the newest value first. */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import type { SinkPoint, SinkPointsCall } from "../series/points.js";

/** The most points of one read of a sink. */
const MOST_POINTS = 1000;

/** This function gives the id of a point of one series: its time, then a hash of its labels. The id is the same at each read. */
export const pointId = ({ timeMs, service, attributes }: Pick<SinkPoint, "timeMs" | "service" | "attributes">): string => `${timeMs}-${canonicalHash({ service, attributes }).slice(0, 12)}`;

const ID = /^(-?\d+(?:\.\d+)?)-[0-9a-f]{12}$/;

/** This function gives the time of the id of a point, or nothing for a text that is not such an id. */
export function timeOfPointId(id: string): number | undefined {
  const time = ID.exec(id)?.[1];
  return time === undefined ? undefined : Number(time);
}

/** This function gives the value of a point for a person: the time as an ISO text, the value and the labels. */
export const pointValue = ({ timeMs, value, service, attributes }: SinkPoint): { readonly time: string; readonly value: number | null; readonly labels: Readonly<Record<string, unknown>> } => ({
  time: new Date(timeMs).toISOString(),
  value,
  labels: { ...attributes, service },
});

/** The request of one page of points. */
export interface PointsRequest {
  /** The name of the series in the store. */
  readonly series: string;
  /** The most points of the page, from 1 to 999. */
  readonly limit: number;
  /** The id of the last point of the page before. */
  readonly after?: string | undefined;
}

/**
 * One page of points, or the reason why there is none.
 *
 * - `bad-id`: the id is not the id of a point.
 * - `gone`: the store no longer has the point with the id, so the reader starts again.
 * - `crowded`: one millisecond has more points than one read gives, so no page can start in it.
 */
export type PointsPage =
  | { readonly ok: true; readonly items: readonly { readonly id: string; readonly point: SinkPoint }[]; readonly next?: string }
  | { readonly ok: false; readonly reason: "bad-id" | "gone" | "crowded" };

/**
 * This function gives a page of the points of a series, with the newest point first. A sink reads by time and not by id, and
 * more than one point can have the same time. So the read starts at the time of the last point. The page starts after its id.
 */
export async function pointsPage(call: SinkPointsCall, { series, limit, after }: PointsRequest): Promise<PointsPage> {
  if (after === undefined) return pageOf((await call({ name: series, since: 0, limit: limit + 1 })).points, 0, limit, limit + 1);
  const time = timeOfPointId(after);
  if (time === undefined) return { ok: false, reason: "bad-id" };
  // A time in a sink can have a part of a millisecond
  const { points } = await call({ name: series, since: 0, limit: MOST_POINTS, until: Math.floor(time) + 1 });
  // Two points with one id can come from one store. The page starts after the last one, so the pages always go on
  const from = points.findLastIndex((point) => pointId(point) === after) + 1;
  if (from > 0 && (from < points.length || points.length < MOST_POINTS)) return pageOf(points, from, limit, MOST_POINTS);
  return { ok: false, reason: points.length >= MOST_POINTS && (from > 0 || points.at(-1)!.timeMs >= time) ? "crowded" : "gone" };
}

/** This function cuts a page from the points of a read. A read that is full can have more points after it. */
function pageOf(points: readonly SinkPoint[], from: number, limit: number, most: number): PointsPage {
  const items = points.slice(from, from + limit).map((point) => ({ id: pointId(point), point }));
  const last = items.at(-1);
  const hasMore = points.length > from + limit || points.length >= most;
  return { ok: true, items, ...(hasMore && last !== undefined ? { next: last.id } : {}) };
}
