/**
 * The loop over the pages of a list. The lists of the REST API and the connections of GraphQL use this one loop.
 *
 * - The caller gives the read of one page. The page names its next page: a number for the REST API, a cursor for GraphQL.
 * - The loop gives `undefined` for a list that it cannot read to its end. It does not give a part of a list.
 * - Each list counts one time in a metric with its outcome. A list with no whole read also gives a WARN record with the active trace.
 *   With no SDK, the API of OpenTelemetry does nothing.
 */

import { logs, metrics, SeverityNumber } from "@opentelemetry/api";

/** The scope name of the metric and the records of `readPages`. */
export const PAGES_SCOPE = "@procedures/gh";

/** The name of the metric of `readPages`: the count of the lists by their outcome. */
export const PAGES_METRIC = "gh.list.reads";

/** One page of a list. */
export interface ListPage<T, C> {
  /** These are the items of the page, in the order of the list. */
  readonly items: readonly T[];
  /** This value names the next page. It is `undefined` on the last page. */
  readonly next?: C | undefined;
}

/** The end of the read of a list. */
type Outcome = "whole" | "unread" | "too-long" | "failed";

/** This function counts the read of one list, and writes a record when the read is not whole. */
function record(list: string, outcome: Outcome, pages: number): void {
  const attributes = { "gh.list": list, "gh.outcome": outcome };
  metrics.getMeter(PAGES_SCOPE).createCounter(PAGES_METRIC, { unit: "{list}", description: "The lists of GitHub that a reader read." }).add(1, attributes);
  if (outcome === "whole") return;
  logs.getLogger(PAGES_SCOPE).emit({
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `the list ${list} has no whole read: ${outcome}`,
    attributes: { ...attributes, "gh.list.pages": pages },
  });
}

/**
 * This function gives the items of all the pages of a list, or `undefined` when it cannot read the whole list. It cannot read a list
 * with a page that `read` cannot read, with more pages than `mostPages`, or with a page that names itself as the next one.
 * An error of `read` goes to the caller.
 *
 * @param list - The name of the list for the telemetry, with no owner and no number
 * @param first - The name of the first page
 * @param mostPages - The most pages of the list
 * @param read - The read of one page. It gives `undefined` for a page that it cannot read
 * @throws RangeError when `mostPages` is not a whole number of 1 or more
 */
export async function readPages<T, C>(list: string, first: C, mostPages: number, read: (page: C) => Promise<ListPage<T, C> | undefined>): Promise<readonly T[] | undefined> {
  if (!Number.isSafeInteger(mostPages) || mostPages < 1) throw new RangeError("The most pages of a list are not a whole number of 1 or more.");
  const items: T[] = [];
  let at = first;
  let pages = 0;
  let outcome: Outcome = "failed";
  try {
    while (pages < mostPages) {
      pages += 1;
      const page = await read(at);
      if (page === undefined || (page.next !== undefined && page.next === at)) {
        outcome = "unread";
        return undefined;
      }
      for (const item of page.items) items.push(item);
      if (page.next === undefined) {
        outcome = "whole";
        return items;
      }
      at = page.next;
    }
    outcome = "too-long";
    return undefined;
  } finally {
    record(list, outcome, pages);
  }
}
