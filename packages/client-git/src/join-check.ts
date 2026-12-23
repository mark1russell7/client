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
 * `checkJoin` starts git, reads only the repository and changes nothing. The other functions have no I/O. This entry point
 * registers no procedures. The procedure of the check is `git.join.check`.
 */

import { metrics, SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { readObjects } from "./objects.js";
import { commitOf } from "./procedures/git/refs.js";
import { git, GitError, gitTry, type GitRunOptions } from "./procedures/git/run.js";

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

/** The limits of a check: each limit that the caller gives, and the default for the others. */
const limitsOf = (given: JoinCheck["limits"] = {}): JoinCheckLimits => ({
  share: given.share ?? JOIN_CHECK_LIMITS.share,
  fileLines: given.fileLines ?? JOIN_CHECK_LIMITS.fileLines,
  fileShare: given.fileShare ?? JOIN_CHECK_LIMITS.fileShare,
  historyFiles: given.historyFiles ?? JOIN_CHECK_LIMITS.historyFiles,
  removals: given.removals ?? JOIN_CHECK_LIMITS.removals,
});

/** The line keys of the files of the target. A file that the target does not have is not in the answer. */
async function targetFiles(target: string, paths: readonly string[], run: GitRunOptions): Promise<Map<string, Set<string>>> {
  const objects = await readObjects(paths.map((path) => `${target}:${path}`), run);
  if (objects === null) throw new GitError(["cat-file", "--batch"], 1, "", "git gave no complete answer");
  const files = new Map<string, Set<string>>();
  for (const path of paths) {
    const body = objects.get(`${target}:${path}`)?.body;
    if (body != null) files.set(path, lineKeys(body.toString("utf8")));
  }
  return files;
}

/** The line keys of the target that contain one of the texts. A match of git is a part of a line, so the answer has more lines. */
async function linesElsewhere(trees: Trees, texts: readonly string[], run: GitRunOptions): Promise<Set<string>> {
  const args = ["grep", "--no-color", "-h", "-I", "-F", "-f", "-", trees.target, "--", ...trees.paths];
  const found = await gitTry(args, { ...run, input: `${[...new Set(texts)].join("\n")}\n` });
  // The exit code 1 is an answer: no file of the target has one of the lines
  if (!found.success && (found.exitCode !== 1 || found.stderr !== "" || found.aborted || found.error !== undefined)) throw new GitError(args, found.exitCode, "", found.stderr);
  return lineKeys(found.stdout);
}

/** This function compares one member with the join and with the target. */
async function examine(member: JoinMember, trees: Trees, run: GitRunOptions): Promise<JoinMemberCheck> {
  const { target, join, limits, paths } = trees;
  const head = await commitOf(member.head, run);
  const known = { name: member.name ?? member.head, head };
  const base = (await git(["merge-base", member.base === undefined ? target : await commitOf(member.base, run), head], run)).trim();
  if (base === head) {
    return { ...known, added: 0, missing: 0, share: 0, files: [], removals: [], holds: ["the base has the head of the member already, so git gives no own lines to compare: give the base from before the merge"] };
  }
  const ancestor = await gitTry(["merge-base", "--is-ancestor", head, join], run);
  if (ancestor.exitCode > 1) throw new GitError(["merge-base", "--is-ancestor", head, join], ancestor.exitCode, "", ancestor.stderr);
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
    // Only a commit with the head as an ancestor can take a line of the member out. A merge gives one patch for each parent
    const history = ["log", "-m", "-p", ...PATCH_OPTIONS, "--full-history", "--ancestry-path", "--topo-order", "--reverse", `--format=${COMMIT_MARK}%H %s`, `${head}..${join}`, "--", ...worst];
    if (worst.length > 0) removals = lineRemovals(await git(["--literal-pathspecs", "-c", "core.quotePath=false", ...history], run), missingLines, limits.removals);
  }
  return { ...known, ...content, removals, holds: [...(joined ? [] : [`the head ${head.slice(0, 10)} is no ancestor of the join ${join.slice(0, 10)}`]), ...contentHolds(content, removals, limits)] };
}

/** This function runs a step in a span. A failure gives the span the outcome `failed` and the class of the error, with no text of git. */
async function traced<T>(name: string, step: (span: Span) => Promise<T>): Promise<T> {
  return trace.getTracer(JOIN_CHECK_SCOPE).startActiveSpan(name, { kind: SpanKind.INTERNAL }, async (span) => {
    try {
      return await step(span);
    } catch (error) {
      span.setAttributes({ [JOIN_CHECK_ATTRIBUTES.outcome]: "failed", [JOIN_CHECK_ATTRIBUTES.errorType]: error instanceof Error ? error.name : "unknown" });
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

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
  return traced("git.join_check", async (span) => {
    const target = await commitOf(check.target, run);
    const top = { ...run, cwd: (await git(["rev-parse", "--show-cdup"], run)).trim() === "" ? run.cwd : (await git(["rev-parse", "--show-toplevel"], run)).trim() };
    const trees: Trees = {
      target,
      join: check.join === undefined ? target : await commitOf(check.join, run),
      limits: limitsOf(check.limits),
      paths: [".", ...(check.exclude ?? []).map((pattern) => `:(exclude,glob)${pattern}`)],
    };
    const examined = metrics.getMeter(JOIN_CHECK_SCOPE).createCounter(JOIN_CHECK_COUNTER, { unit: "{member}", description: "The members of joins that the check examined, by outcome" });
    const members: JoinMemberCheck[] = [];
    for (const member of check.members) {
      members.push(
        await traced("git.join_check.member", async (child) => {
          const answer = await examine(member, trees, top);
          const outcome = outcomeOf(answer.holds.length);
          child.setAttributes({ [JOIN_CHECK_ATTRIBUTES.outcome]: outcome, [JOIN_CHECK_ATTRIBUTES.added]: answer.added, [JOIN_CHECK_ATTRIBUTES.missing]: answer.missing });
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
