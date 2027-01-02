/**
 * geo.elevation procedure
 *
 * Give the elevation at points of the United States, from the USGS 3D Elevation Program (3DEP)
 */

import { ELEVATION_ATTRIBUTION, imageSamples, imageSamplesExchange } from "../../image.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoElevationInput, GeoElevationOutput } from "../../types.js";

const DEFAULT_TIMEOUT_MS = 30_000;

/** The number of points of one request. Their URL is shorter than `MAX_URL_LENGTH`. */
const POINTS_OF_REQUEST = 100;

/**
 * This function gives the elevation of each point, in metres above the datum NAVD88. It sends one GET for each 100
 * points, in sequence, at the pace of the host. The requests go only to the image service of 3DEP. A point with no data
 * has the elevation null, for example a point that is not in the United States.
 *
 * @throws Error when the service gives a status other than 200, or an answer that is not a list of samples.
 */
export async function geoElevation(input: GeoElevationInput, context: MapDataContext): Promise<GeoElevationOutput> {
  const points: GeoElevationOutput["points"] = [];
  for (let at = 0; at < input.points.length; at += POINTS_OF_REQUEST) {
    const part = input.points.slice(at, at + POINTS_OF_REQUEST);
    const reply = await geoSend(context, {
      source: "USGS elevation service",
      what: `the elevation of the points from ${at}`,
      exchange: imageSamplesExchange(part, input.userAgent, { interpolation: input.interpolation ?? "bilinear" }),
      timeoutMs: input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    });
    for (const { lat, lon, value, resolution } of imageSamples(answerJson(reply, "The USGS elevation service"), part)) {
      points.push({ lat, lon, meters: value, resolution });
    }
  }
  return { points, attribution: ELEVATION_ATTRIBUTION };
}
