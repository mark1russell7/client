/**
 * The merge hot spots of a repository. A hot spot is a file that many pull requests change in one week, or a file in conflict between
 * an open pull request and its base. This module has pure functions only, and it imports no other module.
 *
 * - The commits come from `git log` (`prCommitsOf`) or from the files of the merged pull requests (the procedure `gh.pr.hot-spots`).
 * - A file of one record is not a hot spot, because each record has its own file. The option `skip` tells which files are records.
 * - A file over the limit that is not in `known` gets a warning. A table file that grows fast then gets a split early.
 */

/** One merged pull request: its number, the time of its merge commit and the files that it changed. */
export interface PrCommit {
  readonly pr: number;
  readonly at: string;
  readonly files: readonly string[];
}

/** The files that `git merge-tree` finds in conflict between one open pull request and its base. */
export interface PrConflict {
  readonly pr: number;
  readonly files: readonly string[];
}

/** One row of the rank. */
export interface HotSpotRow {
  readonly file: string;
  /** The count of the pull requests of the window that changed the file. */
  readonly prs: number;
  /** The count of the open pull requests that have a conflict with their base in the file. */
  readonly conflicts: number;
  /** The open pull requests with a conflict in the file, the lowest number first. */
  readonly conflictPrs: readonly number[];
  /** True when `prs` is more than the limit. */
  readonly over: boolean;
  /** The reason of a known hot spot, from the option `known`. */
  readonly known?: string;
}

/** The count of pull requests in one week above which a file is a hot spot. */
export const HOT_SPOT_LIMIT = 15;

/** The days of the window of the rank. */
export const HOT_SPOT_DAYS = 7;

/** The commit separator and the field separator of the format of `git log` that `prCommitsOf` reads. */
export const PR_LOG_FORMAT = "%x1e%cI%x1f%s";

const PR_SUBJECT = /\(#(\d+)\)\s*$/;

/**
 * This function reads the output of `git log --format=<PR_LOG_FORMAT> --name-only`. It gives one entry for each commit whose subject
 * ends with `(#<number>)`, the form of a squash merge, with its files. A commit with no number is not a pull request.
 */
export function prCommitsOf(log: string, skip: (file: string) => boolean = () => false): PrCommit[] {
  const out: PrCommit[] = [];
  for (const block of log.split("\x1e")) {
    const [head = "", ...rest] = block.split("\n");
    const [at = "", subject = ""] = head.split("\x1f");
    const match = PR_SUBJECT.exec(subject);
    if (match === null) continue;
    const files = [...new Set(rest.map((line) => line.trim()).filter((line) => line !== "" && !skip(line)))].sort();
    out.push({ pr: Number(match[1]), at, files });
  }
  return out;
}

/**
 * This function reads the output of `git merge-tree --write-tree --name-only --no-messages <main> <head>`. The first line is the
 * tree. Each next line up to an empty line is a file in conflict. A clean merge gives no file.
 */
export function conflictFilesOf(output: string): string[] {
  const lines = output.split("\n");
  const files: string[] = [];
  for (const line of lines.slice(1)) {
    if (line.trim() === "") break;
    files.push(line.trim());
  }
  return [...new Set(files)].sort();
}

/** The options of the rank. */
export interface RankOptions {
  /** The most rows. The default is all rows. */
  readonly top?: number | undefined;
  /** The count above which a file is a hot spot. The default is `HOT_SPOT_LIMIT`. */
  readonly limit?: number | undefined;
  /** The hot spots that the caller knows: the reason of each file. */
  readonly known?: Readonly<Record<string, string>> | undefined;
  /** This function tells if a file is no hot spot, for example a file of one record. */
  readonly skip?: ((file: string) => boolean) | undefined;
}

/**
 * This function ranks the files: the most pull requests of the window first, then the most conflicts, then the path. A pull request
 * counts once for each file, also when a log has its commit two times. A file in conflict with no pull request of the window has a row too.
 */
export function rankHotSpots(commits: readonly PrCommit[], conflicts: readonly PrConflict[], options: RankOptions = {}): HotSpotRow[] {
  const limit = options.limit ?? HOT_SPOT_LIMIT;
  const known = new Map(Object.entries(options.known ?? {}));
  const skip = options.skip ?? (() => false);
  const prs = new Map<string, Set<number>>();
  const add = (map: Map<string, Set<number>>, file: string, pr: number) => {
    const set = map.get(file) ?? new Set<number>();
    set.add(pr);
    map.set(file, set);
  };
  for (const commit of commits) for (const file of commit.files) if (!skip(file)) add(prs, file, commit.pr);
  const conflicted = new Map<string, Set<number>>();
  for (const conflict of conflicts) for (const file of conflict.files) if (!skip(file)) add(conflicted, file, conflict.pr);
  const files = [...new Set([...prs.keys(), ...conflicted.keys()])];
  const rows = files.map((file): HotSpotRow => {
    const count = prs.get(file)?.size ?? 0;
    const conflictPrs = [...(conflicted.get(file) ?? [])].sort((a, b) => a - b);
    const reason = known.get(file);
    return { file, prs: count, conflicts: conflictPrs.length, conflictPrs, over: count > limit, ...(reason === undefined ? {} : { known: reason }) };
  });
  rows.sort((a, b) => b.prs - a.prs || b.conflicts - a.conflicts || (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return options.top === undefined ? rows : rows.slice(0, options.top);
}

/** This function gives the warning of each file over the limit that is not a known hot spot: a new table file that grows fast. */
export function hotSpotWarnings(rows: readonly HotSpotRow[], limit: number = HOT_SPOT_LIMIT): string[] {
  return rows
    .filter((row) => row.over && row.known === undefined)
    .map((row) => `${row.file}: ${row.prs} pull requests in one week, more than ${limit}. Split it so that each entry has its own place, or add it to the known hot spots with its reason.`);
}
