/**
 * The request of `geo.osmFeatures` and `geo.places` to an Overpass server
 */

import { DEFAULT_OVERPASS_SECONDS } from "../../defaults.js";
import { osmFeatures, overpassExchange, overpassQuery, type OsmFeatures } from "../../features.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoBox, GeoOsmFeaturesInput } from "../../types.js";

/** The transport waits this long after the time limit of the server, so the server can give its own error. */
const TRANSPORT_MARGIN_MS = 30_000;

/** The server and the selectors of a query: the common parts of the two inputs. */
type OverpassInput = Pick<GeoOsmFeaturesInput, "selectors" | "userAgent" | "baseUrl" | "timeoutSeconds">;

/**
 * This function sends one Overpass query for a box, at the pace of the host of the server, and gives the features.
 *
 * @param what - The text that tells what the request asks for, in the errors.
 * @throws Error when the server gives an error or an answer that is not an Overpass answer.
 */
export async function overpassFeatures(box: GeoBox, what: string, input: OverpassInput, context: MapDataContext): Promise<OsmFeatures> {
  const timeoutSeconds = input.timeoutSeconds ?? DEFAULT_OVERPASS_SECONDS;
  const reply = await geoSend(context, {
    source: "Overpass API",
    what,
    exchange: overpassExchange(overpassQuery(box, input.selectors, timeoutSeconds), input.userAgent, input.baseUrl),
    timeoutMs: timeoutSeconds * 1000 + TRANSPORT_MARGIN_MS,
    givenHost: input.baseUrl !== undefined,
  });
  return osmFeatures(answerJson(reply, "Overpass API"));
}
