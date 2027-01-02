/**
 * geo.ogcFeatures procedure
 *
 * Give the items of an OGC API Features collection in a box, page by page
 */

import { DEFAULT_MAX_FEATURES, DEFAULT_PAGE_SIZE, DEFAULT_TIMEOUT_MS } from "../../defaults.js";
import { ogcExchange, ogcItemsUrl, ogcPage } from "../../features.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoOgcFeaturesInput, GeoOgcFeaturesOutput } from "../../types.js";
import { collectPages } from "./pages.js";

/** This function gives a next link with `https` when it goes to the host of the items with `http`, as a server behind a proxy writes it. */
function raiseToHttps(next: string, itemsUrl: URL): URL {
  const url = new URL(next);
  if (itemsUrl.protocol === "https:" && url.protocol === "http:" && url.hostname === itemsUrl.hostname) {
    url.protocol = "https:";
    if (url.port === "") url.port = itemsUrl.port;
  }
  return url;
}

/**
 * This function gives the items of an OGC API Features collection in a box. It asks for the first page. Then it follows
 * the `next` link of each page at the pace of the host, until the last page or a limit (`collectPages`). A feature with an id is
 * in the output one time. The function does not follow a link to another origin: then the output is truncated, with the reason.
 */
export async function geoOgcFeatures(input: GeoOgcFeaturesInput, context: MapDataContext): Promise<GeoOgcFeaturesOutput> {
  const { itemsUrl, bbox, params, filter, filterLang, datetime, properties, userAgent, maxFeatures, maxRequests } = input;
  const limit = Math.min(input.pageSize ?? DEFAULT_PAGE_SIZE, maxFeatures ?? DEFAULT_MAX_FEATURES);
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const items = new URL(itemsUrl);
  const first = ogcItemsUrl({ itemsUrl, bbox, params, filter, filterLang, datetime, properties, limit });
  const { features, ...result } = await collectPages([first], { maxFeatures, maxRequests, signal: context.signal }, async (url, _room, count) => {
    const reply = await geoSend(context, { source: "OGC API Features server", what: `the items of the page ${count}`, exchange: ogcExchange(url, userAgent), timeoutMs, givenHost: true });
    const page = ogcPage(answerJson(reply, "The OGC API Features server", { withServerText: true }), url);
    if (page.next === null) return { features: page.features, next: null };
    const next = raiseToHttps(page.next, items);
    if (next.origin !== items.origin) return { features: page.features, next: null, refused: `the next link of the server goes to another origin: ${next.origin}` };
    return { features: page.features, next: next.toString() };
  });
  return { collection: { type: "FeatureCollection", features }, ...result };
}
