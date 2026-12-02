/**
 * geo.route procedure
 *
 * Give the time and the distance of a drive between two points, from the route service of OSRM, at the pace of its host
 */

import { osrmRouteResult, osrmRouteUrl, type OsrmRouteOptions, type Point, type RouteResult } from "../../geo.js";
import { geoSend, type MapDataContext } from "../../polite.js";

/** The input of `geoRoute`. */
export interface GeoRouteInput extends OsrmRouteOptions {
  readonly from: Point;
  readonly to: Point;
  /** The User-Agent that names the application. The default is the User-Agent of the transport, `@procedures/geo`. */
  readonly userAgent?: string | undefined;
  /** The time limit of one request, in milliseconds. */
  readonly timeoutMs: number;
}

/**
 * This function gives the time and the distance of a drive from one point to another. With `line`, it also gives the
 * points of the route. The request is one GET, at the pace of its host: one request in progress and a rest of at least
 * one second between two requests.
 *
 * @throws Error when OSRM gives a status that is not 200 or 400, a body that is not JSON, no route, or no line when the input asks for it.
 */
export async function geoRoute(input: GeoRouteInput, context: MapDataContext): Promise<RouteResult> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (input.userAgent !== undefined) headers["user-agent"] = input.userAgent;
  const reply = await geoSend(context, {
    source: "OSRM",
    what: "the route between two points",
    exchange: { method: "GET", url: osrmRouteUrl(input.from, input.to, input), headers, body: null },
    timeoutMs: input.timeoutMs,
  });
  // OSRM gives a fault of the query, for example NoRoute, as JSON with HTTP 400
  if (reply.status !== 200 && reply.status !== 400) throw new Error(`OSRM gave HTTP ${reply.status}`);
  let body: unknown;
  try {
    body = JSON.parse(reply.body) as unknown;
  } catch (error) {
    throw new Error(`OSRM gave HTTP ${reply.status} with a body that is not JSON`, { cause: error });
  }
  return osrmRouteResult(body, input.line);
}
