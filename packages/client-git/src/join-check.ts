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
 * - The check sees text, not behavior. A line that a later change wrote in other words counts as missing. Thus a hold is a
 *   question for a reader, and not a proof of a loss. The check does not compare the lines that the member removed.
 *
 * - Each git command has the time limit `JOIN_CHECK_GIT_MS`, when the caller gives no other one.
 *
 * `checkJoin` starts git, reads only the repository and changes nothing. The other functions have no I/O. This entry point
 * registers no procedures. The procedure of the check is `git.join.check`.
 */

import { metrics } from "@opentelemetry/api";
import { checkedNames, memberFault, type MemberFault } from "./member-fault.js";
import { readObjects, readObjectsOrThrow } from "./objects.js";
import { tracedStep } from "./traced-step.js";
import { gitArg } from "./procedures/git/args.js";
import { commitOf } from "./procedures/git/refs.js";
import { git, gitAnswerCode, gitFailure, gitStopped, gitTry, zFields, type GitRunOptions } from "./procedures/git/run.js";

export type { MemberFault } from "./member-fault.js";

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
  /** The class of the failure */
  errorType: "error.type",
} as const;

/** The name of the counter of the examined members, by outcome */
export const JOIN_CHECK_COUNTER = "procedure.git.join_check.examined";

/** The time limit of each git command of the check in milliseconds, when the options give none. */
export const JOIN_CHECK_GIT_MS: number = 10 * 60_000;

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
  /** With `true`, a member with a wrong name is in `faults`, and the check goes on. The default is an error for the whole check. */
  readonly leaveFaults?: boolean | undefined;
}

/** The answer of a check. */
export interface JoinCheckResult {
  /** The hash of the target. */
  target: string;
  /** The hash of the join. */
  join: string;
  members: JoinMemberCheck[];
  /** The count of the members with a hold. A member in `faults` has one too, because the check proves nothing for it. */
  held: number;
  /** The members that git could not read, with the reasons. Only a check with `leaveFaults` and a fault has this field. */
  faults?: MemberFault[] | undefined;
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

/** What a log tells of the missing lines: the commits that took them out, and the files that a commit moved them to. */
interface LineHistory {
  readonly removals: JoinRemoval[];
  readonly movedTo: ReadonlySet<string>;
}

/** This function follows the missing lines through a log, from the oldest commit to the newest one. */
function lineHistory(log: string, missingLines: ReadonlyMap<string, ReadonlySet<string>>, most: number): LineHistory {
  const found = new Map<string, JoinRemoval>();
  // The missing lines by file. A move adds the line to the set of its new file
  const followed = new Map([...missingLines].map(([path, keys]) => [path, new Set(keys)] as const));
  const movedTo = new Set<string>();
  const lastMove = new Map<string, { readonly commit: string; readonly subject: string }>();
  const removed = new Set<string>();
  const order: string[] = [];
  const count = (commit: string, subject: string, lines: number): void => void found.set(commit, { commit, subject, lines });
  for (const part of log.split(COMMIT_MARK).slice(1)) {
    const [head = ""] = part.split("\n", 1);
    const [commit = ""] = head.split(" ", 1);
    const subject = head.slice(commit.length + 1);
    if (order.at(-1) !== commit) order.push(commit);
    const files = [...patchLines(part.slice(head.length + 1))].map(([path, file]) => ({ path, removed: file.removed, added: new Set(file.added.map(lineKey)) }));
    const moves: (readonly [string, string])[] = [];
    let lines = 0;
    for (const file of files) {
      const gone = followed.get(file.path);
      if (gone === undefined) continue;
      for (const key of new Set(file.removed.map(lineKey))) {
        if (!gone.has(key) || file.added.has(key)) continue;
        const places = files.filter((other) => other.added.has(key));
        for (const { path } of places) moves.push([path, key]);
        if (places.length > 0) lastMove.set(key, { commit, subject });
        else {
          lines++;
          removed.add(key);
        }
      }
    }
    for (const [path, key] of moves) {
      movedTo.add(path);
      const keys = followed.get(path) ?? new Set<string>();
      followed.set(path, keys.add(key));
    }
    if (lines > (found.get(commit)?.lines ?? 0)) count(commit, subject, lines);
  }
  // No commit of the log takes the line out of its new file, for example an excluded file. Then the move took it out of the check
  for (const [key, { commit, subject }] of lastMove) if (!removed.has(key)) count(commit, subject, (found.get(commit)?.lines ?? 0) + 1);
  const place = new Map(order.map((commit, at) => [commit, at]));
  const removals = [...found.values()].sort((a, b) => b.lines - a.lines || (place.get(a.commit) ?? 0) - (place.get(b.commit) ?? 0));
  return { removals: removals.slice(0, most), movedTo };
}

/**
 * This function finds the commits that took the missing lines out. `log` has `COMMIT_MARK`, the hash and the subject before
 * each patch, the oldest commit first. A line that the same patch also adds is a move, also in a different file. The function then
 * looks for the line in its new file. When no commit takes it out there, the move counts.
 *
 * A merge counts one time, with the parent that lost the most lines. The commit with the most lines is the first. Of two commits
 * with the same count, the older one is the first. A later merge of an old branch only repeats the loss.
 */
export function lineRemovals(log: string, missingLines: ReadonlyMap<string, ReadonlySet<string>>, most: number = JOIN_CHECK_LIMITS.removals): JoinRemoval[] {
  return lineHistory(log, missingLines, most).removals;
}

/**
 * This function gives the reasons that keep a member open. No reason means that the target has the content of the member. A
 * member with no line to compare has a reason too. Its change is only removals or excluded files, and the check does not read them.
 */
export function contentHolds(content: JoinContent, removals: readonly JoinRemoval[] = [], limits: JoinCheckLimits = JOIN_CHECK_LIMITS): string[] {
  if (content.added === 0) return ["the member adds no line that this check compares: it only removes lines, or it changes only excluded files"];
  const holds: string[] = [];
  if (content.missing > 0 && content.share >= limits.share) holds.push(`the target does not have ${content.missing} of the ${content.added} added lines (${Math.round(content.share * 100)} %)`);
  for (const file of content.files) {
    if (file.added < limits.fileLines || file.missing / file.added < limits.fileShare) continue;
    holds.push(`${file.path}: ${file.missing} of ${file.added} added lines are missing${file.onTarget ? "" : ", and the target has no such file"}`);
  }
  if (holds.length > 0) for (const removal of removals) holds.push(`${removal.commit.slice(0, 10)} took ${removal.lines} of them out: ${removal.subject}`);
  return holds;
}

/** The options of each patch: the form does not come from the configuration of the machine, and no program of the repository starts. */
const PATCH_OPTIONS = ["-U0", "--no-renames", "--no-color", "--no-ext-diff", "--no-textconv", "--src-prefix=a/", "--dst-prefix=b/"] as const;

/** What the check reads one time for all members. */
interface Trees {
  readonly target: string;
  readonly join: string;
  readonly limits: JoinCheckLimits;
  /** The pathspecs of all the files that the check reads. */
  readonly paths: readonly string[];
}

/**
 * The limits of a check: each limit that the caller gives, and the default for the others. A comparison with `NaN` or with a share
 * over 1 finds no hold. Thus the function throws a `RangeError` for such a limit.
 */
function limitsOf(given: JoinCheck["limits"] = {}): JoinCheckLimits {
  const limits = {
    share: given.share ?? JOIN_CHECK_LIMITS.share,
    fileLines: given.fileLines ?? JOIN_CHECK_LIMITS.fileLines,
    fileShare: given.fileShare ?? JOIN_CHECK_LIMITS.fileShare,
    historyFiles: given.historyFiles ?? JOIN_CHECK_LIMITS.historyFiles,
    removals: given.removals ?? JOIN_CHECK_LIMITS.removals,
  };
  for (const name of ["share", "fileShare"] as const) if (!(limits[name] >= 0 && limits[name] <= 1)) throw new RangeError(`The limit ${name} is a share from 0 to 1, and not ${limits[name]}`);
  for (const name of ["fileLines", "historyFiles", "removals"] as const) if (!Number.isInteger(limits[name]) || limits[name] < 0) throw new RangeError(`The limit ${name} is a whole number from 0, and not ${limits[name]}`);
  return limits;
}

/** The line keys of the files of the target. A file that the target does not have is not in the answer. */
async function targetFiles(target: string, paths: readonly string[], run: GitRunOptions): Promise<Map<string, Set<string>>> {
  const objects = await readObjectsOrThrow(paths.map((path) => `${target}:${path}`), run);
  const files = new Map<string, Set<string>>();
  for (const path of paths) {
    const body = objects.get(`${target}:${path}`)?.body;
    if (body != null) files.set(path, lineKeys(body.toString("utf8")));
  }
  return files;
}

/** A search for more texts than this count reads the files. The time of `git grep` is the product of the texts and the lines. */
const GREP_TEXTS = 200;

/** The files of one read of the target. */
const FILES_AT_ONCE = 200;

/**
 * This function gives the keys that a text file of the target has, and reads each file one time. It gives null when the files of one
 * read are too large for the output limit of git.
 */
async function keysInFiles(trees: Trees, wanted: ReadonlySet<string>, run: GitRunOptions): Promise<Set<string> | null> {
  const args = ["grep", "--no-color", "-l", "-z", "-I", "-e", "", trees.target, "--", ...trees.paths];
  const listed = await gitTry(args, { ...run, isAnswer: ({ exitCode, stderr }) => exitCode === 1 && stderr === "" });
  if (!listed.success && (gitAnswerCode(listed) !== 1 || listed.stderr !== "")) throw gitFailure(args, listed, run.timeout);
  // Each name has the form <target>:<path>
  const names = zFields(listed.stdout);
  const found = new Set<string>();
  for (let at = 0; at < names.length && found.size < wanted.size; at += FILES_AT_ONCE) {
    const objects = await readObjects(names.slice(at, at + FILES_AT_ONCE), run);
    if (objects === null) return null;
    for (const { body } of objects.values()) for (const line of (body?.toString("utf8") ?? "").split("\n")) if (wanted.has(lineKey(line))) found.add(lineKey(line));
  }
  return found;
}

/** The line keys of the target that contain one of the texts. A match of git is a part of a line, so the answer has more lines. */
async function linesElsewhere(trees: Trees, texts: readonly string[], run: GitRunOptions): Promise<Set<string>> {
  const wanted = new Set(texts.map(lineKey));
  const keys = wanted.size > GREP_TEXTS ? await keysInFiles(trees, wanted, run) : null;
  if (keys !== null) return keys;
  const args = ["grep", "--no-color", "-h", "-I", "-F", "-f", "-", trees.target, "--", ...trees.paths];
  const found = await gitTry(args, { ...run, input: `${[...new Set(texts)].join("\n")}\n` });
  // The exit code 1 is an answer: no file of the target has one of the lines
  if (!found.success && (gitAnswerCode(found) !== 1 || found.stderr !== "")) throw gitFailure(args, found, run.timeout);
  return lineKeys(found.stdout);
}

/** The most times that the check reads the history again for the new files of the moved lines. */
const MOVES_FOLLOWED = 4;

/**
 * This function gives the commits that took the missing lines out. It reads the commits of the join with the head of the member. Then
 * it reads the commits of the target that the join does not have, for example the commits after a squash merge.
 */
async function removalsOf(head: string, missingLines: ReadonlyMap<string, ReadonlySet<string>>, worst: readonly string[], trees: Trees, run: GitRunOptions): Promise<JoinRemoval[]> {
  const { target, join, limits } = trees;
  const read = async (range: readonly string[], paths: readonly string[]): Promise<string> => {
    // A merge gives one patch for each parent
    const log = ["log", "-m", "-p", ...PATCH_OPTIONS, "--full-history", "--topo-order", "--reverse", `--format=${COMMIT_MARK}%H %s`];
    const before = ["--literal-pathspecs", "-c", "core.quotePath=false"];
    const after = [...range, "--", ...paths];
    // The full patch of a commit tells a move to a different file. When it is too long, the patch of the files is sufficient
    const full = await gitTry([...before, ...log, "--full-diff", ...after], run);
    return full.success ? full.stdout : gitStopped(full) === "too long" ? git([...before, ...log, ...after], run) : Promise.reject(gitFailure(["log"], full, run.timeout));
  };
  // Only a commit with the head as an ancestor can take a line of the member out of the join
  const ranges = [["--ancestry-path", `${head}..${join}`]];
  if (join !== target) {
    const question = ["merge-base", join, target];
    const shared = await gitTry(question, { ...run, isAnswer: ({ exitCode }) => exitCode === 1 });
    if (!shared.success && gitAnswerCode(shared) !== 1) throw gitFailure(question, shared, run.timeout);
    if (shared.success) ranges.push([`${shared.stdout.trim()}..${target}`]);
  }
  let paths = [...worst];
  for (let round = 1; ; round++) {
    let log = "";
    for (const range of ranges) log += await read(range, paths);
    const { removals, movedTo } = lineHistory(log, missingLines, limits.removals);
    const all = [...new Set([...paths, ...movedTo])];
    if (all.length === paths.length || round > MOVES_FOLLOWED) return removals;
    paths = all;
  }
}

/** This function compares one member with the join and with the target. */
async function examine(member: JoinMember, trees: Trees, run: GitRunOptions): Promise<JoinMemberCheck> {
  const { target, join, limits, paths } = trees;
  checkedNames(() => [gitArg("ref", member.head), gitArg("ref", member.base ?? "")]);
  const head = await commitOf(member.head, run);
  const known = { name: member.name ?? member.head, head };
  const base = (await git(["merge-base", member.base === undefined ? target : await commitOf(member.base, run), head], run)).trim();
  if (base === head) {
    return { ...known, added: 0, missing: 0, share: 0, files: [], removals: [], holds: ["the base has the head of the member already, so git gives no own lines to compare: give the base from before the merge"] };
  }
  const question = ["merge-base", "--is-ancestor", head, join];
  const ancestor = await gitTry(question, run);
  if (!ancestor.success && gitAnswerCode(ancestor) !== 1) throw gitFailure(question, ancestor, run.timeout);
  const joined = ancestor.success;
  const lines = addedLines(await git(["-c", "core.quotePath=false", "diff", ...PATCH_OPTIONS, base, head, "--", ...paths], run));
  const files = await targetFiles(target, [...lines.keys()], run);
  const targetFile = (path: string): ReadonlySet<string> | null => files.get(path) ?? null;
  const first = compareLines(lines, targetFile);
  // The text and the key of each missing line: a move keeps the spaces in a line, or a formatter made them one space
  const texts = [...lines].flatMap(([path, all]) => all.filter((line) => first.missingLines.get(path)?.has(lineKey(line))).flatMap((line) => [line, lineKey(line)]));
  const { missingLines, ...content } = texts.length === 0 ? first : compareLines(lines, targetFile, await linesElsewhere(trees, texts, run));
  let removals: JoinRemoval[] = [];
  if (joined && contentHolds(content, [], limits).length > 0) {
    const worst = content.files.slice(0, limits.historyFiles).map((file) => file.path);
    if (worst.length > 0) removals = await removalsOf(head, missingLines, worst, trees, run);
  }
  return { ...known, ...content, removals, holds: [...(joined ? [] : [`the head ${head.slice(0, 10)} is no ancestor of the join ${join.slice(0, 10)}`]), ...contentHolds(content, removals, limits)] };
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
export async function checkJoin(check: JoinCheck, options: GitRunOptions = {}): Promise<JoinCheckResult> {
  const run = { ...options, timeout: options.timeout ?? JOIN_CHECK_GIT_MS };
  return tracedStep(STEPS, "git.join_check", async (span, finish) => {
    const limits = limitsOf(check.limits);
    const target = await commitOf(check.target, run);
    const top = { ...run, cwd: (await git(["rev-parse", "--show-cdup"], run)).trim() === "" ? run.cwd : (await git(["rev-parse", "--show-toplevel"], run)).trim() };
    const trees: Trees = {
      target,
      join: check.join === undefined ? target : await commitOf(check.join, run),
      limits,
      paths: [".", ...(check.exclude ?? []).map((pattern) => `:(exclude,glob)${pattern}`)],
    };
    const examined = metrics.getMeter(JOIN_CHECK_SCOPE).createCounter(JOIN_CHECK_COUNTER, { unit: "{member}", description: "The members of joins that the check examined, by outcome" });
    const members: JoinMemberCheck[] = [];
    const faults: MemberFault[] = [];
    for (const member of check.members) {
      try {
        const answer = await tracedStep(STEPS, "git.join_check.member", async (child, tell) => {
          const answer = await examine(member, trees, top);
          const outcome = outcomeOf(answer.holds.length);
          tell(outcome);
          child.setAttributes({ [JOIN_CHECK_ATTRIBUTES.added]: answer.added, [JOIN_CHECK_ATTRIBUTES.missing]: answer.missing });
          examined.add(1, { [JOIN_CHECK_ATTRIBUTES.outcome]: outcome });
          return answer;
        });
        members.push(answer);
      } catch (error) {
        if (check.leaveFaults !== true) throw error;
        faults.push(memberFault(member.name ?? member.head, error));
        examined.add(1, { [JOIN_CHECK_ATTRIBUTES.outcome]: "failed" });
      }
    }
    const held = members.filter((member) => member.holds.length > 0).length + faults.length;
    finish(outcomeOf(held));
    span.setAttributes({ [JOIN_CHECK_ATTRIBUTES.members]: members.length + faults.length, [JOIN_CHECK_ATTRIBUTES.held]: held });
    return { target, join: trees.join, members, held, ...(faults.length === 0 ? {} : { faults }) };
  });
}
