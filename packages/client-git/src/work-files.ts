/**
 * `@procedures/git/work-files`: the base of a work file, which is the blob of the commit from which the work file comes.
 *
 * - A tool writes a file of a checkout, and commits it some time later. In that time, another commit can move the branch to a
 *   commit that changes the same file. The work file then stays, because it has an uncommitted change. So it is older than `HEAD`.
 * - A commit of such a file as it is takes the other change back.
 * - Thus the tool records the base of each file at its write (`headBlobs`). Before the commit, `workOntoHead` compares the
 *   base with the blob of `HEAD`. When they differ, it merges three texts: the base, `HEAD` and the work file.
 * - A conflict gives no commit. `setAside` then copies the work file to an archive and gives the file the text of `HEAD`.
 *
 * Each function here is synchronous, so no write of this process comes between a read and a write of a work file. The caller
 * holds a lock (`@procedures/shell/lock`), so no other process moves `HEAD`. This entry point registers no procedures: a
 * blocked thread stops all the other calls of a host. The procedures `git.objects.read` and `git.mergeFile` do not block.
 */

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isInside } from "@mark1russell7/files";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { writeFileAtomicSync } from "@procedures/fs/files";
import { readObjectsOrThrowSync, type GitObject } from "./objects.js";
import { isConflict, mergeFileArgs, mergeFileOutcome } from "./procedures/git/mergeFile.js";
import { GitError } from "./procedures/git/run.js";
import { startStep } from "./step-duration.js";
import { runGitSync, type GitSyncRunner } from "./sync.js";

export { GitError } from "./procedures/git/run.js";
export { runGitSync, type GitSyncResult, type GitSyncRunner } from "./sync.js";

/** The name of the tracer of the work files */
export const WORK_FILES_SCOPE = "@procedures/git/work-files";

/** The names of the attributes of the span of `workOntoHead`. A span has the counts, and it has no path. */
export const WORK_FILES_ATTRIBUTES = {
  /** The count of the files with a new text */
  merged: "procedure.git.work_files.merged",
  /** The count of the files with a conflict */
  conflicts: "procedure.git.work_files.conflicts",
  /** The class of the failure: `conflict` or `git` */
  errorType: "error.type",
} as const;

/**
 * The bases of some work files: the path relative to the root, with `/`, and the blob id of its base. Null tells that the file was
 * in no commit. A commit changes the map: after it, the base of each file is the blob from which the work file comes.
 */
export type WorkBases = Map<string, string | null>;

/** The rules of the merge of the work files, for the files that a merge of lines does not fit. */
export interface WorkMergeRules {
  /**
   * The rule that chooses one whole side of a file, for example for a record that each write holds whole. It gives
   * `work`, `head`, or undefined for a merge of lines.
   */
  readonly choose?: ((path: string, work: string, head: string) => "work" | "head" | undefined) | undefined;
  /**
   * The rule that tells if a merge keeps the lines of both sides, as `merge=union` of `.gitattributes` does.
   * `git merge-file` reads no attributes, so the caller names these paths.
   */
  readonly union?: ((path: string) => boolean) | undefined;
}

/** This function gives the blob of each path at `HEAD`, or null for a path that `HEAD` does not have. It gives null when git cannot tell. */
export function headBlobs(root: string, paths: readonly string[], run: GitSyncRunner = runGitSync): WorkBases | null {
  let objects: Map<string, GitObject>;
  try {
    objects = readObjectsOrThrowSync(root, ["HEAD", ...paths.map((path) => `HEAD:${path}`)], run);
  } catch (error) {
    if (error instanceof GitError) return null;
    throw error;
  }
  if (objects.get("HEAD")?.type !== "commit") return null;
  return new Map(paths.map((path) => [path, objects.get(`HEAD:${path}`)?.oid ?? null]));
}

const same = (a: Buffer | null, b: Buffer | null): boolean => (a === null || b === null ? a === b : a.equals(b));

const readWork = (file: string): Buffer | null => {
  try {
    return readFileSync(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
};

/**
 * This function merges three texts with `git merge-file` and blocks until git ends. It gives undefined for a conflict. With
 * `union`, it keeps the lines of both sides. The texts go to a temporary folder in `folder`, for example the git folder.
 */
export function mergeTextsSync(folder: string, work: Buffer, base: Buffer, head: Buffer, union = false, run: GitSyncRunner = runGitSync): Buffer | undefined {
  const dir = mkdtempSync(join(folder, "git-merge-"));
  try {
    writeFileSync(join(dir, "work"), work);
    writeFileSync(join(dir, "base"), base);
    writeFileSync(join(dir, "head"), head);
    const args = mergeFileArgs(["work", "base", "head"], union);
    const result = run(dir, args, undefined, isConflict);
    if (mergeFileOutcome(result.exitCode) === "merged") return result.stdout;
    if (mergeFileOutcome(result.exitCode) === "conflict") return undefined;
    throw new GitError(args, result.exitCode ?? 1, "", result.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const isJson = (bytes: Buffer): boolean => {
  try {
    JSON.parse(bytes.toString("utf8"));
    return true;
  } catch {
    return false;
  }
};

/** This function gives the file of each path, and refuses a path that is not in the root. It reads no file. */
function filesIn(root: string, paths: readonly string[]): Map<string, string> {
  const files = new Map<string, string>();
  for (const path of paths) {
    const file = resolve(root, path);
    if (file === resolve(root) || !isInside(root, file)) throw new Error(`This path is not a file in the root of the work files: ${JSON.stringify(path)}`);
    files.set(path, file);
  }
  return files;
}

/** The merge of one work file. It gives the new bytes, null for a file that goes, or undefined for a conflict. */
function mergeWork(gitDir: string, path: string, work: Buffer | null, base: Buffer | null, head: Buffer | null, rules: WorkMergeRules, run: GitSyncRunner): Buffer | null | undefined {
  // The work file has no change of its own.
  if (same(work, base)) return head;
  if (work === null || head === null) return undefined;
  const side = rules.choose?.(path, work.toString("utf8"), head.toString("utf8"));
  if (side !== undefined) return side === "head" ? head : work;
  const merged = mergeTextsSync(gitDir, work, base ?? Buffer.alloc(0), head, rules.union?.(path) ?? false, run);
  // A merge of lines can give a JSON text that does not parse, for example with no comma between two new fields. A file with
  // comments does not parse on its two sides, so there the merge breaks nothing.
  return merged !== undefined && path.endsWith(".json") && !isJson(merged) && isJson(work) && isJson(head) ? undefined : merged;
}

/** The result of `workOntoHead`: the paths that got the change of `HEAD`, and the paths with a conflict. */
export interface OntoHead {
  readonly merged: readonly string[];
  readonly conflicts: readonly string[];
}

/**
 * This function puts the change of each work file on the blob of `HEAD`, when that blob is not the base of the file. Only the paths
 * of `bases` have this check. The base of a merged file is then the blob of `HEAD`. A file with a conflict does not change,
 * and its base stays. The function throws a `GitError` when git fails. Then no file that it did not name is changed.
 */
export function workOntoHead(root: string, gitDir: string, paths: readonly string[], bases: WorkBases, rules: WorkMergeRules = {}, run: GitSyncRunner = runGitSync): OntoHead {
  const tracked = [...new Set(paths)].filter((path) => bases.has(path));
  if (tracked.length === 0) return { merged: [], conflicts: [] };
  const timer = startStep("git.work_files.onto_head");
  return trace.getTracer(WORK_FILES_SCOPE).startActiveSpan("git.work_files.onto_head", { kind: SpanKind.INTERNAL }, (span) => {
    try {
      const result = putOntoHead(root, gitDir, tracked, bases, rules, run);
      span.setAttribute(WORK_FILES_ATTRIBUTES.merged, result.merged.length);
      span.setAttribute(WORK_FILES_ATTRIBUTES.conflicts, result.conflicts.length);
      if (result.conflicts.length > 0) span.setAttribute(WORK_FILES_ATTRIBUTES.errorType, "conflict");
      timer.end(result.conflicts.length > 0 ? "conflict" : "merged");
      return result;
    } catch (error) {
      // The status has no message: the text of the error can hold a path
      span.setAttribute(WORK_FILES_ATTRIBUTES.errorType, "git");
      span.setStatus({ code: SpanStatusCode.ERROR });
      timer.fail(error);
      throw error;
    } finally {
      span.end();
    }
  });
}

function putOntoHead(root: string, gitDir: string, tracked: readonly string[], bases: WorkBases, rules: WorkMergeRules, run: GitSyncRunner): OntoHead {
  const merged: string[] = [];
  const conflicts: string[] = [];
  const names = tracked.flatMap((path) => [`HEAD:${path}`, ...(bases.get(path) ? [bases.get(path) ?? ""] : [])]);
  const files = filesIn(root, tracked);
  const objects = readObjectsOrThrowSync(root, names, run);
  for (const path of tracked) {
    const head = objects.get(`HEAD:${path}`);
    const base = bases.get(path) ?? null;
    if (!head || head.oid === base) continue;
    if (head.type !== "blob" && head.type !== "missing") {
      // HEAD has a folder at this path
      conflicts.push(path);
      continue;
    }
    const file = files.get(path) as string;
    const work = readWork(file);
    if (!same(work, head.body)) {
      const baseBody = base === null ? null : objects.get(base)?.body;
      // A base that git does not have gives no merge, so it is a conflict.
      const next = baseBody === undefined || (base !== null && baseBody === null) ? undefined : mergeWork(gitDir, path, work, baseBody, head.body, rules, run);
      if (next === undefined) {
        conflicts.push(path);
        continue;
      }
      if (next === null) rmSync(file, { force: true });
      else if (!same(next, work)) writeFileAtomicSync(file, next);
      merged.push(path);
    }
    bases.set(path, head.oid);
  }
  return { merged, conflicts };
}

/** One work file that `setAside` copied. */
export interface SetAside {
  readonly path: string;
  /** The archive copy of the work file. */
  readonly copy: string;
}

/**
 * This function copies each work file to `<archive>/<time>/<path>` and then gives the file the text of `HEAD`. Thus the change
 * stays in the archive, and no later commit can put the old file over `HEAD`. A work file with the text of `HEAD` gets no copy.
 * A copy replaces no copy: the second one with the same time gets a number at the end of its name. The function changes no file
 * when a path is not in the root, or when `HEAD` has a folder at a path.
 */
export function setAside(root: string, paths: readonly string[], archive: string, now: Date = new Date(), run: GitSyncRunner = runGitSync): SetAside[] {
  const timer = startStep("git.work_files.set_aside");
  try {
    const copies = putAside(root, paths, archive, now, run);
    timer.end("done");
    return copies;
  } catch (error) {
    timer.fail(error);
    throw error;
  }
}

/** This function writes a new file. When the name is taken, it puts a number after the name, and it gives the name. */
function writeNew(path: string, bytes: Buffer): string {
  for (let n = 1; ; n += 1) {
    const name = n === 1 ? path : `${path}.${n}`;
    try {
      writeFileSync(name, bytes, { flag: "wx" });
      return name;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

function putAside(root: string, paths: readonly string[], archive: string, now: Date, run: GitSyncRunner): SetAside[] {
  const files = filesIn(root, paths);
  const objects = readObjectsOrThrowSync(root, paths.map((path) => `HEAD:${path}`), run);
  const folder = paths.find((path) => !["blob", "missing"].includes(objects.get(`HEAD:${path}`)?.type ?? ""));
  if (folder !== undefined) throw new Error(`HEAD has no file at this path, so no work file goes to the archive: ${JSON.stringify(folder)}`);
  const copies: SetAside[] = [];
  for (const path of paths) {
    const file = files.get(path) as string;
    const work = readWork(file);
    const head = objects.get(`HEAD:${path}`)?.body ?? null;
    if (same(work, head)) continue;
    if (work !== null) {
      const copy = join(archive, now.toISOString().replace(/:/g, "-"), ...path.split("/"));
      mkdirSync(dirname(copy), { recursive: true });
      copies.push({ path, copy: writeNew(copy, work) });
    }
    if (head === null) rmSync(file, { force: true });
    else writeFileAtomicSync(file, head);
  }
  return copies;
}
