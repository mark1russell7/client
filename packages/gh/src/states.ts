/**
 * The states of many pull requests, files and commits, read in few calls.
 *
 * Each function is pure: a builder gives the text of a GraphQL query, and a reader gives the states from the answer. The
 * caller sends the query with any transport, for example `gh api graphql -f query=<query>` or a POST to `/graphql`.
 * One query reads many pull requests or files of many repositories: one alias for each repository and each item.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { REPO_PATTERN } from "./ref-patterns.js";

/** A pull request of a repository `owner/name`. */
export interface PullRef {
  readonly repo: string;
  readonly number: number;
}

/** A path in a repository `owner/name`. */
export interface FileRef {
  readonly repo: string;
  readonly path: string;
}

/** A commit of a pull request, as `pullCommitsOf` reads it. */
export interface PullCommit {
  /** The full commit id. */
  readonly oid: string;
  /** The first line of the message. Absent when the answer has none. */
  readonly headline?: string | undefined;
  /** The count of the parents. A merge commit has 2 or more. */
  readonly parents: number;
  /** The committer time, in ISO 8601. A cherry-pick and a rebase give a new committer time. */
  readonly committedAt: string;
  /** The name of the author, and the login when GitHub knows the account. Each one is null when GitHub gives none. */
  readonly author: { readonly name: string | null; readonly login: string | null };
}

/** The commits of a pull request. When `total` is more than the length of `commits`, the query did not read the oldest commits. */
export interface PullCommits {
  readonly total: number;
  /** The commits in the order of GitHub. The last one is the head. The order is not the order of the times. */
  readonly commits: readonly PullCommit[];
}

/** The state of a pull request: merged, open, closed, or missing (GitHub does not find it). Null when the read failed. */
export type PullState = "merged" | "open" | "closed" | "missing" | null;

/**
 * The place of a commit: on the default branch (the branch has it), off it (another branch only), or missing.
 * Null when the read failed.
 */
export type CommitPlace = "on-main" | "off-main" | "missing" | null;

/** A GraphQL query and the key of each alias, for example `r0.p1` to `owner/name#12`. */
export interface StatesQuery {
  readonly query: string;
  readonly keys: ReadonlyMap<string, string>;
}

/** The most items in one query. GitHub limits the cost of a query, and 50 items stay far below the limit. */
export const STATES_BATCH = 50;

/** This function gives the key of a pull request in the maps of states: `owner/name#n`. */
export function pullKey(pull: PullRef): string {
  return `${pull.repo}#${pull.number}`;
}

/** This function gives the key of a file in the maps of states: `owner/name:path`. */
export function fileKey(file: FileRef): string {
  return `${file.repo}:${file.path}`;
}

/** This function splits a list into parts of `size` items at most, for one query each. */
export function inBatches<T>(list: readonly T[], size: number = STATES_BATCH): T[][] {
  if (!Number.isSafeInteger(size) || size < 1) throw new RangeError(`the size of a batch must be a whole number of 1 or more, not ${size}`);
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** This function splits `owner/name`. Each other text is refused, because GitHub reads another repository then. */
function ownerAndName(repo: string): [string, string] {
  if (!isRepoRef(repo)) throw new RangeError(`a repository must be owner/name, not ${JSON.stringify(repo)}`);
  const slash = repo.indexOf("/");
  return [repo.slice(0, slash), repo.slice(slash + 1)];
}

/** This function gives one query with one alias for each repository (`r<i>`) and each item (`<letter><j>`). */
function aliasQuery<T extends { readonly repo: string }>(items: readonly T[], letter: string, field: (item: T) => string, key: (item: T) => string): StatesQuery {
  const byRepo = new Map<string, T[]>();
  for (const item of items) {
    const list = byRepo.get(item.repo);
    if (list === undefined) byRepo.set(item.repo, [item]);
    else list.push(item);
  }
  const keys = new Map<string, string>();
  const parts: string[] = [];
  [...byRepo].forEach(([repo, list], r) => {
    const [owner, name] = ownerAndName(repo);
    const fields = list.map((item, i) => {
      keys.set(`r${r}.${letter}${i}`, key(item));
      return `${letter}${i}: ${field(item)}`;
    });
    parts.push(`r${r}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { ${fields.join(" ")} }`);
  });
  return { query: `query { ${parts.join(" ")} }`, keys };
}

/** This function refuses a number of a pull request that is not a whole number of 1 or more. */
function checkNumbers(pulls: readonly PullRef[]): void {
  for (const p of pulls) {
    if (!Number.isSafeInteger(p.number) || p.number < 1) throw new RangeError(`a pull request number must be a whole number of 1 or more, not ${p.number}`);
  }
}

/** This function gives the query of the states of some pull requests. A number that is not a whole number of 1 or more is refused. */
export function pullStatesQuery(pulls: readonly PullRef[]): StatesQuery {
  return pullFieldsQuery(pulls, "state");
}

/** The largest number that a GraphQL integer holds. */
const GRAPHQL_INT_MAX = 0x7fffffff;

/**
 * This function tells if a text is one owner and one name, `owner/name`. The parts have letters, digits, `.`, `_` and `-`, and a part is not
 * only dots. Thus a text that passes cannot change the path or the query of a request.
 */
export function isRepoRef(repo: string): boolean {
  return REPO_PATTERN.test(repo);
}

/**
 * This function tells if GitHub can have the pull request: the repository is `owner/name`, and a GraphQL integer holds the number.
 * One bad ref stops the whole query of a batch, so a caller that finds refs in a text filters them with this function first.
 */
export function isPullRef(pull: PullRef): boolean {
  return isRepoRef(pull.repo) && Number.isSafeInteger(pull.number) && pull.number >= 1 && pull.number <= GRAPHQL_INT_MAX;
}

/**
 * This function gives the query of some fields of each pull request, for example `state title`. `fields` is the text of a GraphQL
 * selection, so it comes from the code of the caller, not from an input. `pullStatesOf` reads the field `state` of the answer.
 */
export function pullFieldsQuery(pulls: readonly PullRef[], fields: string): StatesQuery {
  checkNumbers(pulls);
  return aliasQuery(pulls, "p", (p) => `pullRequest(number: ${p.number}) { ${fields} }`, pullKey);
}

/** The most commits that GitHub gives for one pull request in one query. */
export const PULL_COMMITS_MAX = 100;

/**
 * This function gives the query of the newest commits of some pull requests: the last `last` commits of each one, 1 to
 * `PULL_COMMITS_MAX` (the default).
 */
export function pullCommitsQuery(pulls: readonly PullRef[], last: number = PULL_COMMITS_MAX): StatesQuery {
  checkNumbers(pulls);
  if (!Number.isSafeInteger(last) || last < 1 || last > PULL_COMMITS_MAX) throw new RangeError(`the count of the commits must be a whole number from 1 to ${PULL_COMMITS_MAX}, not ${last}`);
  const commit = "oid messageHeadline committedDate parents { totalCount } author { name user { login } }";
  return aliasQuery(pulls, "p", (p) => `pullRequest(number: ${p.number}) { commits(last: ${last}) { totalCount nodes { commit { ${commit} } } } }`, pullKey);
}

/** This function gives the query of some paths on the default branch (`HEAD:<path>`). */
export function fileStatesQuery(files: readonly FileRef[]): StatesQuery {
  return aliasQuery(files, "f", (f) => `object(expression: ${JSON.stringify(`HEAD:${f.path}`)}) { __typename }`, fileKey);
}

/** This function gives a value as a record. A value of a different type gives an empty record. */
function fieldsOf(value: unknown): Record<string, unknown> {
  return isRecord(value) ? value : {};
}

/**
 * This function reads the answer of a query of this file, by the key of each item. `read` gives the value of an item that the answer has.
 *
 * - `missing` is the value of an item that GitHub does not find. GraphQL gives null for it, with an error of the type `NOT_FOUND`.
 * - The value is null when GitHub gave no answer for the item: the answer has no data, or an error of another type names the item or
 *   its repository. Such an item can exist, so it is not missing.
 */
function itemsOf<T, M>(answer: unknown, keys: ReadonlyMap<string, string>, missing: M, read: (item: unknown) => T): Map<string, T | M | null> {
  const { data, errors } = fieldsOf(answer);
  const failed = new Set<string>();
  for (const error of Array.isArray(errors) ? errors : []) {
    const { type, path } = fieldsOf(error);
    // path-check: a GraphQL error names the selection r<i>.p<j>, not a procedure path.
    if (type !== "NOT_FOUND" && Array.isArray(path)) failed.add(path.slice(0, 2).join("."));
  }
  const out = new Map<string, T | M | null>();
  for (const [alias, key] of keys) {
    // path-check: the alias is the GraphQL selection r<i>.p<j>, not a procedure path.
    const [repository = "", name = ""] = alias.split(".");
    const item = fieldsOf(fieldsOf(data)[repository])[name];
    if (!isRecord(data)) out.set(key, null);
    else if (item != null) out.set(key, read(item));
    else out.set(key, failed.has(alias) || failed.has(repository) ? null : missing);
  }
  return out;
}

/** This function sends one query for each `STATES_BATCH` items, one after the other, and joins the answers. */
async function readBatches<I, T>(items: readonly I[], send: (query: string) => Promise<unknown>, queryOf: (batch: readonly I[]) => StatesQuery, read: (answer: unknown, keys: ReadonlyMap<string, string>) => Map<string, T>): Promise<Map<string, T>> {
  const out = new Map<string, T>();
  for (const batch of inBatches(items)) {
    const { query, keys } = queryOf(batch);
    for (const [key, value] of read(await send(query), keys)) out.set(key, value);
  }
  return out;
}

/** The states of a pull request, by the name of GitHub. */
const PULL_STATES: ReadonlyMap<unknown, PullState> = new Map([["MERGED", "merged"], ["OPEN", "open"], ["CLOSED", "closed"]]);

/**
 * This function reads the answer of `pullStatesQuery`, by the key of each pull request. GitHub does not find some pull
 * requests or repositories. Each one is missing: GraphQL gives null for it with an error, and the other aliases keep their data.
 * With no data (the call failed), each state is null. A state is null also when GitHub failed for the item, and for a state that this
 * function does not know.
 */
export function pullStatesOf(answer: unknown, keys: ReadonlyMap<string, string>): Map<string, PullState> {
  return itemsOf(answer, keys, "missing" as const, (item) => PULL_STATES.get(fieldsOf(item)["state"]) ?? null);
}

/**
 * This function reads the states of some pull requests. `send` sends the text of one query to `/graphql` and gives the parsed answer.
 * The function sends one query for each `STATES_BATCH` pull requests, one after the other.
 *
 * GitHub answers a query in part when it does not find an item, and `gh` then exits with 1. `send` must give that answer and not
 * throw: `ghGraphqlSend` does this. An error of `send` goes to the caller.
 */
export async function readPullStates(pulls: readonly PullRef[], send: (query: string) => Promise<unknown>): Promise<Map<string, PullState>> {
  return readBatches(pulls, send, pullStatesQuery, pullStatesOf);
}

/** This function reads one node of the commits of a pull request. A node with a missing field gives undefined. */
function pullCommitOf(node: unknown): PullCommit | undefined {
  const commit = fieldsOf(fieldsOf(node)["commit"]);
  const { oid, committedDate, messageHeadline: headline } = commit;
  const parents = fieldsOf(commit["parents"])["totalCount"];
  if (typeof oid !== "string" || typeof parents !== "number" || typeof committedDate !== "string" || Number.isNaN(Date.parse(committedDate))) return undefined;
  const author = fieldsOf(commit["author"]);
  const login = fieldsOf(author["user"])["login"];
  return {
    oid,
    ...(typeof headline === "string" ? { headline } : {}),
    parents,
    committedAt: committedDate,
    author: { name: typeof author["name"] === "string" ? author["name"] : null, login: typeof login === "string" ? login : null },
  };
}

/**
 * This function reads the answer of `pullCommitsQuery`, by the key of each pull request. A pull request or a repository
 * that GitHub does not find is `missing`. With no data, or with a commit that does not have its fields, the value is null:
 * a list with a hole looks like a full list to the caller.
 */
export function pullCommitsOf(answer: unknown, keys: ReadonlyMap<string, string>): Map<string, PullCommits | "missing" | null> {
  return itemsOf(answer, keys, "missing" as const, (pull) => {
    const { totalCount, nodes } = fieldsOf(fieldsOf(pull)["commits"]);
    const commits = Array.isArray(nodes) ? nodes.map(pullCommitOf) : [undefined];
    const whole = commits.every((c) => c !== undefined);
    return whole && typeof totalCount === "number" ? { total: totalCount, commits } : null;
  });
}

/**
 * This function reads the newest commits of some pull requests. `send` sends the text of one query to `/graphql` and gives
 * the parsed answer. The function sends one query for each `STATES_BATCH` pull requests, one after the other.
 */
export async function readPullCommits(
  pulls: readonly PullRef[],
  send: (query: string) => Promise<unknown>,
  last: number = PULL_COMMITS_MAX,
): Promise<Map<string, PullCommits | "missing" | null>> {
  return readBatches(pulls, send, (batch) => pullCommitsQuery(batch, last), pullCommitsOf);
}

/**
 * This function gives the commit with the latest committer time, or undefined for no commit. The last commit of the list
 * can be older, for example after a cherry-pick. With `merges: false`, a merge commit does not count: an update of the
 * branch from its base is not new work of the author.
 */
export function newestCommit(commits: readonly PullCommit[], options: { readonly merges?: boolean } = {}): PullCommit | undefined {
  let newest: PullCommit | undefined;
  for (const commit of commits) {
    if (options.merges === false && commit.parents > 1) continue;
    if (newest === undefined || Date.parse(commit.committedAt) >= Date.parse(newest.committedAt)) newest = commit;
  }
  return newest;
}

/**
 * This function reads the answer of `fileStatesQuery`, by the key of each file. A file or a folder on the default branch is
 * true. A path that the branch does not have is false, and so is a repository that GitHub does not find. With no data, each is null.
 * The value is null also when GitHub failed for the path.
 */
export function fileStatesOf(answer: unknown, keys: ReadonlyMap<string, string>): Map<string, boolean | null> {
  return itemsOf(answer, keys, false, () => true);
}

/** This function reads if some paths are on the default branch of their repository. It sends its queries as `readPullStates` does. */
export async function readFileStates(files: readonly FileRef[], send: (query: string) => Promise<unknown>): Promise<Map<string, boolean | null>> {
  return readBatches(files, send, fileStatesQuery, fileStatesOf);
}

/** This function gives the REST path of the compare of a commit with the default branch: `repos/<repo>/compare/<sha>...HEAD`. */
export function commitComparePath(repo: string, sha: string): string {
  ownerAndName(repo);
  if (!/^[0-9a-f]{4,40}$/i.test(sha)) throw new RangeError(`a commit must be 4 to 40 hex digits, not ${JSON.stringify(sha)}`);
  return `repos/${repo}/compare/${sha}...HEAD`;
}

/**
 * This function gives the place of a commit from the field `status` of the answer of `commitComparePath`. The status
 * `ahead` or `identical` is on the default branch, `behind` or `diverged` is off it. Each other value is null.
 */
export function commitPlaceOf(status: unknown): CommitPlace {
  if (status === "ahead" || status === "identical") return "on-main";
  if (status === "behind" || status === "diverged") return "off-main";
  return null;
}

/** This function gives the place of a commit for a refused compare. The HTTP status 404 or 422 is missing, and each other status is null. */
export function commitPlaceOfRefusal(httpStatus: number): CommitPlace {
  return httpStatus === 404 || httpStatus === 422 ? "missing" : null;
}
