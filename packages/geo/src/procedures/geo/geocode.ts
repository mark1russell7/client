/**
 * geo.geocode procedure
 *
 * Find the coordinates of an address or a place name, from OpenStreetMap Nominatim, at the pace of its host
 */

import { nominatimExchange, nominatimFirst, type GeocodeResult, type NominatimSearchOptions } from "../../geo.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";

/** The input of `geoGeocode`. */
export interface GeoGeocodeInput extends NominatimSearchOptions {
  /** An address or a place name. */
  readonly query: string;
  /** The User-Agent that names the application. The Nominatim policy requires it. */
  readonly userAgent: string;
  /** The time limit of one request, in milliseconds. */
  readonly timeoutMs: number;
}

/**
 * This function gives the coordinates of an address or a place name, or `undefined` when Nominatim finds nothing.
 * The request is one GET, at the pace of its host: one request in progress and a rest of at least one second
 * between two requests, as the Nominatim policy asks. The messages of an error do not contain the query.
 *
 * @throws Error when Nominatim gives a status that is not 200, or a body that is not a JSON list.
 */
export async function geoGeocode(input: GeoGeocodeInput, context: MapDataContext): Promise<GeocodeResult | undefined> {
  const reply = await geoSend(context, {
    source: "Nominatim",
    // The query can be the address of a person, so it is not in the text of an error
    what: "the search of a place",
    exchange: nominatimExchange(input.query, input),
    timeoutMs: input.timeoutMs,
    givenHost: input.baseUrl !== undefined,
  });
  const rows = answerJson(reply, "Nominatim");
  // An object, for example the error of a proxy, does not tell that the place is unknown
  if (!Array.isArray(rows)) throw new Error("Nominatim gave an answer that is not a list of places");
  return nominatimFirst(rows, input.query);
}
