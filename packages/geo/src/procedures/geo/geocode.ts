/**
 * geo.geocode procedure
 *
 * Find the coordinates of an address or a place name, from OpenStreetMap Nominatim, at the pace of its host
 */

import { nominatimFirst, nominatimSearchUrl, type GeocodeResult, type NominatimSearchOptions } from "../../geo.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";

/** The input of `geoGeocode`. */
export interface GeoGeocodeInput extends NominatimSearchOptions {
  /** An address or a place name. */
  readonly query: string;
  /** The User-Agent that names the application. The Nominatim policy requires it. */
  readonly userAgent: string;
  /** The time limit of the full call, in milliseconds. */
  readonly timeoutMs: number;
}

/**
 * This function gives the coordinates of an address or a place name, or `undefined` when Nominatim finds nothing.
 * The request is one GET, at the pace of its host: one request in progress and a rest of at least one second
 * between two requests, as the Nominatim policy asks. The messages of an error do not contain the query.
 *
 * @throws Error when Nominatim gives a status that is not 200, or a body that is not JSON.
 */
export async function geoGeocode(input: GeoGeocodeInput, context: MapDataContext): Promise<GeocodeResult | undefined> {
  const reply = await geoSend(context, {
    source: "Nominatim",
    // The query can be the address of a person, so it is not in the text of an error
    what: "the search of a place",
    exchange: {
      method: "GET",
      url: nominatimSearchUrl(input.query, input),
      headers: { accept: "application/json", "user-agent": input.userAgent },
      body: null,
    },
    timeoutMs: input.timeoutMs,
  });
  return nominatimFirst(answerJson(reply, "Nominatim", [input.query]), input.query);
}
