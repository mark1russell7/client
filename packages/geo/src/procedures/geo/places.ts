/**
 * geo.places procedure
 *
 * Give the places of a kind or a brand near a point, from OpenStreetMap through the Overpass API
 */

import { osmFeatures, overpassExchange, overpassQuery } from "../../features.js";
import { osmPlaces, placesBox } from "../../places.js";
import { DEFAULT_ATTEMPTS, answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoPlacesInput, GeoPlacesOutput } from "../../types.js";

/** The time limit of the query on the server, in seconds, when the input has none. */
const DEFAULT_TIMEOUT_SECONDS = 60;

/** The transport waits this long after the time limit of the server, so the server can give its own error. */
const TRANSPORT_MARGIN_MS = 30_000;

/** The largest number of places of the output, when the input has none. */
const DEFAULT_LIMIT = 50;

/**
 * This function gives the places that the selectors select within the radius of the center, nearest first: for example
 * `{ key: "brand", values: ["Pandora"] }` or `{ key: "shop", values: ["cosmetics"] }`. Each place has its name, brand,
 * kind, point, distance, address, opening hours (the text of the map) and tags. It sends one Overpass query, for the box
 * of the circle, at the pace of the host of the server.
 *
 * @throws RangeError when the center is not on the map, or the radius is too large.
 * @throws Error when the server gives an error or an answer that is not an Overpass answer.
 */
export async function geoPlaces(input: GeoPlacesInput, context: MapDataContext): Promise<GeoPlacesOutput> {
  const timeoutSeconds = input.timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS;
  const box = placesBox(input.center, input.radiusKm);
  const exchange = overpassExchange(overpassQuery(box, input.selectors, timeoutSeconds), input.userAgent, input.baseUrl);
  const reply = await geoSend(context, {
    source: "Overpass API",
    what: `the OpenStreetMap places within ${input.radiusKm} km of a point`,
    exchange,
    timeoutMs: DEFAULT_ATTEMPTS * (timeoutSeconds * 1000 + TRANSPORT_MARGIN_MS),
    sendTimeoutMs: timeoutSeconds * 1000 + TRANSPORT_MARGIN_MS,
  });
  const found = osmPlaces(osmFeatures(answerJson(reply, "Overpass API")), input.center, input.radiusKm, input.limit ?? DEFAULT_LIMIT);
  return {
    places: found.places.map((place) => ({ ...place, point: { ...place.point }, address: { ...place.address }, tags: { ...place.tags } })),
    skipped: found.skipped.map((element) => ({ ...element })),
    truncated: found.truncated,
    ...(found.dataAt !== undefined ? { dataAt: found.dataAt } : {}),
    attribution: found.attribution,
  };
}
