/**
 * geo.lineReference procedure
 *
 * Answer many queries of one line with one plane
 */

import { lineReference } from "@mark1russell7/geo";
import type { GeoLineReferenceInput, GeoLineReferenceOutput } from "../../types.js";

/**
 * This function puts the line on the default plane one time, with `lineReference` of
 * `@mark1russell7/geo`. Then it gives the answer of each query.
 */
export async function geoLineReference(input: GeoLineReferenceInput): Promise<GeoLineReferenceOutput> {
  const reference = lineReference(input.line);
  return {
    lengthMeters: reference.lengthMeters,
    nearest: input.nearestTo.map((query) => reference.nearest(query)),
    points: input.pointsAt.map((query) => reference.pointAt(query.alongMeters, query.offsetMeters)),
  };
}
