/**
 * geo.parseLatLon, geo.parseGeometry and geo.parseGeoJson procedures
 *
 * Examine an unknown value, and give the typed value or the reason of the refusal
 */

import { parseGeoJson, parseGeometry, parseLatLon, type GeoError, type GeoJson, type Geometry, type LatLon } from "@mark1russell7/geo";
import type { GeoParseInput, GeoParseOutput } from "../../types.js";

/** The `Result` of a `parse*` function of the home. */
type Parsed<T> = { readonly tag: "ok"; readonly value: T } | { readonly tag: "err"; readonly error: GeoError };

/** This function gives the JSON form of a `Result`. JSON loses the class of a `GeoError`, so the error is a record. */
function parseOutput<T>(result: Parsed<T>): GeoParseOutput<T> {
  if (result.tag === "ok") return { tag: "ok", value: result.value };
  const { name, code, path, message } = result.error;
  return { tag: "err", error: { name, code, path, message } };
}

/** This function reads a point with `parseLatLon` of `@mark1russell7/geo`. */
export async function geoParseLatLon(input: GeoParseInput): Promise<GeoParseOutput<LatLon>> {
  return parseOutput(parseLatLon(input.value));
}

/** This function reads a GeoJSON geometry with `parseGeometry` of `@mark1russell7/geo`. */
export async function geoParseGeometry(input: GeoParseInput): Promise<GeoParseOutput<Geometry>> {
  return parseOutput(parseGeometry(input.value));
}

/** This function reads a GeoJSON object with `parseGeoJson` of `@mark1russell7/geo`. */
export async function geoParseGeoJson(input: GeoParseInput): Promise<GeoParseOutput<GeoJson>> {
  return parseOutput(parseGeoJson(input.value));
}
