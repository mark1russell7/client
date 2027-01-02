/**
 * geo.trip procedure
 *
 * Give the order of the points that makes the shortest drive, from the trip service of OSRM
 */

import { DEFAULT_TIMEOUT_MS } from "../../defaults.js";
import { geoSend, type MapDataContext } from "../../polite.js";
import { OSRM_ATTRIBUTION, osrmTrip, osrmTripExchange } from "../../osrm.js";
import { withoutPoints } from "../../service.js";
import type { GeoTripInput, GeoTripOutput } from "../../types.js";

/**
 * This function gives the order of the points that makes the shortest drive. The first point is the start. A round trip
 * ends at the start. With `fixedEnd`, the trip ends at the last point. OSRM finds the order with a heuristic, so the order is
 * good but not always the best. The order has no time windows: for the hours of each stop, give the matrix of `geo.table`
 * to a solver with windows. The request is one GET to OSRM, at the pace of its host.
 *
 * @throws RangeError when there are fewer than 2 points or too many, or ends that OSRM does not support.
 * @throws Error when OSRM gives an error, or more than one trip (a point has no route to the others).
 */
export async function geoTrip(input: GeoTripInput, context: MapDataContext): Promise<GeoTripOutput> {
  const roundtrip = input.roundtrip ?? true;
  const exchange = osrmTripExchange(input.points, input);
  const reply = await geoSend(context, {
    source: "OSRM",
    what: `the trip of ${input.points.length} points`,
    exchange,
    timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    givenHost: input.baseUrl !== undefined,
    spanUrl: withoutPoints(exchange.url),
  });
  const trip = osrmTrip(reply, input.points.length, roundtrip);
  return {
    order: [...trip.order],
    legs: trip.legs.map((leg) => ({ ...leg })),
    seconds: trip.seconds,
    meters: trip.meters,
    snapped: trip.snapped.map((snap) => ({ ...snap, point: { ...snap.point } })),
    attribution: OSRM_ATTRIBUTION,
  };
}
