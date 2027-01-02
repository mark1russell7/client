/**
 * geo.osmFeatures procedure
 *
 * Give the features of OpenStreetMap in a box, through the Overpass API
 */

import type { MapDataContext } from "../../polite.js";
import type { GeoOsmFeaturesInput, GeoOsmFeaturesOutput } from "../../types.js";
import { overpassFeatures } from "./overpass.js";

/**
 * This function gives the features of OpenStreetMap that the selectors select in a box. It sends
 * one Overpass query at the pace of the host of the server.
 */
export async function geoOsmFeatures(input: GeoOsmFeaturesInput, context: MapDataContext): Promise<GeoOsmFeaturesOutput> {
  return overpassFeatures(input.bbox, "the OpenStreetMap features of a box", input, context);
}
