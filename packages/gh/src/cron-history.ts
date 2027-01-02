/**
 * `@procedures/gh/cron-history`: the cron lines of a workflow file in force at each time of the past.
 *
 * A probe that reads past dates with the cron line of today counts wrong. It counts each slot from before the file, or from
 * before its cron line, as a dropped run. This module takes the commits of the default branch that touched the file, each with
 * the file at that commit. It gives the slots of each version only from the time of its commit to the time of the next version.
 *
 * `versionsQuery` and `versionsFromAnswer` read many files with one GraphQL query. The caller gives the fetch and owns the token.
 *
 * Limits:
 *
 * - The time of a version is its committer date. For a merge commit of a branch, that date can come before the merge.
 * - GitHub can take time to take a new schedule. A slot in the first `CRON_SETTLE_MS` after a change is marked `settle`.
 * - The history of a path does not follow a rename. The slots of a renamed file start at the rename.
 */

import { cronLines, cronTimes, type WorkflowTextOptions } from "./scheduled-runs.js";

/** A slot in this time after a change of the cron lines is marked `settle`. */
export const CRON_SETTLE_MS: number = 60 * 60_000;

/** The commits before the window that a query reads. The first one with the cron lines in force tells how old they are. */
const COMMITS_BEFORE = 20;

/** One commit of a workflow file: its sha, its committer time in ms, and the file at that commit (null when it is not there). */
export interface FileCommit {
  readonly sha: string;
  readonly at: number;
  readonly text: string | null;
}

/** One version of the cron lines of a file: the first commit of a run of equal lines (7 characters), its time and its lines. */
export interface CronVersion {
  readonly sha: string;
  readonly at: string;
  readonly lines: readonly string[];
}

/** One slot of a cron: its time in ms, and settle when it comes in the first CRON_SETTLE_MS after a change. */
export interface CronSlot {
  readonly at: number;
  readonly settle: boolean;
}

/**
 * This function gives the versions of a file from its commits. It takes the commits in time order, and each sha once. Two commits can
 * have the time of one second, and they then stay in the order of `commits`. Thus give the oldest commit first. The function
 * merges each run of equal cron lines into its first commit. A commit where the file is not there gives a version with no lines.
 * With `options.parse`, it reads each file as a YAML document.
 */
export function versionsOf(commits: readonly FileCommit[], options: WorkflowTextOptions = {}): CronVersion[] {
  const seen = new Set<string>();
  const versions: CronVersion[] = [];
  for (const c of [...commits].sort((a, b) => a.at - b.at)) {
    if (seen.has(c.sha)) continue;
    seen.add(c.sha);
    const lines = c.text == null ? [] : cronLines(c.text, options);
    const prev = versions.at(-1);
    if (prev && prev.lines.join("\n") === lines.join("\n")) continue;
    versions.push({ sha: c.sha.slice(0, 7), at: new Date(c.at).toISOString(), lines });
  }
  return versions;
}

/**
 * This function gives the slots of the versions from `t0` (included) to `t1` (not included). Each version gives slots from its
 * commit, or from `t0`, to the next version. A slot in the first `settleMs` after a change inside the window is marked settle. The version
 * in force before `t0` does not settle.
 */
export function cronSlots(versions: readonly CronVersion[], t0: number, t1: number, opts: { readonly settleMs?: number } = {}): CronSlot[] {
  const settleMs = opts.settleMs ?? CRON_SETTLE_MS;
  const slots: CronSlot[] = [];
  versions.forEach((v, i) => {
    const at = Date.parse(v.at);
    const after = versions[i + 1];
    const next = after ? Date.parse(after.at) : t1;
    const settleTo = at > t0 ? at + settleMs : -Infinity;
    for (const s of cronTimes(v.lines, Math.max(t0, at), Math.min(next, t1))) slots.push({ at: s, settle: s < settleTo });
  });
  return slots;
}

const quoted = (s: string): string => JSON.stringify(s);
const commitFields = (path: string): string =>
  `nodes { oid committedDate file(path: ${quoted(path)}) { object { ... on Blob { text } } } } pageInfo { hasNextPage }`;

/**
 * This function gives the GraphQL query of one batch of keys ("<owner>/<repo> <file>"). The first space ends the repository, so the name
 * of a file can have a space. The alias k<j> is the repository of
 * key j. For each file, the query reads its commits in the window (at most 100) and the last 20 commits before the window. It
 * reads the text of the file at each commit, and rateLimit too. Each name and path is a JSON string, so a name cannot break out of its string.
 */
export function versionsQuery(keys: readonly string[], t0: number, t1: number): string {
  const from = new Date(t0).toISOString();
  const to = new Date(t1).toISOString();
  const parts = keys.map((key, j) => {
    const space = key.indexOf(" ");
    const [full, file] = space < 0 ? [key, ""] : [key.slice(0, space), key.slice(space + 1)];
    const [owner = "", name = ""] = full.split("/");
    const path = `.github/workflows/${file}`;
    // capped-read: a window with more than 100 commits of the file gives an error (pageInfo.hasNextPage below), not a cut list.
    return `k${j}: repository(owner: ${quoted(owner)}, name: ${quoted(name)}) { defaultBranchRef { name target { ... on Commit {`
      + ` within: history(path: ${quoted(path)}, since: ${quoted(from)}, until: ${quoted(to)}, first: 100) { ${commitFields(path)} }`
      + ` before: history(path: ${quoted(path)}, until: ${quoted(from)}, first: ${String(COMMITS_BEFORE)}) { ${commitFields(path)} } } } } }`;
  });
  return `query { rateLimit { cost remaining resetAt } ${parts.join(" ")} }`;
}

interface HistoryNode {
  readonly oid: string;
  readonly committedDate: string;
  readonly file?: { readonly object?: { readonly text?: string | null } | null } | null;
}
interface History {
  readonly nodes: readonly HistoryNode[];
  readonly pageInfo?: { readonly hasNextPage?: boolean } | null;
}
interface RepoVersions {
  readonly defaultBranchRef?: { readonly name: string; readonly target?: { readonly within?: History; readonly before?: History } | null } | null;
}

/** The parsed body of a GraphQL answer to versionsQuery. */
export interface VersionsAnswer {
  readonly data?: { readonly rateLimit?: { readonly cost?: number; readonly remaining?: number } | null; readonly [alias: string]: unknown } | null;
  readonly errors?: readonly { readonly path?: readonly (string | number)[]; readonly type?: string; readonly message?: string }[] | null;
}

/** The cron versions of one file, or the reason that the answer does not give them. */
export type FileVersions = { readonly branch: string; readonly versions: CronVersion[] } | { readonly error: string };

/** This function gives the cause of an error of GraphQL: its type, or the start of its message on one line. */
function causeOf(error: NonNullable<VersionsAnswer["errors"]>[number] | undefined): string | undefined {
  return error?.type ?? (error?.message?.replace(/\s+/g, " ").trim().slice(0, 200) || undefined);
}

/**
 * This function reads one answer to versionsQuery(keys, ...): the versions of each key, or an error for each key it cannot read.
 * An error with a path below a key makes its history a part only, so the key gets the error. An error with no path is the cause of
 * each key with no data. With `options.parse`, it reads each file as a YAML document.
 */
export function versionsFromAnswer(keys: readonly string[], answer: VersionsAnswer | null | undefined, options: WorkflowTextOptions = {}): Record<string, FileVersions> {
  const out: Record<string, FileVersions> = {};
  keys.forEach((key, j) => {
    const repo = answer?.data?.[`k${j}`] as RepoVersions | null | undefined;
    const errors = answer?.errors ?? [];
    const own = errors.find((e) => e.path?.[0] === `k${j}`);
    if (!repo) {
      out[key] = { error: `graphql ${causeOf(own ?? errors.find((e) => e.path === undefined)) ?? (answer?.data ? "no repository" : "no answer")}` };
      return;
    }
    if (own !== undefined) {
      out[key] = { error: `graphql ${causeOf(own) ?? "a part of the answer is missing"}` };
      return;
    }
    const ref = repo.defaultBranchRef;
    const within = ref?.target?.within;
    const before = ref?.target?.before;
    if (!ref || !within || !before) {
      out[key] = { error: "no default branch" };
      return;
    }
    if (within.pageInfo?.hasNextPage) {
      out[key] = { error: "more than 100 commits of the file in the window" };
      return;
    }
    // GitHub gives the newest commit first, and `versionsOf` takes the oldest first.
    const commits = [...within.nodes, ...before.nodes].reverse().map((c) => ({ sha: c.oid, at: Date.parse(c.committedDate), text: c.file?.object?.text ?? null }));
    out[key] = { branch: ref.name, versions: versionsOf(commits, options) };
  });
  return out;
}

/** The cost of a read of cron versions: the queries, the sum of their GraphQL cost, and the last remaining count. */
export interface VersionsMeter {
  queries: number;
  cost: number;
  remaining: number | null;
}

/**
 * This function reads the cron versions of many workflow files, `batch` files a query. `gql(query)` gives the parsed GraphQL
 * body. The caller owns the token and the fetch, so this module does no I/O of its own.
 *
 * @throws RangeError when `batch` is not a whole number of 1 or more
 */
export async function cronVersions(
  gql: (query: string) => Promise<VersionsAnswer | null | undefined>,
  keys: readonly string[],
  t0: number,
  t1: number,
  opts: { readonly batch?: number } = {},
): Promise<{ versions: Record<string, FileVersions>; meter: VersionsMeter }> {
  const batch = opts.batch ?? 10;
  if (!Number.isSafeInteger(batch) || batch < 1) throw new RangeError("The files of one query are not a whole number of 1 or more.");
  const versions: Record<string, FileVersions> = {};
  const meter: VersionsMeter = { queries: 0, cost: 0, remaining: null };
  for (let i = 0; i < keys.length; i += batch) {
    const part = keys.slice(i, i + batch);
    const answer = await gql(versionsQuery(part, t0, t1));
    meter.queries++;
    meter.cost += answer?.data?.rateLimit?.cost ?? 0;
    meter.remaining = answer?.data?.rateLimit?.remaining ?? meter.remaining;
    Object.assign(versions, versionsFromAnswer(part, answer));
  }
  return { versions, meter };
}
