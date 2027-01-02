/**
 * geo.arcgisFeatures procedure
 *
 * Give the features of an ArcGIS layer in a box, page by page
 */

import { DEFAULT_PAGE_SIZE, DEFAULT_TIMEOUT_MS } from "../../defaults.js";
import { arcgisExchange, arcgisPage, bboxParts } from "../../features.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoArcgisFeaturesInput, GeoArcgisFeaturesOutput } from "../../types.js";
import { collectPages } from "./pages.js";

/**
 * This function gives the features of an ArcGIS layer in a box. It asks for the pages in
 * sequence, at the pace of the host of the layer, until the last page or a limit (`collectPages`). A box that
 * crosses the antimeridian gives two queries. A feature with an id is in the output one time.
 */
export async function geoArcgisFeatures(input: GeoArcgisFeaturesInput, context: MapDataContext): Promise<GeoArcgisFeaturesOutput> {
  const { layerUrl, where, outFields, returnGeometry, maxAllowableOffset, userAgent, maxFeatures, maxRequests } = input;
  const pageSize = input.pageSize ?? DEFAULT_PAGE_SIZE;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const starts = bboxParts(input.bbox).map((bbox) => ({ bbox, offset: 0 }));
  const { features, ...result } = await collectPages(starts, { maxFeatures, maxRequests, signal: context.signal }, async ({ bbox, offset }, room) => {
    const exchange = arcgisExchange({ layerUrl, bbox, where, outFields, returnGeometry, maxAllowableOffset, offset, pageSize: Math.min(pageSize, room), userAgent });
    const reply = await geoSend(context, { source: "ArcGIS layer", what: `the features of the layer from ${offset}`, exchange, timeoutMs, givenHost: true });
    const page = arcgisPage(answerJson(reply, "The ArcGIS layer", { withServerText: true }));
    return { features: page.features, next: page.more ? { bbox, offset: offset + page.features.length } : null };
  });
  return { collection: { type: "FeatureCollection", features }, ...result };
}
