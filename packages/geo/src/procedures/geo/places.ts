/**
 * geo.places procedure
 *
 * Give the places of a kind or a brand near a point, from OpenStreetMap through the Overpass API
 */

import { DEFAULT_LIMIT } from "../../defaults.js";
import { osmPlaces, placesBox } from "../../places.js";
import type { MapDataContext } from "../../polite.js";
import type { GeoPlacesInput, GeoPlacesOutput } from "../../types.js";
import { overpassFeatures } from "./overpass.js";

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
  const box = placesBox(input.center, input.radiusKm);
  const features = await overpassFeatures(box, `the OpenStreetMap places within ${input.radiusKm} km of a point`, input, context);
  const found = osmPlaces(features, input.center, input.radiusKm, input.limit ?? DEFAULT_LIMIT);
  return {
    places: found.places.map((place) => ({ ...place, point: { ...place.point }, address: { ...place.address }, tags: { ...place.tags } })),
    skipped: found.skipped.map((element) => ({ ...element })),
    truncated: found.truncated,
    ...(found.dataAt !== undefined ? { dataAt: found.dataAt } : {}),
    attribution: found.attribution,
  };
}
