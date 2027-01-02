/**
 * geo.elevation procedure
 *
 * Give the elevation at points of the United States, from the USGS 3D Elevation Program (3DEP)
 */

import { isRecord } from "@mark1russell7/optional/read";
import { ELEVATION_ATTRIBUTION, imageSamples, imageSamplesExchange } from "../../image.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoElevationInput, GeoElevationOutput } from "../../types.js";

const DEFAULT_TIMEOUT_MS = 30_000;

/** The number of points of one request. Their URL is shorter than `MAX_URL_LENGTH`. */
const POINTS_OF_REQUEST = 100;

/** This function gives the places of the points that an answer has a sample for. `imageSamples` examined the form of the answer. */
function sampledPoints(answer: unknown): ReadonlySet<unknown> {
  const samples = isRecord(answer) && Array.isArray(answer["samples"]) ? answer["samples"] : [];
  return new Set(samples.map((sample: unknown) => (isRecord(sample) ? sample["locationId"] : undefined)));
}

/**
 * This function gives the elevation of each point, in metres above the datum NAVD88. It sends one GET for each 100
 * points, in sequence, at the pace of the host. The requests go only to the image service of 3DEP. A point with no data
 * has the elevation null, for example a point that is not in the United States. A point that the answer has no sample for also
 * has `noSample: true`, because its elevation is not known.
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
    const answer = answerJson(reply, "The USGS elevation service");
    const samples = imageSamples(answer, part);
    const given = sampledPoints(answer);
    for (const [index, { lat, lon, value, resolution }] of samples.entries()) {
      points.push({ lat, lon, meters: value, resolution, ...(given.has(index) ? {} : { noSample: true as const }) });
    }
  }
  return { points, attribution: ELEVATION_ATTRIBUTION };
}
