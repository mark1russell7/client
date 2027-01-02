/**
 * geo.ogcFeatures procedure
 *
 * Give the items of an OGC API Features collection in a box, page by page
 */

import { ogcExchange, ogcItemsUrl, ogcPage, type OgcFeature, type SkippedElement } from "../../features.js";
import { answerJson, geoSend, type MapDataContext } from "../../polite.js";
import type { GeoOgcFeaturesInput, GeoOgcFeaturesOutput } from "../../types.js";

const DEFAULT_PAGE_SIZE = 1000;
const DEFAULT_MAX_FEATURES = 10_000;
const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * This function gives the items of an OGC API Features collection in a box. It asks for the first page. Then it follows
 * the `next` link of each page at the pace of the host, until the last page or `maxFeatures`. A feature with an id is
 * in the output one time. A feature with a geometry that is not valid goes to `skipped`.
 *
 * @throws Error when a `next` link goes to another origin than the URL of the items.
 */
export async function geoOgcFeatures(input: GeoOgcFeaturesInput, context: MapDataContext): Promise<GeoOgcFeaturesOutput> {
  const pageSize = input.pageSize ?? DEFAULT_PAGE_SIZE;
  const maxFeatures = input.maxFeatures ?? DEFAULT_MAX_FEATURES;
  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const origin = new URL(input.itemsUrl).origin;
  const features: OgcFeature[] = [];
  const ids = new Set<string>();
  const seen = new Set<string>();
  const skipped: SkippedElement[] = [];
  let requests = 0;
  let truncated = false;
  let url: string | null = ogcItemsUrl({
    itemsUrl: input.itemsUrl,
    bbox: input.bbox,
    params: input.params,
    filter: input.filter,
    filterLang: input.filterLang,
    datetime: input.datetime,
    properties: input.properties,
    limit: Math.min(pageSize, maxFeatures),
  });
  while (url !== null) {
    if (features.length >= maxFeatures) {
      truncated = true;
      break;
    }
    seen.add(url);
    const reply = await geoSend(context, { source: "OGC API Features server", what: `the items of the page ${requests + 1}`, exchange: ogcExchange(url, input.userAgent), timeoutMs });
    requests += 1;
    const page = ogcPage(answerJson(reply, "The OGC API Features server"), url);
    skipped.push(...(page.skipped ?? []));
    for (const feature of page.features) {
      if (features.length >= maxFeatures) {
        truncated = true;
        break;
      }
      const id = feature.id === undefined ? undefined : `${typeof feature.id}:${feature.id}`;
      if (id !== undefined && ids.has(id)) continue;
      if (id !== undefined) ids.add(id);
      features.push(feature);
    }
    if (truncated || page.next === null) break;
    if (new URL(page.next).origin !== origin) throw new Error(`The next link of the OGC API Features server goes to another origin: ${new URL(page.next).origin}`);
    if (page.features.length + (page.skipped?.length ?? 0) === 0 || seen.has(page.next)) {
      // The server tells of a next page but gives no feature, or it gives a page again: the pages do not end.
      truncated = true;
      break;
    }
    url = page.next;
  }
  return { collection: { type: "FeatureCollection", features }, requests, truncated, ...(skipped.length > 0 ? { skipped } : {}) };
}
