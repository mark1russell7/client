/** The skipped features of a procedure that reads many pages. */

import type { SkippedElement } from "../../features.js";

/** This expression matches the place of a feature with no id in its page. */
const PLACE = /^features\[\d+\]$/;

/** The skipped features of all the pages, in the order of the pages. */
export interface SkippedFeatures {
  /** This method adds the skipped features of one page. `request` is the number of the request, from 1. */
  add(page: readonly SkippedElement[] | undefined, request: number): void;
  /** This method gives the field `skipped` of the output, or no field when no feature was skipped. */
  field(): { skipped?: SkippedElement[] };
}

/**
 * This function makes an empty list of skipped features. A feature with an id is in the list one time, also when two pages
 * have it. A feature with no id gets the number of its request and its place in the page, for example `request 2, features[0]`.
 */
export function skippedFeatures(): SkippedFeatures {
  const byId = new Map<string, SkippedElement>();
  return {
    add: (page = [], request) => {
      for (const { id, reason } of page) {
        const name = PLACE.test(id) ? `request ${request}, ${id}` : id;
        if (!byId.has(name)) byId.set(name, { id: name, reason });
      }
    },
    field: () => (byId.size > 0 ? { skipped: [...byId.values()] } : {}),
  };
}
