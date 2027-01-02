/** The rules of a call that reads many pages: one time limit for all the pages, and an error when a page repeats. */

import type { Pace } from "polite-crawler/api";

/** The default time limit of a call that reads many pages, in milliseconds. */
export const DEFAULT_PAGES_TIMEOUT_MS = 120_000;

/**
 * This function gives a reader of the time that is left for the pages of one call.
 *
 * @throws Error from the reader, when the time limit of the call ended before the last page.
 */
export function pagesBudget(pace: Pace, source: string, timeoutMs: number): (pages: number) => number {
  const end = pace.now() + timeoutMs;
  return (pages) => {
    const left = end - pace.now();
    if (left > 0) return left;
    throw new Error(`${source} has more pages after ${pages}, and the time limit of the call ended (${timeoutMs} ms): give a smaller box, a larger page or a larger timeoutMs`);
  };
}

/**
 * This function gives a check of the pages of one query. A server that does not read the offset gives the same page again and again, so
 * the pages do not end. The check throws when no feature of a page is new, or when a page with no ids has the same body as the page before.
 */
export function pageCheck(source: string): (features: readonly { readonly id?: string | number | undefined }[], body: string) => void {
  const ids = new Set<string>();
  let last: string | undefined;
  return (features, body) => {
    const keys = features.flatMap(({ id }) => (id === undefined ? [] : [`${typeof id}:${id}`]));
    const repeats = features.length > 0 && (body === last || (keys.length === features.length && keys.every((key) => ids.has(key))));
    if (repeats) throw new Error(`${source} gave a page again: it does not give its features page by page, so ask for a smaller box with one page`);
    for (const key of keys) ids.add(key);
    last = body;
  };
}
