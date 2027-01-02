/**
 * `@procedures/git/work-files`: the base of a work file, which is the blob of the commit from which the work file comes.
 *
 * - A tool writes a file of a checkout, and commits it some time later. In that time, another commit can move the branch to a
 *   commit that changes the same file. The work file then stays, because it has an uncommitted change. So it is older than `HEAD`.
 * - A commit of such a file as it is takes the other change back.
 * - Thus the tool records the base of each file at its write (`headBlobs`). Before the commit, `workOntoHead` compares the
 *   base with the blob of `HEAD`. When they differ, it merges three texts: the base, `HEAD` and the work file.
 * - A conflict gives no commit. `setAside` then copies the work file to an archive and gives the file the text of `HEAD`.
 * - A symbolic link is a link: no function writes the file that it names. A file behind a linked folder is a conflict.
 * - The line ends and the filters of `.gitattributes` and `core.autocrlf` are no change of a work file.
 * - Each text is complete before the first write. After a failure of a write, the function puts the written files back.
 *
 * Each function here is synchronous, so no write of this process comes between a read and a write of a work file. The caller
 * holds a lock (`@procedures/shell/lock`), so no other process moves `HEAD`. This entry point registers no procedures: a
 * blocked thread stops all the other calls of a host. The procedures `git.objects.read` and `git.mergeFile` do not block.
 */

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { readObjectsSync, type GitObject } from "./objects.js";
import { isConflict, mergeFileArgs, mergeFileOutcome } from "./procedures/git/mergeFile.js";
import { GitError } from "./procedures/git/run.js";
import { runGitSync, type GitSyncRunner } from "./sync.js";
import { blobId, cleanIds, filteredBlob, headModes } from "./work-tree/blobs.js";
import { putEntry, readEntry, sameEntry, type WorkEntry } from "./work-tree/entries.js";
import { writeAll, type WorkWrite } from "./work-tree/write-all.js";

export { WorkFilesError } from "./work-tree/write-all.js";
export { GitError } from "./procedures/git/run.js";
export { runGitSync, type GitSyncResult, type GitSyncRunner } from "./sync.js";

/** The name of the tracer of the work files */
export const WORK_FILES_SCOPE = "@procedures/git/work-files";

/** The names of the attributes of the spans of `workOntoHead` and `setAside`. A span has the counts, and it has no path. */
export const WORK_FILES_ATTRIBUTES = {
  /** The count of the files with a new text */
  merged: "procedure.git.work_files.merged",
  /** The count of the files with a conflict */
  conflicts: "procedure.git.work_files.conflicts",
  /** The count of the files that `setAside` copied to the archive */
  copied: "procedure.git.work_files.copied",
  /** The class of the failure: `conflict`, `git` for a failure of git, or `files` for a file that the function cannot read or write */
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
  const objects = readObjectsSync(root, ["HEAD", ...paths.map((path) => `HEAD:${path}`)], run);
  if (objects === null || objects.get("HEAD")?.type !== "commit") return null;
  return new Map(paths.map((path) => [path, objects.get(`HEAD:${path}`)?.oid ?? null]));
}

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

/** One work file with its state at `HEAD`, before the merge. */
interface Divergence {
  readonly path: string;
  readonly work: WorkEntry | null;
  /** The blob id of the work file as its bytes are, or null for no file */
  readonly raw: string | null;
  /** The blob id that `git add` gives the work file, or null for no file */
  readonly clean: string | null;
  /** The blob id, the bytes and the mode at `HEAD`. Null is no file */
  readonly head: { readonly oid: string; readonly body: Buffer; readonly mode: string } | null;
}

/** The mode of a symbolic link in a tree of git */
const LINK_MODE = "120000";

/** This function gives the entry of `HEAD` for the work tree. A work file with a filter, for example CRLF line ends, gets the text with the filter. */
function headEntry(root: string, item: Divergence, run: GitSyncRunner): WorkEntry | null {
  const { head, path } = item;
  if (head === null) return null;
  if (head.mode === LINK_MODE) return { kind: "link", bytes: head.body };
  const filtered = item.raw === null || item.raw !== item.clean;
  return { kind: "file", bytes: filtered ? filteredBlob(root, path, head.oid, run) : head.body, executable: head.mode === "100755" };
}

/** This function tells if the work file is the blob `oid`: as it is, or after the filters of git. */
const isBlob = (item: Divergence, oid: string | null): boolean => (item.work === null || oid === null ? item.work === null && oid === null : item.raw === oid || item.clean === oid);

/** This function tells if the work file has the text and the kind of `HEAD`. */
function isHead(item: Divergence): boolean {
  if (!isBlob(item, item.head?.oid ?? null)) return false;
  // Windows can have a plain file in the place of a link
  return item.work === null || process.platform === "win32" || (item.work.kind === "link") === (item.head?.mode === LINK_MODE);
}

/** This function reads some work files and their blobs at `HEAD`. A path that is not a file in one of the two goes to `blocked`. */
function readDivergences(root: string, paths: readonly string[], objects: ReadonlyMap<string, GitObject>, run: GitSyncRunner): { items: Divergence[]; blocked: string[] } {
  const blocked: string[] = [];
  const modes = headModes(root, paths.filter((path) => objects.get(`HEAD:${path}`)?.type === "blob"), run);
  const read: (Omit<Divergence, "clean"> & { readonly known: boolean })[] = [];
  for (const path of paths) {
    const object = objects.get(`HEAD:${path}`);
    const work = readEntry(root, path);
    // A folder, a submodule, or a name that git cannot read in a list
    if (work === undefined || object === undefined || (object.type !== "missing" && object.type !== "blob")) {
      blocked.push(path);
      continue;
    }
    const head = object.oid === null || object.body === null ? null : { oid: object.oid, body: object.body, mode: modes.get(path) ?? "100644" };
    const raw = work === null ? null : blobId(work.bytes, head?.oid.length === 64);
    read.push({ path, work, head, raw, known: work?.kind !== "file" || raw === head?.oid });
  }
  const ids = cleanIds(root, read.filter((item) => !item.known).map((item) => item.path), run);
  return { items: read.map(({ known: _, ...item }) => ({ ...item, clean: ids.get(item.path) ?? item.raw })), blocked };
}

/** Git reads this count of bytes to find a NUL. A text with a NUL there is binary, and `git merge-file` refuses it. */
const BINARY_HEAD = 8000;
const isBinary = (bytes: Buffer): boolean => bytes.subarray(0, BINARY_HEAD).includes(0);

/** The merge of one work file. It gives the new entry, null for a file that goes, or undefined for a conflict. */
function mergeWork(root: string, gitDir: string, item: Divergence, baseOid: string | null, base: Buffer | null | undefined, rules: WorkMergeRules, run: GitSyncRunner): WorkEntry | null | undefined {
  const { path, work } = item;
  // The work file has no change of its own.
  if (isBlob(item, baseOid)) return headEntry(root, item, run);
  // A base that git does not have gives no merge, so it is a conflict.
  if (work === null || item.head === null || base === undefined || (base === null && baseOid !== null)) return undefined;
  const head = headEntry(root, item, run);
  // A link has no lines
  if (head === null || head.kind === "link" || work.kind === "link") return undefined;
  const side = rules.choose?.(path, work.bytes.toString("utf8"), head.bytes.toString("utf8"));
  if (side !== undefined) return side === "head" ? head : work;
  const baseText = base === null || baseOid === null ? Buffer.alloc(0) : item.raw === item.clean ? base : filteredBlob(root, path, baseOid, run);
  if ([work.bytes, baseText, head.bytes].some(isBinary)) return undefined;
  const merged = mergeTextsSync(gitDir, work.bytes, baseText, head.bytes, rules.union?.(path) ?? false, run);
  // A merge of lines can give a JSON text that does not parse, for example with no comma between two new fields.
  return merged === undefined || (path.endsWith(".json") && !isJson(merged)) ? undefined : { kind: "file", bytes: merged };
}

/** The result of `workOntoHead`: the paths that got the change of `HEAD`, and the paths with a conflict. */
export interface OntoHead {
  readonly merged: readonly string[];
  readonly conflicts: readonly string[];
}

/** This function does some work in a span. A failure is an error of the span with no message, because the text of an error can hold a path. */
function inSpan<T>(name: string, work: (span: Span) => T): T {
  return trace.getTracer(WORK_FILES_SCOPE).startActiveSpan(name, { kind: SpanKind.INTERNAL }, (span) => {
    try {
      return work(span);
    } catch (error) {
      span.setAttribute(WORK_FILES_ATTRIBUTES.errorType, error instanceof GitError ? "git" : "files");
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/**
 * This function puts the change of each work file on the blob of `HEAD`, when that blob is not the base of the file. Only the paths
 * of `bases` have this check. The base of a merged file is then the blob of `HEAD`. A file with a conflict does not change,
 * and its base stays. A binary file and a symbolic link with changes on both sides are a conflict, and so is a file that
 * another process writes during the call.
 *
 * The function throws a `GitError` when git fails, and the error of the file system when a file cannot change. Then it changes
 * no file and no base. A `WorkFilesError` names the files that it could not put back.
 */
export function workOntoHead(root: string, gitDir: string, paths: readonly string[], bases: WorkBases, rules: WorkMergeRules = {}, run: GitSyncRunner = runGitSync): OntoHead {
  const tracked = [...new Set(paths)].filter((path) => bases.has(path));
  if (tracked.length === 0) return { merged: [], conflicts: [] };
  return inSpan("git.work_files.onto_head", (span) => {
    const result = putOntoHead(root, gitDir, tracked, bases, rules, run);
    span.setAttribute(WORK_FILES_ATTRIBUTES.merged, result.merged.length);
    span.setAttribute(WORK_FILES_ATTRIBUTES.conflicts, result.conflicts.length);
    if (result.conflicts.length > 0) span.setAttribute(WORK_FILES_ATTRIBUTES.errorType, "conflict");
    return result;
  });
}

function putOntoHead(root: string, gitDir: string, tracked: readonly string[], bases: WorkBases, rules: WorkMergeRules, run: GitSyncRunner): OntoHead {
  const names = tracked.flatMap((path) => [`HEAD:${path}`, ...(bases.get(path) ? [bases.get(path) ?? ""] : [])]);
  const objects = readObjectsSync(root, names, run);
  if (objects === null) throw new GitError(["cat-file", "--batch"], 1, "", "git gave no complete answer, so the base of a work file has no check");
  const moved = tracked.filter((path) => objects.get(`HEAD:${path}`)?.oid !== (bases.get(path) ?? null));
  const { items, blocked } = readDivergences(root, moved, objects, run);
  const conflicts = new Set(blocked);
  const writes: WorkWrite[] = [];
  const merged = new Set<string>();
  for (const item of items) {
    if (isHead(item)) continue;
    const baseOid = bases.get(item.path) ?? null;
    const next = mergeWork(root, gitDir, item, baseOid, baseOid === null ? null : objects.get(baseOid)?.body, rules, run);
    if (next === undefined) {
      conflicts.add(item.path);
      continue;
    }
    merged.add(item.path);
    if (!sameEntry(next, item.work)) writes.push({ path: item.path, before: item.work, after: next });
  }
  // All the texts are ready. A file that changed after its read keeps its new text
  for (const path of writeAll(root, writes, "skip")) {
    conflicts.add(path);
    merged.delete(path);
  }
  for (const item of items) if (!conflicts.has(item.path)) bases.set(item.path, item.head?.oid ?? null);
  return { merged: [...merged], conflicts: tracked.filter((path) => conflicts.has(path)) };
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
 * The copy of a symbolic link is a link.
 *
 * All the copies are ready before the first work file changes. The function throws when git fails, when a path is a folder or
 * is behind a linked folder, and when a file cannot change. Then each work file is as before. A `WorkFilesError` names the
 * files that it could not put back.
 */
export function setAside(root: string, paths: readonly string[], archive: string, now: Date = new Date(), run: GitSyncRunner = runGitSync): SetAside[] {
  return inSpan("git.work_files.set_aside", (span) => {
    const unique = [...new Set(paths)];
    const objects = readObjectsSync(root, unique.map((path) => `HEAD:${path}`), run);
    if (objects === null) throw new GitError(["cat-file", "--batch"], 1, "", "git gave no complete answer, so no work file goes to the archive");
    const { items, blocked } = readDivergences(root, unique, objects, run);
    if (blocked.length > 0) throw new Error(`No work file goes to the archive, because these paths are not files of the work tree: ${blocked.join(", ")}`);
    const changed = items.filter((item) => !isHead(item));
    const writes = changed.map((item): WorkWrite => ({ path: item.path, before: item.work, after: headEntry(root, item, run) }));
    const copies: SetAside[] = [];
    for (const { path, work } of changed) {
      if (work === null) continue;
      const copy = join(archive, now.toISOString().replace(/:/g, "-"), ...path.split("/"));
      putEntry(resolve(copy), work);
      copies.push({ path, copy });
    }
    writeAll(root, writes, "throw");
    span.setAttribute(WORK_FILES_ATTRIBUTES.copied, copies.length);
    return copies;
  });
}
