/**
 * The merge rule of a pull request that is behind its base branch, and the action after such a merge.
 *
 * A green pull request that is behind its base branch has CI on an old base. In a busy repository, a new build of each
 * such branch can take days. This rule merges the branch with no new build, but only when each of these facts holds:
 * - The commit of the merge base is `maxBaseAgeHours` hours old or newer. The count of the commits behind is no limit.
 * - The commits behind change no blocked file: a name of `blockedNames` in any folder, or a file in `blockedFolders`.
 *   GitHub can cut a list of files short, and a cut list counts as a change.
 * - GitHub can merge the branch (`mergeable` is true).
 * - The first parent of the test merge commit of GitHub is the current head of the base branch.
 *
 * The caller reads the checks of the head before the rule. GitHub computes `mergeable` in the background, so a null is
 * no answer. `readMergeable` reads it again, `mergeableReads` times, with the waits of `mergeableBackoff` on a clock.
 * After a merge, `backstopAction` gives the action from the CI of the merge commit and of its first parent.
 */

import type { Backoff } from "@mark1russell7/service/backoff";
import type { Clock } from "@mark1russell7/service/clock";
import { fieldOf, numberOf, recordOf, textOf } from "@mark1russell7/optional/read";
import { readMergeable } from "./late-reads.js";
import type { RestClient } from "./rest.js";

/** The policy of the merge of a pull request that is behind its base branch. */
export interface BehindMergePolicy {
  /** This number is the most hours from the commit of the merge base to the read. */
  readonly maxBaseAgeHours: number;
  /** These names stop the merge when a commit behind changes a file with one of them, in any folder. */
  readonly blockedNames: readonly string[];
  /** These folders stop the merge when a commit behind changes a file in one of them. Each ends with `/`. */
  readonly blockedFolders: readonly string[];
  /** This count is the most reads of the mergeable state of GitHub. */
  readonly mergeableReads: number;
  /** This backoff gives the wait before each read of the mergeable state after the first, in milliseconds. */
  readonly mergeableBackoff: Backoff;
  /** This count is the days after a merge in which the backstop reads the CI of its merge commit. */
  readonly backstopDays: number;
}

/**
 * The default policy. The blocked files are the files that change an install of npm or pnpm, and the workflow files.
 * Each wait between two reads of the mergeable state is 10 seconds.
 */
export const BEHIND_MERGE_DEFAULTS: BehindMergePolicy = {
  maxBaseAgeHours: 24,
  blockedNames: ["package.json", "pnpm-lock.yaml", "package-lock.json", "npm-shrinkwrap.json", "yarn.lock", ".npmrc", "pnpm-workspace.yaml"],
  blockedFolders: [".github/workflows/"],
  mergeableReads: 5,
  mergeableBackoff: { base: 10_000, factor: 1 },
  backstopDays: 7,
};

/** The facts of the rule. The reader gives them in this order, and it stops at the first fact that stops the merge. */
export interface BehindMergeFacts {
  /** This count is the commits of the base branch that are not in the branch. The reason tells it, but it is no limit. */
  readonly behind: number;
  /** This number is the hours from the commit of the merge base to the read. Null: GitHub gave no time. */
  readonly baseAgeHours: number | null;
  /** These files are the changes of the base branch since the merge base. Null: the read failed. Undefined: not read. */
  readonly mainFiles?: readonly string[] | null | undefined;
  /** This value is true when GitHub cut the list of files short. */
  readonly mainFilesCut?: boolean | undefined;
  /** This value is the mergeable state after the reads. Null: GitHub gave no answer. Undefined: not read. */
  readonly mergeable?: boolean | null | undefined;
  /** This value is true when the test merge is on the current head of the base branch. Null: no read. Undefined: not read. */
  readonly testMergeCurrent?: boolean | null | undefined;
}

/** The code of a decision of the rule. Only `behind-merge` merges. */
export type BehindMergeCode =
  | "behind-merge"
  | "base-age-no-read"
  | "too-old"
  | "main-files-no-read"
  | "main-files-cut"
  | "blocked-file"
  | "mergeable-unknown"
  | "not-mergeable"
  | "test-merge-no-read"
  | "test-merge-stale";

/** A decision of the rule. `files` names at most 5 blocked files of the commits behind. */
export interface BehindMergeVerdict {
  readonly merge: boolean;
  readonly code: BehindMergeCode;
  readonly reason: string;
  readonly files?: readonly string[];
}

/** This function gives the files of a list that stop the merge: a blocked name in any folder, or a file in a blocked folder. */
export function blockedFiles(policy: BehindMergePolicy, files: readonly string[]): string[] {
  const names = new Set(policy.blockedNames);
  return files.filter((f) => names.has(f.slice(f.lastIndexOf("/") + 1)) || policy.blockedFolders.some((d) => f.startsWith(d)));
}

/**
 * This function gives the hours from the commit time of a merge base to `nowMs`. It gives null for no time or a time
 * that does not parse. A time after `nowMs` gives 0: a clock skew of GitHub does not make a base newer than the read.
 */
export function baseAgeHours(mergeBaseAt: string | null | undefined, nowMs: number): number | null {
  if (mergeBaseAt === null || mergeBaseAt === undefined) return null;
  const t = Date.parse(mergeBaseAt);
  return Number.isFinite(t) ? Math.max(0, (nowMs - t) / 3_600_000) : null;
}

function refused(code: BehindMergeCode, reason: string, files?: readonly string[]): BehindMergeVerdict {
  return files === undefined ? { merge: false, code, reason } : { merge: false, code, reason, files };
}

/**
 * This function gives the decision of the rule. A fact that is not read yet gives no decision (null), so the reader
 * reads the next fact. The order of the facts: the age of the merge base, the files, the mergeable state, the test merge.
 */
export function behindMerge(policy: BehindMergePolicy, f: BehindMergeFacts): BehindMergeVerdict | null {
  if (f.baseAgeHours === null) return refused("base-age-no-read", "GitHub gave no commit time of the merge base");
  if (f.baseAgeHours > policy.maxBaseAgeHours) {
    return refused("too-old", `its merge base is ${f.baseAgeHours.toFixed(1)} hours old, more than ${policy.maxBaseAgeHours}`);
  }
  if (f.mainFiles === undefined) return null;
  if (f.mainFiles === null) return refused("main-files-no-read", "GitHub did not list the files of the commits behind");
  if (f.mainFilesCut === true) return refused("main-files-cut", "GitHub cut the list of the files of the commits behind short, so it can hide a blocked file");
  const blocked = blockedFiles(policy, f.mainFiles);
  if (blocked.length > 0) {
    const more = blocked.length > 5 ? ` and ${blocked.length - 5} more` : "";
    return refused("blocked-file", `the commits behind change ${blocked.slice(0, 5).join(", ")}${more}`, blocked.slice(0, 5));
  }
  if (f.mergeable === undefined) return null;
  if (f.mergeable === null) return refused("mergeable-unknown", `GitHub did not give the mergeable state in at most ${policy.mergeableReads} reads (mergeable unknown)`);
  if (!f.mergeable) return refused("not-mergeable", "GitHub cannot merge the branch");
  if (f.testMergeCurrent === undefined) return null;
  if (f.testMergeCurrent === null) return refused("test-merge-no-read", "GitHub gave no test merge commit to read");
  if (!f.testMergeCurrent) return refused("test-merge-stale", "the test merge of GitHub is of an old head of the base branch");
  return {
    merge: true,
    code: "behind-merge",
    reason: `it is ${f.behind} commit(s) behind on a merge base ${f.baseAgeHours.toFixed(1)} hours old, the commits behind change no blocked file, and the merge read of GitHub is clean on the current head`,
  };
}

/** The facts of a pull request from the compare of its base branch with its head. */
export interface BehindMergeTarget {
  /** This path is the repository in the API, for example `/repos/owner/name`. */
  readonly repoPath: string;
  /** This number is the number of the pull request. */
  readonly number: number;
  /** This count is the commits of the base branch that are not in the head. */
  readonly behind: number;
  /** This number is the hours from the commit of the merge base to the read. Null: the compare gave no time. */
  readonly baseAgeHours: number | null;
  /** This value is the merge base of the head and the base branch. Null: the compare gave none. */
  readonly mergeBase: string | null;
  /** This value is the head of the base branch at the compare. Null: the compare gave none. */
  readonly mainHead: string | null;
  /** This count is the most files of one compare. A list of this length can leave out files. */
  readonly filesMax: number;
}

/** The most files that GitHub lists in one compare. */
export const COMPARE_FILES_MAX = 300;

/** This function gives the path of the compare of the base branch `base` with the commit `head`. */
export function comparePath(repoPath: string, base: string, head: string): string {
  return `${repoPath}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`;
}

/**
 * This function gives the target facts from the body of a compare of `comparePath`. It gives `undefined` for a body with
 * no count of the commits behind.
 */
export function behindMergeTargetOf(repoPath: string, number: number, body: unknown, nowMs: number, filesMax: number = COMPARE_FILES_MAX): BehindMergeTarget | undefined {
  const behind = numberOf(body, "behind_by");
  if (behind === undefined) return undefined;
  const base = recordOf(body, "merge_base_commit");
  return {
    repoPath,
    number,
    behind,
    baseAgeHours: baseAgeHours(textOf(recordOf(recordOf(base, "commit"), "committer"), "date"), nowMs),
    mergeBase: textOf(base, "sha") ?? null,
    mainHead: textOf(recordOf(body, "base_commit"), "sha") ?? null,
    filesMax,
  };
}

/**
 * This function gives the decision that needs no read of GitHub, or null when the rule must read. A merge base that is
 * too old or has no time stops the merge. A compare with no merge base or no head of the base branch gives no list of
 * files, so it also stops the merge. The caller then skips its other reads.
 */
export function behindMergeNoRead(policy: BehindMergePolicy, t: Pick<BehindMergeTarget, "behind" | "baseAgeHours" | "mergeBase" | "mainHead">): BehindMergeVerdict | null {
  const v = behindMerge(policy, { behind: t.behind, baseAgeHours: t.baseAgeHours });
  if (v) return v;
  return t.mergeBase === null || t.mainHead === null ? behindMerge(policy, { behind: t.behind, baseAgeHours: t.baseAgeHours, mainFiles: null }) : null;
}

/** One GET of the REST API. `ok` is true for an answer 2xx, and `data` is its JSON body. */
export type BehindMergeGet = (path: string) => Promise<{ readonly ok: boolean; readonly data: unknown }>;

/** The reads of the reader, and the clock of its waits. */
export interface BehindMergeIo {
  readonly get: BehindMergeGet;
  /** This clock gives the waits between the reads of the mergeable state. A test gives a fake clock. */
  readonly clock: Clock;
}

/** This function gives a GET of a REST client. An error of a request is a failed read, but the signal still stops it. */
export function restBehindMergeGet(client: RestClient, signal: AbortSignal): BehindMergeGet {
  return async (path) => {
    try {
      const answer = await client.request({ method: "GET", path }, signal);
      return { ok: answer.status >= 200 && answer.status < 300, data: answer.body };
    } catch (error) {
      if (signal.aborted) throw error;
      return { ok: false, data: null };
    }
  };
}

/**
 * This function gives the paths of the files of a compare and the count of its entries, or null when one entry has no name: a gap can
 * hide a blocked file. A renamed file gives its new path and its old path, because a move out of a blocked folder is a change of it.
 */
function filesOf(body: unknown): { readonly paths: readonly string[]; readonly entries: number } | null {
  const list = fieldOf(body, "files");
  if (!Array.isArray(list)) return null;
  const paths = new Set<string>();
  for (const entry of list) {
    const name = textOf(entry, "filename");
    if (name === undefined) return null;
    paths.add(name);
    const old = textOf(entry, "previous_filename");
    if (old !== undefined) paths.add(old);
  }
  return { paths: [...paths], entries: list.length };
}

/** This function reads the facts of the rule in order, and it gives the decision. It stops at the first fact that stops the merge. */
export async function readBehindMerge(policy: BehindMergePolicy, io: BehindMergeIo, t: BehindMergeTarget): Promise<BehindMergeVerdict> {
  const early = behindMergeNoRead(policy, t);
  if (early) return early;
  const compare = await io.get(`${t.repoPath}/compare/${t.mergeBase ?? ""}...${t.mainHead ?? ""}`);
  const files = compare.ok ? filesOf(compare.data) : null;
  const read: { -readonly [K in keyof BehindMergeFacts]: BehindMergeFacts[K] } = {
    behind: t.behind,
    baseAgeHours: t.baseAgeHours,
    mainFiles: files === null ? null : files.paths,
    mainFilesCut: files !== null && files.entries >= t.filesMax,
  };
  let v = behindMerge(policy, read);
  if (v) return v;
  const { state, testMerge } = await readMergeable({ reads: policy.mergeableReads, backoff: policy.mergeableBackoff }, io, t);
  read.mergeable = state === "mergeable" ? true : state === "conflict" ? false : null;
  v = behindMerge(policy, read);
  if (v) return v;
  if (testMerge === null || t.mainHead === null) {
    read.testMergeCurrent = null;
  } else {
    const commit = await io.get(`${t.repoPath}/commits/${testMerge}`);
    const parents = commit.ok ? fieldOf(commit.data, "parents") : undefined;
    const first = Array.isArray(parents) ? textOf(parents[0], "sha") : undefined;
    read.testMergeCurrent = first === undefined ? null : first === t.mainHead;
  }
  return behindMerge(policy, read) ?? refused("test-merge-no-read", "the rule gave no decision");
}

/** The CI state of a commit, as a caller reads it. */
export type CommitCi = "none" | "running" | "failed" | "green" | "unread";

/** The action of the backstop for one merge of a branch that was behind. */
export type BackstopAction = "revert" | "clear-green" | "clear-main-red" | "clear-window" | "wait";

/**
 * This function gives the action of the backstop for one merge commit. A red merge commit on a green first parent gets
 * a revert. A red merge commit on a red parent did not make the red, so the caller clears its mark. A green merge commit
 * also loses its mark. CI that runs, or with no read, waits, but only for `backstopDays` after the merge.
 */
export function backstopAction(policy: BehindMergePolicy, merge: CommitCi, parent: CommitCi, ageDays: number): BackstopAction {
  if (merge === "green") return "clear-green";
  if (merge === "failed") {
    if (parent === "green") return "revert";
    if (parent === "failed") return "clear-main-red";
  }
  return ageDays > policy.backstopDays ? "clear-window" : "wait";
}
