/**
 * geo.table procedure
 *
 * Give the drive time and the distance between each pair of points, from the table service of OSRM
 */

import { DEFAULT_TIMEOUT_MS } from "../../defaults.js";
import { geoSend, type MapDataContext } from "../../polite.js";
import { OSRM_ATTRIBUTION, osrmTable, osrmTableExchange } from "../../osrm.js";
import { withoutPoints } from "../../service.js";
import type { GeoTableInput, GeoTableOutput } from "../../types.js";

/**
 * This function gives the drive-time matrix of the points: the time in seconds and the distance in metres from each
 * point to each point, and the point on the road of each input point. The request is one GET to OSRM, at the pace of its host.
 *
 * @throws RangeError when there are fewer than 2 points or too many.
 * @throws Error when OSRM gives an error or an answer that is not a table of the points.
 */
export async function geoTable(input: GeoTableInput, context: MapDataContext): Promise<GeoTableOutput> {
  const exchange = osrmTableExchange(input.points, input);
  const reply = await geoSend(context, {
    source: "OSRM",
    what: `the drive-time matrix of ${input.points.length} points`,
    exchange,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    givenHost: input.baseUrl !== undefined,
    spanUrl: withoutPoints(exchange.url),
  });
  const table = osrmTable(reply, input.points.length);
  return {
    seconds: table.seconds.map((row) => [...row]),
    meters: table.meters.map((row) => [...row]),
    snapped: table.snapped.map((snap) => ({ ...snap, point: { ...snap.point } })),
    attribution: OSRM_ATTRIBUTION,
  };
}
