/**
 * The state of a repository from its files, with no git process (roadmap CLI-123).
 *
 * A list of many working trees with `git` starts one process or more for each tree. These
 * functions read the same state from the files of the git folder. They are thin calls of `@procedures/git/repo-files`, so
 * the package has one reader of the refs, the heads and the working trees. They read no objects. A repository with the
 * `reftable` format of refs gets an error.
 */

import { readFile, stat } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { GitRepoFiles, headOf, nodeGitFileAccess, worktreesFromFiles } from "../../repo-files.js";
import type { GitWorktreeInfo } from "../../types.js";

/** The head of a working tree: its branch, or a detached commit. */
export interface GitHeadInfo {
  /** The commit of the head. A branch with no commit (a new repository) has none. */
  head?: string | undefined;
  /** The branch of the head, with no `refs/heads/` prefix. A detached head has none. */
  branch?: string | undefined;
  detached: boolean;
}

/** The folders of git of a working tree: its own git folder, and the common folder of its repository. */
export interface GitDirs {
  /** The git folder of the tree: `.git` of the main tree, or the folder in `worktrees` of a linked tree. */
  gitDir: string;
  /** The git folder with the refs, the objects and the folder `worktrees`. */
  commonDir: string;
}

/** A full hash of a commit: 40 hex digits (SHA-1) or 64 (SHA-256). */
const HASH = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

/** This function gives the text of a file, or undefined when the file does not exist. */
async function textOf(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT" || (error as NodeJS.ErrnoException).code === "ENOTDIR") return undefined;
    throw error;
  }
}

/** True when a path exists. */
async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * This function gives the git folders of a working tree, of a git folder, or of a bare repository.
 * A linked tree has a file `.git` with the line `gitdir: <path>`. It throws for a folder that is
 * not in git.
 */
export async function gitDirsOf(tree: string): Promise<GitDirs> {
  const dotGit = join(tree, ".git");
  let gitDir: string;
  const link = await textOf(dotGit).catch((error: unknown) => {
    // A folder .git: the main tree
    if ((error as NodeJS.ErrnoException).code === "EISDIR") return null;
    throw error;
  });
  if (link === null) gitDir = resolve(dotGit);
  else if (link !== undefined) {
    const match = /^gitdir: (.+)$/m.exec(link);
    if (match === null) throw new Error(`The file ${dotGit} has no line gitdir`);
    gitDir = resolve(tree, match[1]!.trim());
  } else if (await exists(join(tree, "HEAD"))) {
    // A git folder or a bare repository
    gitDir = resolve(tree);
  } else throw new Error(`The folder ${tree} is not a git working tree`);
  const common = await textOf(join(gitDir, "commondir"));
  return { gitDir, commonDir: common === undefined ? gitDir : resolve(gitDir, common.trim()) };
}

/** This function throws for a repository whose refs are in the reftable format: these functions do not read it. */
async function assertFilesRefs(commonDir: string): Promise<void> {
  if (await exists(join(commonDir, "reftable"))) throw new Error(`The repository ${commonDir} keeps its refs in the reftable format: read them with git`);
}

/** This function gives the reader of a repository. It refuses a repository whose refs are not in files. */
async function repoOf(commonDir: string): Promise<GitRepoFiles> {
  await assertFilesRefs(commonDir);
  return new GitRepoFiles(commonDir, nodeGitFileAccess());
}

/** This function gives a head in the form of this entry: no field for no commit or no branch. */
function headInfo(head: string | null, branch: string | null): GitHeadInfo {
  return { ...(head !== null && { head }), ...(branch !== null && { branch }), detached: branch === null };
}

/**
 * This function reads the refs of a repository from its files: the loose refs under `refs/` and the
 * lines of `packed-refs`. A loose ref takes the place of its packed line, as in git. A symbolic ref
 * gives the hash of its target. A symbolic ref to a missing ref is not in the result. The map goes
 * from each full name (`refs/heads/main`, `refs/remotes/origin/main`) to its hash. The repository
 * is any working tree of it, or its git folder.
 *
 * @deprecated Use `GitRepoFiles.refs()` of `@procedures/git/repo-files`. This function calls it, and a later version removes it.
 */
export async function readRefs(repo: string): Promise<Map<string, string>> {
  const { commonDir } = await gitDirsOf(repo);
  return (await repoOf(commonDir)).refs();
}

/**
 * This function reads the head of a working tree from its files: the branch and its commit, or a
 * detached commit. A linked tree reads its HEAD through its file `.git`. A branch with no commit
 * gives the branch with no `head`.
 *
 * @deprecated Use `headOf()` of `@procedures/git/repo-files`. This function calls it, and a later version removes it.
 */
export async function readHead(tree: string): Promise<GitHeadInfo> {
  const { gitDir, commonDir } = await gitDirsOf(tree);
  const found = headOf(await repoOf(commonDir), gitDir, nodeGitFileAccess());
  if (found === null) throw new Error(`The HEAD file of ${gitDir} is missing, or it holds no hash and no ref`);
  return headInfo(found.head, found.branch);
}

/**
 * This function reads the working trees of a repository from its files, as `git worktree list`
 * gives them. The main tree is first. Then each linked tree follows, by the name of its folder in
 * `worktrees`. The repository is any working tree of it, or its git folder.
 *
 * A linked tree whose folder is gone is `prunable`, except a locked tree, as in git. A common folder with the name `.git`
 * gives a main tree. Another name gives a bare main entry. The function throws when a file of a tree is not readable.
 *
 * @deprecated Use `worktreesFromFiles()` of `@procedures/git/repo-files`. This function calls it, and a later version removes it.
 */
export async function readWorktrees(main: string): Promise<GitWorktreeInfo[]> {
  const { commonDir } = await gitDirsOf(main);
  const bare = basename(commonDir) !== ".git";
  const trees = worktreesFromFiles(bare ? commonDir : dirname(commonDir), await repoOf(commonDir), nodeGitFileAccess());
  if (trees === null) throw new Error(`The files of ${commonDir} do not give each working tree: read them with git worktree list`);
  return trees.map(({ path, head, branch, locked, prunable }, place) =>
    bare && place === 0 ? { path, detached: false, bare: true, locked, prunable } : { path, ...headInfo(head, branch), bare: false, locked, prunable },
  );
}

/**
 * This function tells if a remote-tracking ref (`refs/remotes/*`) of the repository points at
 * the commit `sha` exactly. It gives true, else "unknown": the commit can be in the history of a
 * remote ref, and this function reads no objects. The `sha` is a full hash.
 *
 * @deprecated Use `GitRepoFiles.remoteTips()` of `@procedures/git/repo-files`. This function calls it, and a later version removes it.
 */
export async function onRemote(repo: string, sha: string): Promise<true | "unknown"> {
  const hash = sha.trim().toLowerCase();
  if (!HASH.test(hash)) return "unknown";
  const { commonDir } = await gitDirsOf(repo);
  return (await repoOf(commonDir)).remoteTips().has(hash) ? true : "unknown";
}
