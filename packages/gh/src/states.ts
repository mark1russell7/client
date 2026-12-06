/**
 * The states of many pull requests, files and commits, read in few calls.
 *
 * Each function is pure: a builder gives the text of a GraphQL query, and a reader gives the states from the answer. The
 * caller sends the query with any transport, for example `gh api graphql -f query=<query>` or a POST to `/graphql`.
 * One query reads many pull requests or files of many repositories: one alias for each repository and each item.
 */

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

/** This function splits `owner/name`. A text with no owner or no name is refused, because GitHub reads another repository then. */
function ownerAndName(repo: string): [string, string] {
  const parts = repo.split("/");
  if (parts.length !== 2 || !parts[0] || !parts[1]) throw new RangeError(`a repository must be owner/name, not ${JSON.stringify(repo)}`);
  return [parts[0], parts[1]];
}

/** This function gives one query with one alias for each repository (`r<i>`) and each item (`<letter><j>`). */
function aliasQuery<T extends { readonly repo: string }>(items: readonly T[], letter: string, field: (item: T) => string, key: (item: T) => string): StatesQuery {
  const byRepo = new Map<string, T[]>();
  for (const item of items) byRepo.set(item.repo, [...(byRepo.get(item.repo) ?? []), item]);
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

/** This function gives the query of the states of some pull requests. A number that is not a whole number of 1 or more is refused. */
export function pullStatesQuery(pulls: readonly PullRef[]): StatesQuery {
  for (const p of pulls) {
    if (!Number.isSafeInteger(p.number) || p.number < 1) throw new RangeError(`a pull request number must be a whole number of 1 or more, not ${p.number}`);
  }
  return aliasQuery(pulls, "p", (p) => `pullRequest(number: ${p.number}) { state }`, pullKey);
}

/** This function gives the query of some paths on the default branch (`HEAD:<path>`). */
export function fileStatesQuery(files: readonly FileRef[]): StatesQuery {
  return aliasQuery(files, "f", (f) => `object(expression: ${JSON.stringify(`HEAD:${f.path}`)}) { __typename }`, fileKey);
}

/** This function gives the `data` of an answer, or undefined when the answer has none (the call failed). */
function dataOf(answer: unknown): Record<string, Record<string, unknown> | null> | undefined {
  if (!answer || typeof answer !== "object") return undefined;
  const data = (answer as { data?: unknown }).data;
  return data && typeof data === "object" ? (data as Record<string, Record<string, unknown> | null>) : undefined;
}

/**
 * This function reads the answer of `pullStatesQuery`, by the key of each pull request. GitHub does not find some pull
 * requests or repositories. Each one is missing: GraphQL gives null for it with an error, and the other aliases keep their data.
 * With no data (the call failed), each state is null.
 */
export function pullStatesOf(answer: unknown, keys: ReadonlyMap<string, string>): Map<string, PullState> {
  const data = dataOf(answer);
  const out = new Map<string, PullState>();
  for (const [alias, key] of keys) {
    if (!data) {
      out.set(key, null);
      continue;
    }
    // path-check: the alias is the GraphQL selection r<i>.p<j>, not a procedure path.
    const [r, p] = alias.split(".") as [string, string];
    const item = data[r]?.[p];
    const state = item && typeof item === "object" ? (item as { state?: unknown }).state : undefined;
    out.set(key, state === "MERGED" ? "merged" : state === "OPEN" ? "open" : state === "CLOSED" ? "closed" : "missing");
  }
  return out;
}

/**
 * This function reads the answer of `fileStatesQuery`, by the key of each file. A file or a folder on the default branch is
 * true. A path that the branch does not have is false, and so is a repository that GitHub does not find. With no data, each is null.
 */
export function fileStatesOf(answer: unknown, keys: ReadonlyMap<string, string>): Map<string, boolean | null> {
  const data = dataOf(answer);
  const out = new Map<string, boolean | null>();
  for (const [alias, key] of keys) {
    if (!data) {
      out.set(key, null);
      continue;
    }
    // path-check: the alias is the GraphQL selection r<i>.f<j>, not a procedure path.
    const [r, f] = alias.split(".") as [string, string];
    out.set(key, data[r]?.[f] != null);
  }
  return out;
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
