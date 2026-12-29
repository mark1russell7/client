/**
 * `@procedures/gh/rollup`: the checks of a commit, also when the commit has more than 100 of them.
 *
 * GitHub gives at most 100 checks in one page of a GraphQL answer. One page of a longer list has no sure state: the newest run of a
 * check can be on the next page. `readRollup` reads all the pages, and `readRollupState` gives the state from all the checks.
 *
 * The functions start no program and open no connection: the caller gives the send of a GraphQL request. The request and the
 * extractor of one page are pure functions. This entry point registers no procedures.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { effectiveRollupState, isRedRollup, ROLLUP_SELECTION, type RollupContext, type StateRollup } from "./checks.js";
import { readPages, type ListPage } from "./pages.js";
import { isRepoRef } from "./states.js";

/** A commit of a repository `owner/name`. */
export interface CommitRef {
  readonly repo: string;
  /** This text is the SHA of the commit. */
  readonly sha: string;
}

/** A GraphQL query with its variables. */
export interface GraphqlRequest {
  readonly query: string;
  readonly variables: Readonly<Record<string, string>>;
}

/** This function sends one GraphQL request and gives the parsed body of the answer, with `data` and `errors`. */
export type GraphqlSend = (request: GraphqlRequest) => Promise<unknown>;

/** The options of the read of a rollup. */
export interface RollupOptions {
  /** This rollup is the first page, when the caller has it. The read then starts after that page. */
  readonly first?: StateRollup | null | undefined;
  /** This count is the most pages. The default is `ROLLUP_MOST_PAGES`. */
  readonly mostPages?: number | undefined;
}

/** The most pages of the checks of one commit: 2,000 checks. */
export const ROLLUP_MOST_PAGES = 20;

const PAGE_SELECTION = ROLLUP_SELECTION.replace("contexts(first: 100)", "contexts(first: 100, after: $after)");
const QUERY = `query($owner: String!, $name: String!, $sha: String!, $after: String) { repository(owner: $owner, name: $name) { object(expression: $sha) { ... on Commit { ${PAGE_SELECTION} } } } }`;

/**
 * This function gives the request of one page of the checks of a commit.
 *
 * @param ref - The commit
 * @param after - The cursor of the last page, or no value for the first page
 * @throws RangeError when the repository is not `owner/name`
 */
export function rollupPageRequest(ref: CommitRef, after?: string): GraphqlRequest {
  if (!isRepoRef(ref.repo)) throw new RangeError(`a repository must be owner/name, not ${JSON.stringify(ref.repo)}`);
  const [owner = "", name = ""] = ref.repo.split("/");
  return { query: QUERY, variables: { owner, name, sha: ref.sha, ...(after === undefined ? {} : { after }) } };
}

/** This function gives the cursor of the next page from `pageInfo`, or `undefined` on the last page. A next page with no cursor makes a page that nobody can read: `false`. */
function nextOf(info: unknown): string | undefined | false {
  if (!isRecord(info) || info["hasNextPage"] !== true) return undefined;
  const cursor = info["endCursor"];
  return typeof cursor === "string" && cursor !== "" ? cursor : false;
}

/**
 * This function gives the page of an answer to `rollupPageRequest`: its rollup, which is null for a commit with no check, and the cursor
 * of the next page. It gives `undefined` for an answer with errors, for a commit that GitHub does not find, and for an unknown form.
 */
export function extractRollupPage(body: unknown): { readonly roll: StateRollup | null; readonly next: string | undefined } | undefined {
  if (!isRecord(body) || body["errors"] !== undefined || !isRecord(body["data"])) return undefined;
  const { repository } = body["data"];
  const commit = isRecord(repository) ? repository["object"] : undefined;
  if (!isRecord(commit)) return undefined;
  const { statusCheckRollup: roll } = commit;
  if (roll === null) return { roll: null, next: undefined };
  if (!isRecord(roll) || typeof roll["state"] !== "string" || !isRecord(roll["contexts"])) return undefined;
  const { nodes, totalCount, pageInfo } = roll["contexts"];
  const next = nextOf(pageInfo);
  if (!Array.isArray(nodes) || !nodes.every(isRecord) || typeof totalCount !== "number" || next === false) return undefined;
  return { roll: { state: roll["state"], contexts: { totalCount, pageInfo: { hasNextPage: next !== undefined, endCursor: next ?? null }, nodes: nodes as RollupContext[] } }, next };
}

/**
 * This function gives the rollup of a commit with all its checks. It gives null for a commit with no check, and `undefined` when it
 * cannot read all the pages. An error of `send` goes to the caller.
 *
 * When a check comes between two pages, `totalCount` is not the count of the checks. `rollupState` then gives `UNREAD`.
 *
 * @param send - The send of one GraphQL request, for example through `gh api graphql` or a POST to `/graphql`
 * @param ref - The commit
 * @param options - The first page of the caller, and the most pages
 */
export async function readRollup(send: GraphqlSend, ref: CommitRef, options: RollupOptions = {}): Promise<StateRollup | null | undefined> {
  const { first, mostPages = ROLLUP_MOST_PAGES } = options;
  if (first === null) return null;
  if (first !== undefined && first.contexts.totalCount === first.contexts.nodes.length) return first;
  // A first page of an older query has no cursor. The read then starts at the first check.
  const start = first === undefined ? undefined : nextOf(first.contexts.pageInfo) || undefined;
  let last: StateRollup | null = null;
  const nodes = await readPages<RollupContext, string>("checks of a commit", start ?? "", mostPages, async (after): Promise<ListPage<RollupContext, string> | undefined> => {
    const page = extractRollupPage(await send(rollupPageRequest(ref, after === "" ? undefined : after)));
    if (page === undefined) return undefined;
    last = page.roll;
    return { items: page.roll?.contexts.nodes ?? [], next: page.next };
  });
  if (nodes === undefined) return undefined;
  const end = last as StateRollup | null;
  // A later page with no rollup does not agree with the first page, so the list has no sure end.
  if (end === null) return nodes.length === 0 && start === undefined ? null : undefined;
  return { state: end.state, contexts: { totalCount: end.contexts.totalCount ?? 0, nodes: [...(start === undefined ? [] : (first?.contexts.nodes ?? [])), ...nodes] } };
}

/**
 * This function is `effectiveRollupState` for a commit with any count of checks. A red state of GitHub stays red, unless the newest run
 * of each check name is clear. A first page that is not red, or that is the whole list, needs no read.
 *
 * It gives null for a commit with no check. When it cannot read all the pages, it gives the state of the first page of the caller, or
 * `undefined` with no such page.
 */
export async function readRollupState(send: GraphqlSend, ref: CommitRef, options: RollupOptions = {}): Promise<string | null | undefined> {
  const { first } = options;
  if (first === null) return null;
  if (first !== undefined && !isRedRollup(first.state)) return first.state;
  const roll = await readRollup(send, ref, options);
  return roll === undefined ? first?.state : effectiveRollupState(roll);
}
