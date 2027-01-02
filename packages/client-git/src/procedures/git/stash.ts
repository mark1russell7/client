/**
 * git.stash.* procedures
 *
 * Stash operations for saving and restoring work in progress.
 * Includes export/import for snapshot storage.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gitArg } from "./args.js";
import { currentBranch, headHash } from "./refs.js";
import { git, GitError, gitTry, type GitContext, type GitRunOptions } from "./run.js";
import type {
  GitStashListInput,
  GitStashListOutput,
  GitStashPushInput,
  GitStashPushOutput,
  GitStashPopInput,
  GitStashPopOutput,
  GitStashApplyInput,
  GitStashApplyOutput,
  GitStashDropInput,
  GitStashDropOutput,
  GitStashExportInput,
  GitStashExportOutput,
  GitStashImportInput,
  GitStashImportOutput,
  GitStashEntry,
} from "../../types.js";

/**
 * True when git stopped on a merge conflict. Git writes "CONFLICT (content): ..." to stdout,
 * so the message alone (which has stderr) does not show it. (Before, the procedures examined
 * only the message, and never reported a conflict.)
 */
function isConflict(error: unknown): boolean {
  return error instanceof GitError && /conflict/i.test(`${error.stdout}\n${error.stderr}`);
}

/** The message of a git failure. An abort is not a git failure: it throws again. */
function failure(error: unknown): string {
  if (!(error instanceof GitError)) throw error;
  return error.message;
}

function stashRef(index: number | undefined): string {
  return index !== undefined ? `stash@{${index}}` : "stash@{0}";
}

/**
 * List all stashes
 */
export async function gitStashList(input: GitStashListInput, ctx: GitContext = {}): Promise<GitStashListOutput> {
  const cwd = input.cwd || process.cwd();

  let output: string;
  try {
    // Get stash list with format: stash@{n}: WIP on branch: message
    output = await git(["stash", "list", "--format=%H%x00%gd%x00%gs"], { cwd, signal: ctx.signal });
  } catch (error) {
    // No stashes or not a git repo
    failure(error);
    return { stashes: [], count: 0 };
  }

  const stashes: GitStashEntry[] = [];
  for (const line of output.split("\n").filter(Boolean)) {
    const parts = line.split("\0");
    const hash = parts[0] || "";
    const ref = parts[1] || "";
    const message = parts[2] || "";
    // Extract index from stash@{n}
    const indexMatch = ref.match(/stash@\{(\d+)\}/);
    const index = indexMatch && indexMatch[1] ? parseInt(indexMatch[1], 10) : 0;

    stashes.push({
      index,
      ref,
      hash,
      message,
    });
  }

  return { stashes, count: stashes.length };
}

/** This function gives the hash of the newest stash, or "" when the repository has none. */
async function newestStash(run: GitRunOptions): Promise<string> {
  return (await gitTry(["rev-parse", "--verify", "--quiet", "refs/stash"], { ...run, isAnswer: ({ exitCode }) => exitCode === 1 })).stdout.trim();
}

/**
 * Push changes to stash
 */
export async function gitStashPush(input: GitStashPushInput, ctx: GitContext = {}): Promise<GitStashPushOutput> {
  const cwd = input.cwd || process.cwd();
  const run = { cwd, signal: ctx.signal };

  const args: string[] = ["stash", "push"];

  if (input.message) {
    args.push("-m", input.message);
  }

  if (input.includeUntracked) {
    args.push("--include-untracked");
  }

  if (input.keepIndex) {
    args.push("--keep-index");
  }

  if (input.paths && input.paths.length > 0) {
    args.push("--");
    args.push(...input.paths);
  }

  try {
    const before = await newestStash(run);
    await git(args, run);

    // With no change, git makes no stash and ends with the exit code 0. The ref tells it, and no words of git
    if ((await newestStash(run)) === before) {
      return { stashed: false, message: "No local changes to save" };
    }

    // Get the ref of the new stash
    const refOutput = (await git(["stash", "list", "-1", "--format=%gd"], run)).trim();

    return {
      stashed: true,
      ref: refOutput || "stash@{0}",
      message: input.message || "WIP",
    };
  } catch (error) {
    return { stashed: false, message: failure(error) || "Failed to stash" };
  }
}

/**
 * Pop stash (apply and remove)
 */
export async function gitStashPop(input: GitStashPopInput, ctx: GitContext = {}): Promise<GitStashPopOutput> {
  const cwd = input.cwd || process.cwd();
  const ref = stashRef(input.index);

  try {
    await git(["stash", "pop", gitArg("ref", ref)], { cwd, signal: ctx.signal });
    return { applied: true, ref, dropped: true };
  } catch (error) {
    // Check if it's a conflict
    if (isConflict(error)) {
      return { applied: false, ref, dropped: false, conflict: true };
    }
    failure(error);
    return { applied: false, ref, dropped: false };
  }
}

/**
 * Apply stash without removing
 */
export async function gitStashApply(input: GitStashApplyInput, ctx: GitContext = {}): Promise<GitStashApplyOutput> {
  const cwd = input.cwd || process.cwd();
  const ref = stashRef(input.index);

  try {
    await git(["stash", "apply", gitArg("ref", ref)], { cwd, signal: ctx.signal });
    return { applied: true, ref };
  } catch (error) {
    if (isConflict(error)) {
      return { applied: false, ref, conflict: true };
    }
    failure(error);
    return { applied: false, ref };
  }
}

/**
 * Drop a stash
 */
export async function gitStashDrop(input: GitStashDropInput, ctx: GitContext = {}): Promise<GitStashDropOutput> {
  const cwd = input.cwd || process.cwd();
  const ref = stashRef(input.index);

  try {
    await git(["stash", "drop", gitArg("ref", ref)], { cwd, signal: ctx.signal });
    return { dropped: true, ref };
  } catch (error) {
    failure(error);
    return { dropped: false, ref };
  }
}

/** The options of the patch of a stash. The plumbing command reads no colors and prefixes of the user, and it starts no program for a diff. */
const PATCH = ["diff-tree", "-p", "--binary", "--full-index", "--no-ext-diff", "--no-textconv", "--no-renames"];

/** This function gives the bytes of a patch as a text, or undefined when they are not UTF-8. */
function asText(bytes: Buffer): string | undefined {
  const text = bytes.toString("utf8");
  return Buffer.from(text, "utf8").equals(bytes) ? text : undefined;
}

/**
 * Export a stash as a patch (for snapshot storage)
 */
export async function gitStashExport(input: GitStashExportInput, ctx: GitContext = {}): Promise<GitStashExportOutput> {
  const cwd = input.cwd || process.cwd();
  const run = { cwd, signal: ctx.signal };
  const ref = stashRef(input.index);
  // One character of latin1 is one byte
  const patchOf = async (args: readonly string[]) => Buffer.from(await git([...PATCH, ...args], { ...run, encoding: "latin1" }), "latin1");

  try {
    // One read gives the hash and the message. A stash of another process then does not move the index
    const [hash = "", message = ""] = (await git(["stash", "list", "-1", "--format=%H%x00%gs", ref], run)).trim().split("\0");
    if (hash === "") throw new GitError(["stash", "list"], 1, "", "the repository has no stash");

    const patch = await patchOf([`${hash}^1`, hash]);
    // The third parent is a commit with only the untracked files. A stash without them has two parents
    const parents = (await git(["rev-parse", `${hash}^@`], run)).split("\n").filter(Boolean);
    const untracked = parents[2] === undefined ? Buffer.alloc(0) : await patchOf(["--root", "--no-commit-id", parents[2]]);

    const texts = [asText(patch), asText(untracked)];
    const [patchText, untrackedText] = texts.includes(undefined) ? [patch.toString("base64"), untracked.toString("base64")] : texts;
    return {
      ref,
      hash,
      message,
      patch: patchText ?? "",
      hasUntracked: untracked.length > 0,
      untrackedPatch: untrackedText || undefined,
      ...(texts.includes(undefined) ? { encoding: "base64" as const } : {}),
    };
  } catch (error) {
    throw new Error(`Failed to export stash ${ref}: ${failure(error)}`);
  }
}

/** The message of a stash has the branch first. This function adds it to a message that does not have it. */
async function stashMessage(message: string, run: GitRunOptions): Promise<string> {
  if (/^(?:On|WIP on) [^:]+: /.test(message)) return message;
  const branch = await currentBranch(run);
  return `On ${branch === "HEAD" ? "(no branch)" : branch}: ${message}`;
}

/**
 * Import a stash from a patch (for snapshot restore). The function makes the commits of the stash with a temporary index. Thus
 * it does not read or change the working tree and the index, and a patch that does not apply changes nothing. The new stash
 * has all the changes as changes of the working tree: a patch does not tell which of them were staged.
 */
export async function gitStashImport(input: GitStashImportInput, ctx: GitContext = {}): Promise<GitStashImportOutput> {
  const start = { cwd: input.cwd || process.cwd(), signal: ctx.signal };
  const encoding = input.encoding ?? "utf8";
  const untracked = Buffer.from(input.untrackedPatch ?? "", encoding);
  if (input.hasUntracked === true && untracked.length === 0) {
    return { imported: false, error: "The stash has untracked files, and the input has no untrackedPatch with their content" };
  }
  // An export of an old version has the names of the files in this field, with no content
  if (untracked.length > 0 && !untracked.subarray(0, 11).equals(Buffer.from("diff --git "))) {
    return { imported: false, error: "The field untrackedPatch is not a patch. An old version of git.stash.export gave only the names of the untracked files, so their content is not in the export" };
  }

  const folder = await mkdtemp(join(tmpdir(), "procedures-git-stash-"));
  try {
    const head = await headHash(start);
    // In a subfolder, git apply ignores each file outside of it with no error
    const run = { ...start, cwd: resolve(start.cwd, (await git(["rev-parse", "--show-cdup"], start)).trim()) };

    /** This function gives the tree of a base (or of no file) with a patch on it. */
    const treeWith = async (name: string, base: string, patch: Buffer): Promise<string> => {
      const temporary = { ...run, env: { GIT_INDEX_FILE: join(folder, `${name}.index`) } };
      await git(["read-tree", base], temporary);
      if (patch.length > 0) {
        const file = join(folder, `${name}.patch`);
        await writeFile(file, patch);
        // The patch keeps its bytes, also when the configuration repairs white space
        await git(["apply", "--cached", "--3way", "--whitespace=nowarn", "--no-ignore-whitespace", file], temporary);
      }
      return (await git(["write-tree"], temporary)).trim();
    };
    const commit = async (tree: string, parents: readonly string[], message: string): Promise<string> =>
      (await git(["commit-tree", tree, ...parents.flatMap((parent) => ["-p", parent]), "-m", message], run)).trim();

    const tree = await treeWith("tracked", head, Buffer.from(input.patch, encoding));
    const headTree = (await git(["rev-parse", "--verify", `${head}^{tree}`], run)).trim();
    if (tree === headTree && untracked.length === 0) return { imported: false, error: "The patch has no change, so there is nothing to stash" };

    const message = await stashMessage(input.message || "Imported stash", run);
    // A stash is a commit with the parents HEAD, the index and, for untracked files, a commit with only these files
    const parents = [head, await commit(headTree, [head], `index ${message}`)];
    if (untracked.length > 0) parents.push(await commit(await treeWith("untracked", "--empty", untracked), [], `untracked files ${message}`));
    await git(["stash", "store", "-m", message, await commit(tree, parents, message)], run);
    return { imported: true, ref: "stash@{0}" };
  } catch (error) {
    return { imported: false, error: failure(error) || "Failed to import stash" };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
