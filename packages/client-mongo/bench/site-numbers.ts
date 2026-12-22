/**
 * The measured numbers of the page of this package on the site. The nightly workflow measures them with `site-run.ts`,
 * and `site-results.ts` writes one result file for each. This file has no imports, so a test of the site reads it too.
 */

/** One number of the page: the statistic of one arm in one case of the tenant load bench. */
export interface SiteNumber {
  readonly case: string;
  readonly arm: "store" | "partition";
  readonly stat: "p99" | "rate";
}

/** The arms of the page: one counter for the collection, and a counter for each partition. */
const ARMS = ["store", "partition"] as const;

/** The cases of the page with a p99: the store keeps up in each of them. */
const P99_CASES = ["200-p1", "200-p2", "200-p4", "400-p2"] as const;

/** The case over the ceiling of one counter. The page gives its rate, because the queue of the store grows through the load. */
const RATE_CASE = "800-p2";

/** The cases of the site run. */
export const SITE_CASES: readonly string[] = [...P99_CASES, RATE_CASE];

/** The numbers of the page. */
export const SITE_NUMBERS: readonly SiteNumber[] = ARMS.flatMap((arm) => [
  ...P99_CASES.map((id): SiteNumber => ({ case: id, arm, stat: "p99" })),
  { case: RATE_CASE, arm, stat: "rate" },
]);

/** This function gives the name of the result file of a number, without its extension. */
export const siteNumberName = (number: SiteNumber): string => `${number.case}-${number.arm}-${number.stat}`;
