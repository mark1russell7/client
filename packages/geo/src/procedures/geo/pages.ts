/**
 * The pages of a feature server: one loop for `geo.arcgisFeatures` and `geo.ogcFeatures`, with the limits of both
 */

import { DEFAULT_MAX_FEATURES, DEFAULT_MAX_REQUESTS } from "../../defaults.js";
import type { ArcgisFeature } from "../../features.js";

/** One page of features, and the request of the next page. */
export interface FeaturePage<Request> {
  readonly features: readonly ArcgisFeature[];
  /** The request of the next page, or `null` on the last page. */
  readonly next: Request | null;
  /** The reason that the next page is not permitted. Then `next` is `null`, and the server has more features. */
  readonly refused?: string | undefined;
}

/** The limits of `collectPages`. */
export interface PageLimits {
  readonly maxFeatures?: number | undefined;
  readonly maxRequests?: number | undefined;
  /** The signal of the call. An abort throws, and gives no part of the features. */
  readonly signal?: AbortSignal | undefined;
}

/** The features of all pages, the number of requests, and the reason when the pages stopped before the last page. */
export interface CollectedPages {
  readonly features: ArcgisFeature[];
  readonly requests: number;
  readonly truncated: boolean;
  readonly stopped?: string | undefined;
}

/**
 * This function reads the pages of each start in sequence, and gives their features. A feature with an id is in the output one time.
 *
 * - The pages stop at `maxFeatures`, at `maxRequests`, and at a request that comes again.
 * - They stop when a page gives no feature that is new for its start, because such pages do not end.
 * - An error on the first page throws. After an error on a later page, the output has the features of the earlier pages.
 * - In each of these cases `truncated` is true, and `stopped` gives the reason.
 *
 * @param starts - The first request of each list of pages.
 * @param read - This function sends one request. It gets the number of features that the output can still take, and the number of the request.
 * @throws the error of `read` on the first request, and each error after an abort of the signal.
 */
export async function collectPages<Request>(
  starts: readonly Request[],
  limits: PageLimits,
  read: (request: Request, room: number, count: number) => Promise<FeaturePage<Request>>
): Promise<CollectedPages> {
  const { maxFeatures = DEFAULT_MAX_FEATURES, maxRequests = DEFAULT_MAX_REQUESTS, signal } = limits;
  const features: ArcgisFeature[] = [];
  const ids = new Set<string>();
  const seen = new Set<Request>();
  let requests = 0;
  const stop = (stopped: string): CollectedPages => ({ features, requests, truncated: true, stopped });
  for (const start of starts) {
    const idsOfStart = new Set<string>();
    let request: Request | null = start;
    while (request !== null) {
      if (features.length >= maxFeatures) return stop(`the output has maxFeatures (${maxFeatures}) features`);
      if (requests >= maxRequests) return stop(`the call sent maxRequests (${maxRequests}) requests`);
      if (seen.has(request)) return stop("the server gave the link of an earlier page as the next page");
      seen.add(request);
      requests += 1;
      let page: FeaturePage<Request>;
      try {
        page = await read(request, maxFeatures - features.length, requests);
      } catch (error) {
        if (requests === 1 || signal?.aborted === true) throw error;
        return stop(`the request ${requests} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
      let fresh = 0;
      for (const feature of page.features) {
        const id = feature.id === undefined ? undefined : `${typeof feature.id}:${feature.id}`;
        if (id === undefined || !idsOfStart.has(id)) fresh += 1;
        if (id !== undefined) idsOfStart.add(id);
        if (id !== undefined && ids.has(id)) continue;
        if (features.length >= maxFeatures) return stop(`the output has maxFeatures (${maxFeatures}) features`);
        if (id !== undefined) ids.add(id);
        features.push(feature);
      }
      if (page.refused !== undefined) return stop(page.refused);
      if (page.next !== null && fresh === 0) return stop("a page gave no new feature, but the server tells of more pages");
      request = page.next;
    }
  }
  return { features, requests, truncated: false };
}
