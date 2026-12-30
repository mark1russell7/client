/**
 * The advisories of npm packages from OSV, the public database of vulnerabilities (`https://google.github.io/osv.dev/api/`).
 *
 * - `osvBatchRequest` gives the request of one batch query, and `osvBatch` reads its parsed answer. Both are pure.
 * - `readOsvAdvisories` reads the advisories of each package through the fetch of the caller, with each batch and page.
 *
 * A request holds only the names of the packages, and no version and no key. The entry has no Node built-in.
 */
import { isRecord, textOf } from "@mark1russell7/optional/read";
import { parseJsonOrUndefined } from "@procedures/json";
import { assertExistingPackageName } from "./measures/shared.js";

/** The address of the API of OSV. */
export const OSV_API = "https://api.osv.dev";

/** The most queries of one batch, from the documentation of the API. */
export const OSV_BATCH_LIMIT = 1000;

/** The most pages that `readOsvAdvisories` reads for one batch. */
export const OSV_PAGE_LIMIT = 20;

/** The form of an id. An id often goes into a URL or into Markdown, so it has no other character. */
const OSV_ID = /^[A-Za-z][A-Za-z0-9]*-[A-Za-z0-9._-]{1,120}$/;

/** One query of a batch: a package of npm, and the page of its answer. */
export interface OsvQuery {
  readonly package: string;
  /** The token of a next page. Null: the first page. */
  readonly page: string | null;
}

/** The request of one batch. Its fields fit the `init` of `fetch` and the `Exchange` of `polite-crawler/api`. */
export interface OsvRequest {
  readonly method: "POST";
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: string;
}

/** The ids of the advisories of one package, for example `GHSA-...` or `MAL-...`. An empty list: OSV knows no advisory. */
export interface OsvRow {
  readonly package: string;
  readonly ids: readonly string[];
}

/** The answer of one batch. */
export interface OsvBatch {
  /** One row for each query that has a readable result, in the order of the queries. */
  readonly rows: readonly OsvRow[];
  /** The queries of the next pages. Send them in a new batch. */
  readonly next: readonly OsvQuery[];
  /** The count of the results, the ids and the page tokens that are not readable. With a count above 0, the answer is not complete. */
  readonly bad: number;
}

/**
 * This function makes the request of one batch. The caller keeps the limit `OSV_BATCH_LIMIT`, and examines the names: OSV
 * gives no advisory for a name that cannot exist, for example `zod@4.0.0`. `readOsvAdvisories` refuses such a name.
 */
export function osvBatchRequest(queries: readonly OsvQuery[], api: string = OSV_API): OsvRequest {
  const body = { queries: queries.map(({ package: name, page }) => ({ package: { ecosystem: "npm", name }, ...(page === null ? {} : { page_token: page }) })) };
  return { method: "POST", url: `${api}/v1/querybatch`, headers: { accept: "application/json", "content-type": "application/json" }, body: JSON.stringify(body) };
}

/**
 * This function reads the parsed answer of a batch. A complete answer has one result for each query, in the order of the
 * queries. The function gives null for another count and for an error body. A package with no advisory has the result `{}`.
 * A result, an id or a page token that is not readable counts in `bad`, and the other ids stay.
 */
export function osvBatch(answer: unknown, queries: readonly OsvQuery[]): OsvBatch | null {
  const results = isRecord(answer) ? answer["results"] : undefined;
  if (!Array.isArray(results) || results.length !== queries.length) return null;
  const rows: OsvRow[] = [];
  const next: OsvQuery[] = [];
  let bad = 0;
  for (const [index, query] of queries.entries()) {
    const result: unknown = results[index];
    const vulns = isRecord(result) ? (result["vulns"] === undefined ? [] : result["vulns"]) : null;
    if (!isRecord(result) || !Array.isArray(vulns)) {
      bad += 1;
      continue;
    }
    const ids = new Set<string>();
    for (const vuln of vulns as unknown[]) {
      const id = isRecord(vuln) ? textOf(vuln, "id") : undefined;
      if (id !== undefined && OSV_ID.test(id)) ids.add(id);
      else bad += 1;
    }
    rows.push({ package: query.package, ids: [...ids] });
    const page = result["next_page_token"];
    if (typeof page !== "string" && page !== undefined) bad += 1;
    else if (page) next.push({ package: query.package, page });
  }
  return { rows, next, bad };
}

/** The kinds of `OsvError`. */
export type OsvErrorCode =
  /** OSV answered a status that is not 200, for example 400 or 503. */
  | "OSV_STATUS"
  /** The answer is not complete: it is cut, it is no JSON, or it has a result that is not readable. */
  | "OSV_ANSWER"
  /** The answer has more pages than `OSV_PAGE_LIMIT`. */
  | "OSV_PAGES";

/** An error of `readOsvAdvisories`. Its message names no package and no advisory. */
export class OsvError extends Error {
  readonly code: OsvErrorCode;

  override readonly name = "OsvError";

  constructor(code: OsvErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** A fetch that sends the request of a batch. `globalThis.fetch` fits this type. */
export type OsvFetch = (
  url: string,
  init: { readonly method: "POST"; readonly headers: Record<string, string>; readonly body: string },
) => Promise<{ readonly status: number; readonly text: () => Promise<string> }>;

/**
 * This function reads the ids of the advisories of each package, and gives one row for each package. It follows each next
 * page. It sends the batches one after the other, and it sends no failed request again.
 *
 * A read that is not complete gives no rows, because a package with a lost advisory looks like a safe one.
 *
 * @throws An error for a name that cannot exist, before the first request. OSV gives no advisory for it, so it looks safe.
 * @throws OsvError for a status that is not 200, an answer that is not complete, and too many pages.
 */
export async function readOsvAdvisories(fetch: OsvFetch, packages: readonly string[], api: string = OSV_API): Promise<OsvRow[]> {
  packages.forEach(assertExistingPackageName);
  const found = new Map<string, Set<string>>(packages.map((name) => [name, new Set<string>()]));
  const names = [...found.keys()];
  for (let start = 0; start < names.length; start += OSV_BATCH_LIMIT) {
    let queries: readonly OsvQuery[] = names.slice(start, start + OSV_BATCH_LIMIT).map((name) => ({ package: name, page: null }));
    for (let page = 0; queries.length > 0; page += 1) {
      if (page === OSV_PAGE_LIMIT) throw new OsvError("OSV_PAGES", `The answer of OSV has more than ${OSV_PAGE_LIMIT} pages`);
      const { url, method, headers, body } = osvBatchRequest(queries, api);
      const response = await fetch(url, { method, headers, body });
      if (response.status !== 200) throw new OsvError("OSV_STATUS", `OSV answered HTTP ${response.status} for a batch of ${queries.length} packages`);
      const batch = osvBatch(parseJsonOrUndefined(await response.text()), queries);
      if (batch === null || batch.bad > 0) throw new OsvError("OSV_ANSWER", `The answer of OSV for a batch of ${queries.length} packages is not complete`);
      for (const row of batch.rows) for (const id of row.ids) found.get(row.package)!.add(id);
      queries = batch.next;
    }
  }
  return [...found].map(([name, ids]) => ({ package: name, ids: [...ids].sort() }));
}
