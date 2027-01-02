/**
 * `@procedures/git/join-check`: the proof that no line is lost after a join. A join puts the commits of many branches on one
 * branch, and only the join goes through the checks. After its merge, the branches of the members close.
 *
 * Reason: the ancestry of the commits is no proof of the content. A later revert keeps the commits of a member in the history,
 * and a merge that keeps the other side does too. Thus the check compares the lines.
 *
 * - The added lines of a member are the lines with `+` in the diff from its merge base to its head.
 * - A line is there when the target has the same text in the same file, or in another file (a move). The count and the place of
 *   the spaces do not count. A line with fewer than `LINE_CHARS` letters and digits does not count, because each file has such lines.
 * - The check also compares the state of each path. A binary file, a small file, a file with short lines, a mode or a deletion
 *   that a merge dropped is lost. A commit after the head of the member that changed the path is a later change, and no loss.
 * - The check sees text, not behavior. A line that a later change wrote in other words counts as missing. Thus a hold is a
 *   question for a reader, and not a proof of a loss. The check does not compare the lines that the member removed from a file
 *   in which it also added lines.
 *
 * `checkJoin` starts git, reads only the repository and changes nothing. The other functions have no I/O. This entry point
 * registers no procedures. The procedure of the check is `git.join.check`.
 */

import { devNull } from "node:os";
import { metrics } from "@opentelemetry/api";
import { isLost, keptWithNewName, mergedIds, missingParts, modeIsLost, movePaths, movesByMerge, pathHolds, pathsAfter, rawChanges, rawHistory, RAW_LOG_FORMAT, treeStates, type JoinLostPath, type JoinPaths, type LostPart, type PathChange, type PathFacts, type PathHistory, type PathState } from "./join-paths.js";
import { objectNames, parseObjects } from "./objects.js";
import { EACH_PARENT, FIND_RENAMES, STABLE_CONFIG, STABLE_DIFF, STABLE_ENV, STABLE_GREP, STABLE_LOG } from "./stable-options.js";
import { tracedStep } from "./traced-step.js";
import { isConflict, tryMergeFile } from "./procedures/git/mergeFile.js";
import { parseNameStatus } from "./procedures/git/nameStatus.js";
import { commitOf } from "./procedures/git/refs.js";
import { git, gitAnswerCode, GitError, gitFailure, gitTry, type GitRunOptions } from "./procedures/git/run.js";

export type { JoinLostPath, JoinPaths, LostPart } from "./join-paths.js";

/** The name of the tracer and of the meter of the check */
export const JOIN_CHECK_SCOPE = "@procedures/git/join-check";

/** The names of the attributes of the spans and of the metric. None of them has a name of a branch, a commit or a path. */
export const JOIN_CHECK_ATTRIBUTES = {
  /** The end of the check, or of one member: `passed`, `held` or `failed` */
  outcome: "procedure.git.join_check.outcome",
  /** The count of the members of the check */
  members: "procedure.git.join_check.members",
  /** The count of the members with a hold */
  held: "procedure.git.join_check.held",
  /** The count of the added lines of a member that the check compares */
  added: "procedure.git.join_check.added",
  /** The count of the added lines that the target does not have */
  missing: "procedure.git.join_check.missing",
  /** The count of the paths of a member whose change is lost */
  lost: "procedure.git.join_check.lost",
  /** The class of the failure */
  errorType: "error.type",
} as const;

/** The name of the counter of the examined members, by outcome */
export const JOIN_CHECK_COUNTER = "procedure.git.join_check.examined";

/** The fewest letters and digits of a line that counts. */
export const LINE_CHARS = 6;

/** The limits of the check. */
export interface JoinCheckLimits {
  /** The share of the added lines that can be missing. At this share or more, the member has a hold. */
  readonly share: number;
  /** The fewest added lines of a file that the check of one file reads. A large member can lose one file of 100 and stay below `share`. */
  readonly fileLines: number;
  /** The share of the added lines of one file that can be missing. At this share or more, the member has a hold. */
  readonly fileShare: number;
  /** The files with the most missing lines whose history the check reads. */
  readonly historyFiles: number;
  /** The most commits that the answer names. */
  readonly removals: number;
}

/** The default limits of the check. */
export const JOIN_CHECK_LIMITS: JoinCheckLimits = Object.freeze({ share: 0.1, fileLines: 20, fileShare: 0.5, historyFiles: 8, removals: 3 });

/** One file of a member with missing lines. */
export interface JoinFile {
  path: string;
  /** The added lines of the member that count. */
  added: number;
  /** The added lines that the target does not have. */
  missing: number;
  /** True when the target has a file at this path. */
  onTarget: boolean;
}

/** A commit after the head of the member that took lines of the member out. */
export interface JoinRemoval {
  commit: string;
  subject: string;
  /** The missing lines that this commit took out. */
  lines: number;
}

/** The comparison of the added lines of a member with the target. */
export interface JoinContent {
  added: number;
  missing: number;
  /** The missing part of the added lines, from 0 to 1. */
  share: number;
  /** The files with a missing line, the most missing lines first. */
  files: JoinFile[];
}

/** One member of a join. */
export interface JoinMember {
  /** The commit or the ref of the head of the member. */
  readonly head: string;
  /** The branch that the member started from. The default is the target. After a merge with a merge commit, give the base from before it. */
  readonly base?: string | undefined;
  /** The name of the member in the answer, for example the number of its pull request. The default is `head`. */
  readonly name?: string | undefined;
}

/** The answer for one member. */
export interface JoinMemberCheck extends JoinContent {
  name: string;
  /** The hash of the head. */
  head: string;
  /** The paths whose whole change is lost: also a binary file, a file with short lines, a mode and a deletion. */
  lost: JoinLostPath[];
  /** The commits after the head that took the missing lines out, the most lines first. */
  removals: JoinRemoval[];
  /** The reasons to keep the member open. With none, the target has its content. */
  holds: string[];
}

/** The input of a check. */
export interface JoinCheck {
  /** The commit or the ref whose files must have the lines, for example `origin/main`. */
  readonly target: string;
  /** The commit or the ref whose history must have the head of each member. The default is the target. After a squash merge, give the head of the join. */
  readonly join?: string | undefined;
  readonly members: readonly JoinMember[];
  /** The glob patterns of files that are no code, from the top of the repository: made files and data, for example `pnpm-lock.yaml`. */
  readonly exclude?: readonly string[] | undefined;
  /** The limits that are not the default ones. A limit with the value undefined keeps its default. */
  readonly limits?: { readonly [Name in keyof JoinCheckLimits]?: JoinCheckLimits[Name] | undefined } | undefined;
}

/** The answer of a check. */
export interface JoinCheckResult {
  /** The hash of the target. */
  target: string;
  /** The hash of the join. */
  join: string;
  members: JoinMemberCheck[];
  /** The count of the members with a hold. */
  held: number;
}

/** This function gives the text of a line that the check compares: one space for each run of spaces, and none around it. */
export const lineKey = (line: string): string => line.trim().replaceAll(/\s+/g, " ");

/** This function tells if a line has enough letters and digits to count. */
export const lineCounts = (key: string): boolean => (key.match(/[\p{L}\p{N}]/gu) ?? []).length >= LINE_CHARS;

/** This function gives the line keys of a text. */
export const lineKeys = (text: string): Set<string> => new Set(text.split("\n").map(lineKey));

/** The added and the removed lines of one file of a patch. */
export interface PatchLines {
  readonly added: string[];
  readonly removed: string[];
}

/** The letters of an escape in a quoted path of git. */
const ESCAPES: Readonly<Record<string, string>> = { t: "\t", n: "\n", r: "\r", a: "\u0007", b: "\b", f: "\f", v: "\v" };

/** The path of a file header of a patch (`--- a/x`, `+++ b/x`), or "" for `/dev/null`. */
function headerPath(line: string): string {
  let path = line.slice(4).replace(/\t$/, "");
  if (path.startsWith('"') && path.endsWith('"')) path = path.slice(1, -1).replaceAll(/\\(.)/g, (_, char: string) => ESCAPES[char] ?? char);
  return path === "/dev/null" ? "" : path.slice(2);
}

/**
 * This function reads the lines of a patch by file. The counts of each hunk header tell which lines are content, so a line
 * `++ x` is no file header.
 */
export function patchLines(patch: string): Map<string, PatchLines> {
  const files = new Map<string, PatchLines>();
  let from = "";
  let file: PatchLines | undefined;
  let minus = 0;
  let plus = 0;
  for (const line of patch.split("\n")) {
    if (minus > 0 && line.startsWith("-")) {
      minus--;
      file?.removed.push(line.slice(1));
    } else if (plus > 0 && line.startsWith("+")) {
      plus--;
      file?.added.push(line.slice(1));
    } else if (line.startsWith("diff --git ")) {
      file = undefined;
    } else if (line.startsWith("--- ")) {
      from = headerPath(line);
    } else if (line.startsWith("+++ ")) {
      const path = headerPath(line) || from;
      file = files.get(path) ?? { added: [], removed: [] };
      files.set(path, file);
    } else {
      const hunk = /^@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(line);
      if (hunk) {
        minus = Number(hunk[1] ?? 1);
        plus = Number(hunk[2] ?? 1);
      }
    }
  }
  return files;
}

/** This function gives the added lines of a patch that count, by file. A file with no such line is not in the answer. */
export function addedLines(patch: string): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [path, file] of patchLines(patch)) {
    const lines = file.added.map((line) => line.trim()).filter((line) => lineCounts(lineKey(line)));
    if (lines.length > 0) out.set(path, lines);
  }
  return out;
}

/** The comparison of a member, with the keys of the missing lines by file. */
export interface JoinComparison extends JoinContent {
  readonly missingLines: Map<string, Set<string>>;
}

/**
 * This function compares the added lines of a member with the target. `targetFile` gives the line keys of a file of the target,
 * or null for no file. `elsewhere` has the line keys of the other files that a missing line can be in.
 */
export function compareLines(lines: ReadonlyMap<string, readonly string[]>, targetFile: (path: string) => ReadonlySet<string> | null, elsewhere: ReadonlySet<string> = new Set()): JoinComparison {
  const files: JoinFile[] = [];
  const missingLines = new Map<string, Set<string>>();
  let added = 0;
  let missing = 0;
  for (const [path, texts] of lines) {
    const target = targetFile(path);
    const gone = texts.map(lineKey).filter((key) => !target?.has(key) && !elsewhere.has(key));
    added += texts.length;
    missing += gone.length;
    if (gone.length === 0) continue;
    files.push({ path, added: texts.length, missing: gone.length, onTarget: target !== null });
    missingLines.set(path, new Set(gone));
  }
  files.sort((a, b) => b.missing - a.missing || (a.path < b.path ? -1 : 1));
  return { added, missing, share: added === 0 ? 0 : missing / added, files, missingLines };
}

/** The mark of a commit in the log of the history. A patch has no line that starts with it. */
export const COMMIT_MARK = "\u0001commit ";

/**
 * This function finds the commits that took the missing lines out. `log` has `COMMIT_MARK`, the hash and the subject before
 * each patch. A line that the same patch also adds is a move. A merge counts one time, with the parent that lost the most
 * lines. The commit with the most lines is the first. Of two commits with the same count, the older one is the first. A
 * later merge of an old branch only repeats the loss.
 */
export function lineRemovals(log: string, missingLines: ReadonlyMap<string, ReadonlySet<string>>, most: number = JOIN_CHECK_LIMITS.removals): JoinRemoval[] {
  const found = new Map<string, JoinRemoval>();
  for (const part of log.split(COMMIT_MARK).slice(1)) {
    const [head = ""] = part.split("\n", 1);
    const [commit = ""] = head.split(" ", 1);
    let lines = 0;
    for (const [path, file] of patchLines(part.slice(head.length + 1))) {
      const gone = missingLines.get(path);
      if (gone === undefined) continue;
      const kept = new Set(file.added.map(lineKey));
      lines += new Set(file.removed.map(lineKey).filter((key) => gone.has(key) && !kept.has(key))).size;
    }
    if (lines > (found.get(commit)?.lines ?? 0)) found.set(commit, { commit, subject: head.slice(commit.length + 1), lines });
  }
  // The log is in the order of the history, and the sort is stable
  return [...found.values()].sort((a, b) => b.lines - a.lines).slice(0, most);
}

/**
 * This function gives the reasons that keep a member open. No reason means that the target has the content of the member. A
 * member with no line and no path to compare has a reason too: its change is only excluded files. `paths` is the comparison
 * of the paths. Without it, a member with no added line has a hold.
 */
export function contentHolds(content: JoinContent, removals: readonly JoinRemoval[] = [], limits: JoinCheckLimits = JOIN_CHECK_LIMITS, paths: JoinPaths = { compared: 0, lost: [] }): string[] {
  if (content.added === 0 && paths.compared === 0) return ["the member adds no line that this check compares: it only removes lines, or it changes only excluded files"];
  const holds: string[] = [];
  if (content.missing > 0 && content.share >= limits.share) holds.push(`the target does not have ${content.missing} of the ${content.added} added lines (${Math.round(content.share * 100)} %)`);
  for (const file of content.files) {
    if (file.added < limits.fileLines || file.missing / file.added < limits.fileShare) continue;
    holds.push(`${file.path}: ${file.missing} of ${file.added} added lines are missing${file.onTarget ? "" : ", and the target has no such file"}`);
  }
  // A file with a hold of its own needs no second one for its content
  const named = new Set(content.files.filter((file) => file.added >= limits.fileLines && file.missing / file.added >= limits.fileShare).map((file) => file.path));
  holds.push(...pathHolds(paths.lost.filter((one) => one.lost === "mode" || !named.has(one.path))));
  if (holds.length > 0) for (const removal of removals) holds.push(`${removal.commit.slice(0, 10)} took ${removal.lines} of them out: ${removal.subject}`);
  return holds;
}

/** The options of each patch: no line of context around a change. */
const PATCH_OPTIONS = [...STABLE_DIFF, "-U0"] as const;

/** The options of each raw diff: the full id of each content. */
const RAW_OPTIONS = [...STABLE_DIFF, "--raw", "-z", "--no-abbrev"] as const;

/** The most paths of one git command, for the limit of a command line. */
const PATHS_AT_ONCE = 200;

/** What the check reads one time for all members. */
interface Trees {
  readonly target: string;
  readonly join: string;
  readonly limits: JoinCheckLimits;
  /** The pathspecs of all the files that the check reads. */
  readonly paths: readonly string[];
  /** The state of each path in the target and in the join, and the paths of each content of the target. */
  readonly targetStates: ReadonlyMap<string, PathState>;
  readonly joinStates: ReadonlyMap<string, PathState>;
  readonly targetPaths: ReadonlyMap<string, readonly string[]>;
  /** This function gives the state of each path of a commit. */
  readonly statesOf: (commit: string) => Promise<ReadonlyMap<string, PathState>>;
  /** This function gives the new path of each file that has a new name between a commit and the target. */
  readonly renamesOf: (commit: string) => Promise<ReadonlyMap<string, string>>;
}

/** The limits of a check: each limit that the caller gives, and the default for the others. */
const limitsOf = (given: JoinCheck["limits"] = {}): JoinCheckLimits => ({
  share: given.share ?? JOIN_CHECK_LIMITS.share,
  fileLines: given.fileLines ?? JOIN_CHECK_LIMITS.fileLines,
  fileShare: given.fileShare ?? JOIN_CHECK_LIMITS.fileShare,
  historyFiles: given.historyFiles ?? JOIN_CHECK_LIMITS.historyFiles,
  removals: given.removals ?? JOIN_CHECK_LIMITS.removals,
});

/**
 * The texts of objects, by name. An object that does not exist is not in the answer. git has a limit for one output, so a group
 * that passes it is read in two halves.
 */
async function objectTexts(names: readonly string[], run: GitRunOptions): Promise<Map<string, string>> {
  const texts = new Map<string, string>();
  const all = objectNames(names);
  const groups: string[][] = [];
  for (let at = 0; at < all.length; at += PATHS_AT_ONCE) groups.push(all.slice(at, at + PATHS_AT_ONCE));
  const args = ["cat-file", "--batch"];
  for (let group = groups.pop(); group !== undefined; group = groups.pop()) {
    // One character of latin1 is one byte
    const result = await gitTry(args, { ...run, input: `${group.join("\n")}\n`, encoding: "latin1" });
    if (result.truncated && !result.aborted && !result.timedOut && group.length > 1) {
      const half = Math.ceil(group.length / 2);
      groups.push(group.slice(half), group.slice(0, half));
      continue;
    }
    if (!result.success) throw gitFailure(args, { ...result, stdout: "" }, run.timeout);
    const objects = parseObjects(Buffer.from(result.stdout, "latin1"), group);
    if (objects === null) throw new GitError(args, 1, "", "git gave no complete answer");
    for (const [name, { body }] of objects) if (body != null) texts.set(name, body.toString("utf8"));
  }
  return texts;
}

/** The line keys of the files of a commit. A file that the commit does not have is not in the answer. */
async function targetFiles(target: string, paths: readonly string[], run: GitRunOptions): Promise<Map<string, Set<string>>> {
  const files = await objectTexts(paths.map((path) => `${target}:${path}`), run);
  return new Map(
    paths.flatMap((path) => {
      const text = files.get(`${target}:${path}`);
      return text === undefined ? [] : [[path, lineKeys(text)] as const];
    }),
  );
}

/** The line keys of the target that contain one of the texts. A match of git is a part of a line, so the answer has more lines. */
async function linesElsewhere(trees: Trees, texts: readonly string[], run: GitRunOptions): Promise<Set<string>> {
  const args = [...STABLE_CONFIG, "grep", ...STABLE_GREP, "-h", "-I", "-F", "-f", "-", trees.target, "--", ...trees.paths];
  const found = await gitTry(args, { ...run, input: `${[...new Set(texts)].join("\n")}\n` });
  // The exit code 1 is an answer: no file of the target has one of the lines
  if (!found.success && (gitAnswerCode(found) !== 1 || found.stderr !== "")) throw gitFailure(args, found, run.timeout);
  return lineKeys(found.stdout);
}

/** The count of each line of a text, by its key. */
function lineCountsOf(text: string, keyOf: (line: string) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const line of text.split("\n")) {
    const key = keyOf(line);
    if (key.trim() !== "") counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * True when `content` has the change from the text `before` to the text `own` of the member, next to another change of the same
 * file. The counts of the lines decide, because a file can have a line before the member adds it again. A line that the member
 * took out of the file must not be there. The share of the missing lines must be below `share`. In a file with short lines
 * only, each added line must be there. When the member only took out short lines or copies of lines, `content` has no more of
 * them than the member. A change of the spaces only compares the lines with their spaces. A change of only the order of the lines
 * has no proof here.
 */
function hasChange(before: string, own: string, content: string, share: number): boolean {
  for (const keyOf of [lineKey, (line: string): string => line]) {
    const [was, has, now] = [before, own, content].map((text) => lineCountsOf(text, keyOf)) as [Map<string, number>, Map<string, number>, Map<string, number>];
    const added = [...has].filter(([key, count]) => count > (was.get(key) ?? 0));
    const removed = [...was.keys()].filter((key) => lineCounts(key) && !has.has(key));
    if (removed.some((key) => now.has(key))) return false;
    if (added.length + removed.length === 0) {
      const fewer = [...was].filter(([key, count]) => count > (has.get(key) ?? 0));
      if (fewer.length === 0) continue;
      return fewer.every(([key]) => (now.get(key) ?? 0) <= (has.get(key) ?? 0));
    }
    const counted = added.filter(([key]) => lineCounts(key));
    let total = 0;
    let missing = 0;
    for (const [key, count] of counted.length > 0 ? counted : added) {
      const more = count - (was.get(key) ?? 0);
      total += more;
      missing += Math.min(more, Math.max(0, count - (now.get(key) ?? 0)));
    }
    return missing === 0 || (counted.length > 0 && missing / total < share);
  }
  return false;
}

/** The answer to the question if a content, by its id, has a change. */
type HasChange = (change: PathChange, id: string | undefined) => Promise<boolean>;

/**
 * This function gives the question if a content has the change of a member. It reads the contents of the changes and the
 * `others` one time. The counts of the lines answer first (`hasChange`). When they do not prove the change, git merges the change
 * into the content. A content that stays the same has the change already. Each other result is no proof.
 */
async function changeReader(changes: readonly PathChange[], others: readonly string[], share: number, run: GitRunOptions): Promise<HasChange> {
  const texts = others.length === 0 ? new Map<string, string>() : await objectTexts([...others, ...changes.flatMap(({ from, to }) => [from, to].flatMap((state) => state?.id ?? []))], run);
  return async ({ from, to }, id = "") => {
    const before = texts.get(from?.id ?? "");
    const own = texts.get(to?.id ?? "");
    const content = texts.get(id);
    if (own === undefined || content === undefined) return false;
    if (hasChange(before ?? "", own, content, share)) return true;
    if (before === undefined) return false;
    // git does not merge a binary file
    if ([before, own, content].some((text) => text.includes("\0"))) return false;
    // With no repository, git reads no configuration, so a style of conflicts that it does not know stops no merge
    const merged = await tryMergeFile({ ours: content, base: before, theirs: own }, { ...run, env: { ...run.env, GIT_DIR: devNull } });
    if (merged.success) return merged.stdout === content;
    // A conflict and an output over the limit are no proof. Each other end is a fault
    const code = gitAnswerCode(merged);
    const isCut = merged.truncated && !merged.aborted && !merged.timedOut;
    if (isCut || (code !== undefined && isConflict(code))) return false;
    throw gitFailure(["merge-file"], { ...merged, stdout: "" }, run.timeout);
  };
}

/** A change of a member, with a part that the target does not have. */
interface Suspect {
  readonly change: PathChange;
  readonly part: LostPart;
}

/** The files with missing lines, by path: the lines that are not in the same file, and the lines that are in no file of the target. */
interface MissingCounts {
  readonly inFile: ReadonlyMap<string, JoinFile>;
  readonly inTarget: ReadonlyMap<string, JoinFile>;
}

/**
 * True when the lines of a file do not clear it. The share of the missing lines decides, because a small file is below the
 * limits of the line check. When the join does not have the content of the member, the history shows each move of a line.
 * Then the same line in a different file is no proof.
 */
function linesAreMissing({ change }: Suspect, facts: PathFacts, counts: MissingCounts, limits: JoinCheckLimits): boolean {
  const isBefore = (states: ReadonlyMap<string, PathState>): boolean => states.get(change.path)?.id === change.from?.id;
  if (facts.joined && isBefore(facts.join) && isBefore(facts.target)) return true;
  const inJoin = facts.joined && facts.join.get(change.path)?.id !== change.to?.id;
  const file = (inJoin ? counts.inFile : counts.inTarget).get(change.path);
  return file !== undefined && file.missing > 0 && file.missing / file.added >= limits.fileShare;
}

/** For each path, the contents of merges that have the change of the member next to the change of another one. */
async function carriedIds(changes: readonly PathChange[], history: readonly PathHistory[], share: number, run: GitRunOptions): Promise<Map<string, Set<string>>> {
  const merged = new Map(changes.map((change) => [change, mergedIds(change.path, history)]));
  const has = await changeReader(changes, [...merged.values()].flat(), share, run);
  const carried = new Map<string, Set<string>>();
  for (const [change, ids] of merged) {
    const own = new Set<string>();
    for (const id of ids) if (await has(change, id)) own.add(id);
    carried.set(change.path, own);
  }
  return carried;
}

/**
 * The new path of each dropped file whose change is in the file with a new name. The other side of a merge gave the file or its
 * folder a new name, and the merge put the change of the member there. Then no commit has the content of the member at the new path.
 */
async function renamedFiles(dropped: readonly PathChange[], facts: PathFacts, after: ReadonlyMap<string, readonly string[]>, share: number, run: GitRunOptions): Promise<Map<string, string>> {
  const idOf = (path: string): string | undefined => facts.target.get(path)?.id;
  const has = await changeReader(dropped, dropped.flatMap(({ path }) => (after.get(path) ?? []).flatMap((to) => idOf(to) ?? [])), share, run);
  const found = new Map<string, string>();
  for (const change of dropped) {
    for (const to of after.get(change.path) ?? []) if (!found.has(change.path) && (await has(change, idOf(to)))) found.set(change.path, to);
  }
  return found;
}

/**
 * This function gives the paths of a member that the join lost. `counts` has the missing lines that the line check found, and
 * `lines` has the lines that it compared (`linesAreMissing`).
 */
async function lostPaths(range: { readonly base: string; readonly head: string }, trees: Trees, joined: boolean, patch: string, counts: MissingCounts, lines: ReadonlyMap<string, readonly string[]>, run: GitRunOptions): Promise<JoinPaths> {
  const changes = rawChanges(await git([...STABLE_CONFIG, "diff", ...RAW_OPTIONS, range.base, range.head, "--", ...trees.paths], run));
  const facts: PathFacts = { target: trees.targetStates, join: trees.joinStates, targetPaths: trees.targetPaths, base: await trees.statesOf(range.base), changes, joined };
  const texts = patchLines(patch);
  const share = trees.limits.fileShare;
  // A file that is not at its path can be there with a new name
  const gone = joined ? changes.filter(({ path }) => !facts.target.has(path)) : [];
  const renames = gone.length === 0 ? new Map<string, string>() : await trees.renamesOf(range.base);
  // The target gave a file, that the join still has, its new name after the join
  const later = gone.some(({ path }) => facts.join.has(path)) ? await trees.renamesOf(trees.join) : renames;
  const namesOf = ({ path, to }: PathChange): string[] => {
    const own = facts.join.has(path) ? later : renames;
    return to !== undefined || own.has(path) ? pathsAfter(path, own, facts) : [];
  };
  const after = new Map(gone.map((change) => [change.path, namesOf(change)]));
  const missing: Suspect[] = changes.flatMap((change) => missingParts(change, facts, after.get(change.path)).map((part) => ({ change, part })));
  // A patch has no lines of a binary file. The check does not read such a file
  const isText = ({ path }: PathChange): boolean => texts.has(path);
  const isCombined = ({ change, part }: Suspect): boolean => part === "content" && isText(change) && (!lines.has(change.path) || (joined && facts.join.get(change.path)?.id !== change.to?.id));
  const combined = missing.filter(isCombined).map(({ change }) => change);
  const inTarget = await changeReader(combined, combined.flatMap(({ path }) => facts.target.get(path)?.id ?? []), share, run);
  const suspects: Suspect[] = [];
  for (const one of missing) {
    if (one.part !== "mode" && one.part !== "deletion") {
      const has = isCombined(one) ? await inTarget(one.change, facts.target.get(one.change.path)?.id) : undefined;
      if (lines.has(one.change.path) ? has !== false && !linesAreMissing(one, facts, counts, trees.limits) : has === true) continue;
    }
    suspects.push(one);
  }
  const history: PathHistory[] = [];
  // A path with two lost parts is one path of the log: two logs of one path give each merge two times
  const suspected = [...new Set(suspects.flatMap(({ change, part }) => [change.path, ...(after.get(change.path) ?? []), ...(part === "mode" ? [] : movePaths(change, facts))]))];
  for (let at = 0; joined && at < suspected.length; at += PATHS_AT_ONCE) {
    const paths = suspected.slice(at, at + PATHS_AT_ONCE);
    const log = ["log", ...STABLE_LOG, EACH_PARENT, ...RAW_OPTIONS, "--full-history", "--ancestry-path", RAW_LOG_FORMAT, `${range.head}..${trees.join}`, "--", ...paths];
    history.push(...rawHistory(await git(["--literal-pathspecs", ...STABLE_CONFIG, ...log], run)));
  }
  const withContent = suspects.filter(({ change, part }) => (part === "file" || part === "content") && isText(change)).map(({ change }) => change);
  const carried = await carriedIds(withContent, history, share, run);
  const deleted = suspects.filter(({ change, part }) => part === "deletion" && !facts.target.has(change.path)).map(({ change }) => change.path);
  const others: PathHistory[] = [];
  for (let at = 0; at < deleted.length; at += PATHS_AT_ONCE) {
    const log = ["log", ...STABLE_LOG, "--no-merges", ...RAW_OPTIONS, "--full-history", RAW_LOG_FORMAT, `${range.head}..${trees.join}`, "--", ...deleted.slice(at, at + PATHS_AT_ONCE)];
    others.push(...rawHistory(await git(["--literal-pathspecs", ...STABLE_CONFIG, ...log], run)));
  }
  const lost = suspects.filter(({ change, part }) => {
    const to = after.get(change.path) ?? [];
    if (part === "deletion" && to.length > 0 && !facts.join.has(change.path)) return keptWithNewName(change.path, to, others, history);
    return isLost(change, part, facts, history, carried.get(change.path)) && (part !== "mode" || to.length === 0 || to.some((path) => modeIsLost(change, path, facts, history)));
  });
  const files = lost.filter(({ part }) => part === "file" || part === "content").map(({ change }) => change);
  const moved = movesByMerge(files, facts, history, after);
  const renamed = await renamedFiles(files.filter((change) => !facts.target.has(change.path) && !moved.has(change.path) && isText(change)), facts, after, share, run);
  return {
    compared: changes.length,
    lost: lost.flatMap(({ change, part }): JoinLostPath[] => {
      const to = part === "mode" || part === "deletion" ? undefined : (moved.get(change.path) ?? renamed.get(change.path));
      if (to === undefined) return [{ path: change.path, lost: part }];
      return modeIsLost(change, to, facts, history) ? [{ path: change.path, lost: "mode" }] : [];
    }),
  };
}

/** This function compares one member with the join and with the target. */
async function examine(member: JoinMember, trees: Trees, run: GitRunOptions): Promise<JoinMemberCheck> {
  const { target, join, limits, paths } = trees;
  const head = await commitOf(member.head, run);
  const known = { name: member.name ?? member.head, head };
  const base = (await git(["merge-base", member.base === undefined ? target : await commitOf(member.base, run), head], run)).trim();
  if (base === head) {
    return { ...known, added: 0, missing: 0, share: 0, files: [], lost: [], removals: [], holds: ["the base has the head of the member already, so git gives no own lines to compare: give the base from before the merge"] };
  }
  const question = ["merge-base", "--is-ancestor", head, join];
  const ancestor = await gitTry(question, run);
  if (!ancestor.success && gitAnswerCode(ancestor) !== 1) throw gitFailure(question, ancestor, run.timeout);
  const joined = ancestor.success;
  const patch = await git([...STABLE_CONFIG, "diff", ...PATCH_OPTIONS, base, head, "--", ...paths], run);
  const lines = addedLines(patch);
  const files = await targetFiles(target, [...lines.keys()], run);
  const targetFile = (path: string): ReadonlySet<string> | null => files.get(path) ?? null;
  const first = compareLines(lines, targetFile);
  // The text and the key of each missing line: a move keeps the spaces in a line, or a formatter made them one space
  const texts = [...lines].flatMap(([path, all]) => all.filter((line) => first.missingLines.get(path)?.has(lineKey(line))).flatMap((line) => [line, lineKey(line)]));
  const { missingLines, ...content } = texts.length === 0 ? first : compareLines(lines, targetFile, await linesElsewhere(trees, texts, run));
  const byPath = (all: readonly JoinFile[]): Map<string, JoinFile> => new Map(all.map((file) => [file.path, file]));
  const counts: MissingCounts = { inFile: byPath(first.files), inTarget: byPath(content.files) };
  const states = await lostPaths({ base, head }, trees, joined, patch, counts, lines, run);
  let removals: JoinRemoval[] = [];
  if (joined && content.missing > 0 && contentHolds(content, [], limits, states).length > 0) {
    const worst = content.files.slice(0, limits.historyFiles).map((file) => file.path);
    // Only a commit with the head as an ancestor can take a line of the member out. A merge gives one patch for each parent
    const history = ["log", ...STABLE_LOG, EACH_PARENT, "-p", ...PATCH_OPTIONS, "--full-history", "--ancestry-path", "--topo-order", "--reverse", `--format=${COMMIT_MARK}%H %s`, `${head}..${join}`, "--", ...worst];
    if (worst.length > 0) removals = lineRemovals(await git(["--literal-pathspecs", ...STABLE_CONFIG, ...history], run), missingLines, limits.removals);
  }
  return { ...known, ...content, lost: [...states.lost], removals, holds: [...(joined ? [] : [`the head ${head.slice(0, 10)} is no ancestor of the join ${join.slice(0, 10)}`]), ...contentHolds(content, removals, limits, states)] };
}

/** The spans of the check */
const STEPS = { scope: JOIN_CHECK_SCOPE, outcome: JOIN_CHECK_ATTRIBUTES.outcome } as const;

const outcomeOf = (held: number): string => (held > 0 ? "held" : "passed");

/**
 * This function compares the added lines of each member of a join with the target, and names the commits that took lines out.
 * It fetches nothing, so the repository must have the heads. The check is one span, and each member is a child span with its
 * counts. The counter `JOIN_CHECK_COUNTER` counts the members by outcome.
 *
 * @example
 * ```ts
 * const { held, members } = await checkJoin({ target: "origin/main", join: "join-head", members: [{ head: "feature-a" }, { head: "feature-b" }] }, { cwd });
 * for (const member of members) for (const hold of member.holds) report(`${member.name}: ${hold}`);
 * ```
 */
export async function checkJoin(check: JoinCheck, run: GitRunOptions = {}): Promise<JoinCheckResult> {
  return tracedStep(STEPS, "git.join_check", async (span) => {
    const target = await commitOf(check.target, run);
    const top = { ...run, env: { ...run.env, ...STABLE_ENV }, cwd: (await git(["rev-parse", "--show-cdup"], run)).trim() === "" ? run.cwd : (await git(["rev-parse", "--show-toplevel"], run)).trim() };
    const join = check.join === undefined ? target : await commitOf(check.join, run);
    const read = new Map<string, Promise<ReadonlyMap<string, PathState>>>();
    // Many members of a join have one base
    const statesOf = (commit: string): Promise<ReadonlyMap<string, PathState>> => {
      const states = read.get(commit) ?? git(["ls-tree", "-r", "-z", "--full-tree", commit], top).then(treeStates);
      read.set(commit, states);
      return states;
    };
    const found = new Map<string, Promise<ReadonlyMap<string, string>>>();
    const renamesOf = (commit: string): Promise<ReadonlyMap<string, string>> => {
      const renames = found.get(commit) ?? git([...STABLE_CONFIG, "diff", ...STABLE_DIFF, ...FIND_RENAMES, "--name-status", "--diff-filter=R", "-z", commit, target], top).then((output) => new Map(parseNameStatus(output).flatMap(({ from, path }) => (from === undefined ? [] : [[from, path] as const]))));
      found.set(commit, renames);
      return renames;
    };
    const targetStates = await statesOf(target);
    const targetPaths = new Map<string, string[]>();
    for (const [path, { id }] of targetStates) {
      const paths = targetPaths.get(id);
      if (paths === undefined) targetPaths.set(id, [path]);
      else paths.push(path);
    }
    const trees: Trees = {
      target,
      join,
      targetStates,
      joinStates: await statesOf(join),
      targetPaths,
      statesOf,
      renamesOf,
      limits: limitsOf(check.limits),
      paths: [".", ...(check.exclude ?? []).map((pattern) => `:(exclude,glob)${pattern}`)],
    };
    const examined = metrics.getMeter(JOIN_CHECK_SCOPE).createCounter(JOIN_CHECK_COUNTER, { unit: "{member}", description: "The members of joins that the check examined, by outcome" });
    const members: JoinMemberCheck[] = [];
    for (const member of check.members) {
      members.push(
        await tracedStep(STEPS, "git.join_check.member", async (child) => {
          const answer = await examine(member, trees, top);
          const outcome = outcomeOf(answer.holds.length);
          child.setAttributes({ [JOIN_CHECK_ATTRIBUTES.outcome]: outcome, [JOIN_CHECK_ATTRIBUTES.added]: answer.added, [JOIN_CHECK_ATTRIBUTES.missing]: answer.missing, [JOIN_CHECK_ATTRIBUTES.lost]: answer.lost.length });
          examined.add(1, { [JOIN_CHECK_ATTRIBUTES.outcome]: outcome });
          return answer;
        }),
      );
    }
    const held = members.filter((member) => member.holds.length > 0).length;
    span.setAttributes({ [JOIN_CHECK_ATTRIBUTES.outcome]: outcomeOf(held), [JOIN_CHECK_ATTRIBUTES.members]: members.length, [JOIN_CHECK_ATTRIBUTES.held]: held });
    return { target, join: trees.join, members, held };
  });
}
