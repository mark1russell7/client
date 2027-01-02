/**
 * git.tree.write procedure
 *
 * Write a tree object from a base tree and a list of changed files. The procedure uses a temporary index, so it does not
 * read or change the working tree, the index of the repository or a ref. A host makes a commit of exactly these files with
 * `git.tree.commit` and `git.ref.update`, also when other work is staged.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gitArg } from "../args.js";
import { git, zFields, type GitContext, type GitRunOptions } from "../run.js";
import type { GitTreeEntry, GitTreeWriteInput, GitTreeWriteOutput } from "../../../types.js";

/** The mode of an entry with no mode: a file that is no program. */
const FILE_MODE = "100644";

/** This function refuses an entry that git would read as two entries, or that gives no answer or two answers for a file. */
function checkEntry(entry: GitTreeEntry): void {
  const given = [entry.content !== undefined, entry.hash !== undefined, entry.remove === true].filter(Boolean).length;
  if (given !== 1) throw new Error(`git.tree.write: the entry ${entry.path} needs exactly one of content, hash and remove`);
  if (entry.path.includes("\0")) throw new Error("git.tree.write: the path of an entry has no NUL character");
  // An empty part is a path that starts or ends with "/", or an empty path
  if (entry.path.split("/").some((part) => part === "" || part === "." || part === "..")) {
    throw new Error(`git.tree.write: the path of an entry is a file below the top of the repository: ${entry.path}`);
  }
}

/** The most paths in one command line of git. */
const PATHS_MAX = 500;

/**
 * This function gives the removed paths that the base tree does not have. It refuses a folder: the index holds only files, so
 * a removal of a folder changes nothing and looks like a success.
 */
async function missingOf(baseTree: string, removed: readonly string[], run: GitRunOptions): Promise<string[]> {
  const files = new Set<string>();
  const folders = new Set<string>();
  for (let at = 0; at < removed.length; at += PATHS_MAX) {
    const args = ["ls-tree", "-z", "--full-tree", baseTree, "--", ...removed.slice(at, at + PATHS_MAX)];
    // A path is no pattern. Git gives one line for each path that it finds: "<mode> <type> <hash>", a tab and the path
    for (const line of zFields(await git(args, { ...run, env: { GIT_LITERAL_PATHSPECS: "1" } }))) {
      const path = line.slice(line.indexOf("\t") + 1);
      (line.startsWith("040000 ") ? folders : files).add(path);
      // A path below a folder of the list takes the line of the folder
      for (let end = path.lastIndexOf("/"); end > 0; end = path.lastIndexOf("/", end - 1)) folders.add(path.slice(0, end));
    }
  }
  const wrong = removed.filter((path) => folders.has(path));
  if (wrong.length > 0) throw new Error(`git.tree.write: remove takes files, and the base has a folder at ${wrong.join(", ")}`);
  return removed.filter((path) => !files.has(path));
}

/** The most files that this procedure writes at the same time. */
const WRITES_MAX = 64;

/**
 * This function stores texts as file contents (blobs) and gives their hashes. One start of git reads all of them from files in
 * the temporary folder. With `--no-filters`, each content is stored as it is.
 */
async function storeTexts(texts: readonly string[], folder: string, run: GitRunOptions): Promise<string[]> {
  if (texts.length === 0) return [];
  const paths = texts.map((_, index) => join(folder, `content-${index}`));
  for (let at = 0; at < texts.length; at += WRITES_MAX) {
    await Promise.all(paths.slice(at, at + WRITES_MAX).map((path, index) => writeFile(path, texts[at + index] ?? "")));
  }
  const args = ["hash-object", "-w", "--no-filters", "--stdin-paths"];
  return (await git(args, { ...run, input: paths.map((path) => `${path}\n`).join("") })).trim().split(/\r?\n/);
}

/** This function refuses a hash that names no file content: an index accepts it, and the tree is then broken. */
async function checkBlobs(hashes: readonly string[], run: GitRunOptions): Promise<void> {
  if (hashes.length === 0) return;
  const lines = (await git(["cat-file", "--batch-check=%(objecttype)"], { ...run, input: `${hashes.join("\n")}\n` })).split("\n");
  const wrong = hashes.filter((_, index) => lines[index] !== "blob");
  if (wrong.length > 0) throw new Error(`git.tree.write: the repository has no file content (blob) with the hash ${wrong.join(", ")}`);
}

/**
 * This function refuses a write that the index does not hold. Git ignores a path that it does not permit, for example
 * `.git/config`, with the exit code 0. An entry can also take the place of an entry before it: `a` and then `a/b`.
 */
async function checkIndex(files: ReadonlyMap<string, string>, run: GitRunOptions): Promise<void> {
  const paths = [...files.keys()];
  const lines = (await git(["cat-file", "-z", "--batch-check=%(objectname)"], { ...run, input: paths.map((path) => `:0:${path}\0`).join("") })).split("\n");
  const lost = paths.filter((path, index) => lines[index] !== files.get(path));
  if (lost.length > 0) throw new Error(`git.tree.write: git does not put these paths into one tree: ${lost.join(", ")}`);
}

/**
 * Write a tree object from a base tree and a list of changed files
 */
export async function gitTreeWrite(input: GitTreeWriteInput, ctx: GitContext = {}): Promise<GitTreeWriteOutput> {
  const { base, entries, cwd } = input;
  const run = { cwd, signal: ctx.signal };
  for (const entry of entries) checkEntry(entry);
  await checkBlobs(entries.flatMap((entry) => (entry.hash === undefined ? [] : [entry.hash])), run);
  const baseTree = base === undefined ? undefined : (await git(["rev-parse", "--verify", `${gitArg("base", base)}^{tree}`], run)).trim();

  const removed = entries.filter((entry) => entry.remove === true).map((entry) => entry.path);
  const missing = baseTree === undefined ? removed : await missingOf(baseTree, removed, run);

  const folder = await mkdtemp(join(tmpdir(), "procedures-git-tree-"));
  try {
    const temporary = { ...run, env: { GIT_INDEX_FILE: join(folder, "index") } };
    await git(baseTree === undefined ? ["read-tree", "--empty"] : ["read-tree", baseTree], temporary);
    // The mode 0 removes a path. The removed files go first, so a file can take the place of a removed folder of files.
    // With no base tree, the index is empty and there is nothing to remove
    const lines = baseTree === undefined ? [] : removed.map((path) => `0 ${"0".repeat(baseTree.length)}\t${path}\0`);
    const files = new Map<string, string>();
    const stored = await storeTexts(entries.flatMap((entry) => (entry.content === undefined ? [] : [entry.content])), folder, run);
    for (const entry of entries) {
      if (entry.remove === true) continue;
      // The hashes of the contents are in the order of the entries
      const hash = entry.hash ?? stored.shift() ?? "";
      files.set(entry.path, hash);
      lines.push(`${entry.mode ?? FILE_MODE} ${hash}\t${entry.path}\0`);
    }
    if (lines.length > 0) await git(["update-index", "-z", "--index-info"], { ...temporary, input: lines.join("") });
    if (files.size > 0) await checkIndex(files, temporary);
    const tree = (await git(["write-tree"], temporary)).trim();
    return { tree, ...(baseTree === undefined ? {} : { baseTree }), changed: tree !== baseTree, ...(missing.length > 0 && { missing }) };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
