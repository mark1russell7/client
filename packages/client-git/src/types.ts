/**
 * Type definitions for client-git procedures
 */

import * as z from "zod";
import { FULL_HASH } from "./full-hash.js";
import type { BranchJoinResult } from "./join-branches.js";
import type { JoinCheckResult } from "./join-check.js";

// =============================================================================
// git.status Types - Get git status
// =============================================================================

export const GitStatusInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
  short: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  untrackedFiles: z.ZodOptional<z.ZodEnum<{ no: "no"; normal: "normal"; all: "all" }>>;
}> = z.object({
  /** Working directory (default: process.cwd()) */
  cwd: z.string().optional().describe("Working directory (default: process.cwd())"),
  /** Show short format (default: false) */
  short: z.boolean().optional().default(false).describe("Show short format (default: false)"),
  /** Only the files of these pathspecs (git status -- <paths>) */
  paths: z.array(z.string().min(1)).optional().describe("Only the files of these pathspecs (git status -- <paths>)"),
  /** The untracked files: none ("no"), new folders as one entry ("normal", the default of git), or each file ("all") */
  untrackedFiles: z
    .enum(["no", "normal", "all"])
    .optional()
    .describe('The untracked files (--untracked-files): "no", "normal" (a new folder is one entry) or "all" (each file)'),
});

export type GitStatusInput = z.infer<typeof GitStatusInputSchema>;

export interface GitStatusFile {
  /** The path of the file (for a rename or a copy, the new path) */
  path: string;
  /** For a rename or a copy, the old path */
  from?: string | undefined;
  status: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "ignored";
  staged: boolean;
}

export interface GitStatusOutput {
  branch: string;
  ahead: number;
  behind: number;
  files: GitStatusFile[];
  clean: boolean;
  /** With `short: true`, one line per file in the format of `git status --short` */
  lines?: string[] | undefined;
}

// =============================================================================
// git.add Types - Stage files
// =============================================================================

export const GitAddInputSchema: z.ZodObject<{
  paths: z.ZodDefault<z.ZodOptional<z.ZodArray<z.ZodString>>>;
  all: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Paths to stage (default: []) */
  paths: z.array(z.string()).optional().default([]).describe("Paths to stage (default: [])"),
  /** Stage all changes (default: false) */
  all: z.boolean().optional().default(false).describe("Stage all changes (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitAddInput = z.infer<typeof GitAddInputSchema>;

export interface GitAddOutput {
  /** All the staged files after the call, also the files that were staged before it */
  staged: string[];
}

// =============================================================================
// git.commit Types - Create commit
// =============================================================================

export const GitCommitInputSchema: z.ZodObject<{
  message: z.ZodString;
  all: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  amend: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Commit message */
  message: z.string().describe("Commit message"),
  /** Automatically stage modified files (default: false) */
  all: z.boolean().optional().default(false).describe("Automatically stage modified files (default: false)"),
  /** Amend the last commit (default: false) */
  amend: z.boolean().optional().default(false).describe("Amend the last commit (default: false)"),
  /**
   * Commit only these pathspecs, as they are in the working tree (git commit -- <paths>). Other
   * staged changes stay in the index. A file must be tracked: add a new file first.
   */
  paths: z
    .array(z.string().min(1))
    .optional()
    .describe("Commit only these pathspecs, as they are in the working tree (git commit -- <paths>). Other staged changes stay staged"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitCommitInput = z.infer<typeof GitCommitInputSchema>;

export interface GitCommitOutput {
  hash: string;
  /** The subject of the commit message: its first line */
  message: string;
  author: string;
  date: string;
  /** True if commit was skipped (nothing to commit) */
  skipped?: boolean | undefined;
}

// =============================================================================
// git.push Types - Push to remote
// =============================================================================

export const GitPushInputSchema: z.ZodObject<{
  remote: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  branch: z.ZodOptional<z.ZodString>;
  force: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  setUpstream: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Remote name (default: origin) */
  remote: z.string().optional().default("origin").describe("Remote name (default: origin)"),
  /** Branch to push (default: current branch) */
  branch: z.string().optional().describe("Branch to push (default: current branch)"),
  /** Force push (default: false) */
  force: z.boolean().optional().default(false).describe("Force push (default: false)"),
  /** Set upstream tracking (default: false) */
  setUpstream: z.boolean().optional().default(false).describe("Set upstream tracking (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitPushInput = z.infer<typeof GitPushInputSchema>;

export interface GitPushOutput {
  remote: string;
  branch: string;
  commits: number;
}

// =============================================================================
// git.pull Types - Pull from remote
// =============================================================================

export const GitPullInputSchema: z.ZodObject<{
  remote: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  branch: z.ZodOptional<z.ZodString>;
  rebase: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Remote name (default: origin) */
  remote: z.string().optional().default("origin").describe("Remote name (default: origin)"),
  /** Branch to pull (default: current branch) */
  branch: z.string().optional().describe("Branch to pull (default: current branch)"),
  /** Rebase instead of merge (default: false) */
  rebase: z.boolean().optional().default(false).describe("Rebase instead of merge (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitPullInput = z.infer<typeof GitPullInputSchema>;

export interface GitPullOutput {
  remote: string;
  branch: string;
  commits: number;
  fastForward: boolean;
}

// =============================================================================
// git.clone Types - Clone repository
// =============================================================================

export const GitCloneInputSchema: z.ZodObject<{
  url: z.ZodString;
  dest: z.ZodOptional<z.ZodString>;
  branch: z.ZodOptional<z.ZodString>;
  depth: z.ZodOptional<z.ZodNumber>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Repository URL */
  url: z.string().describe("Repository URL"),
  /** Destination directory (default: derived from URL) */
  dest: z.string().optional().describe("Destination directory (default: derived from URL)"),
  /** Branch to clone (default: default branch) */
  branch: z.string().optional().describe("Branch to clone (default: default branch)"),
  /** Create shallow clone with depth (default: full clone) */
  depth: z.number().int().min(1).optional().describe("Create shallow clone with depth (default: full clone)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitCloneInput = z.infer<typeof GitCloneInputSchema>;

export interface GitCloneOutput {
  path: string;
  branch: string;
}

// =============================================================================
// git.checkout Types - Checkout branch or files
// =============================================================================

export const GitCheckoutInputSchema: z.ZodObject<{
  ref: z.ZodString;
  create: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Branch, tag, or commit to checkout */
  ref: z.string().describe("Branch, tag, or commit to checkout"),
  /** Create branch if it doesn't exist (default: false) */
  create: z.boolean().optional().default(false).describe("Create branch if it doesn't exist (default: false)"),
  /** Specific paths to checkout (default: all) */
  paths: z.array(z.string()).optional().describe("Specific paths to checkout (default: all)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitCheckoutInput = z.infer<typeof GitCheckoutInputSchema>;

export interface GitCheckoutOutput {
  ref: string;
  created: boolean;
}

// =============================================================================
// git.branch Types - Branch operations
// =============================================================================

export const GitBranchInputSchema: z.ZodObject<{
  name: z.ZodOptional<z.ZodString>;
  delete: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  list: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  remote: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Branch name (for create/delete) */
  name: z.string().optional().describe("Branch name (for create/delete)"),
  /** Delete the branch (default: false) */
  delete: z.boolean().optional().default(false).describe("Delete the branch (default: false)"),
  /** List branches (default: true if no name provided) */
  list: z.boolean().optional().default(false).describe("List branches (default: true if no name provided)"),
  /** Include remote branches in list (default: false) */
  remote: z.boolean().optional().default(false).describe("Include remote branches in list (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitBranchInput = z.infer<typeof GitBranchInputSchema>;

export interface GitBranchInfo {
  name: string;
  current: boolean;
  remote: boolean;
  tracking?: string | undefined;
}

export interface GitBranchOutput {
  branches?: GitBranchInfo[] | undefined;
  created?: string | undefined;
  deleted?: string | undefined;
  current: string;
}

// =============================================================================
// git.log Types - Show commit log
// =============================================================================

export const GitLogInputSchema: z.ZodObject<{
  count: z.ZodDefault<z.ZodOptional<z.ZodNumber>>;
  oneline: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  ref: z.ZodOptional<z.ZodString>;
  body: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Number of commits to show (default: 10) */
  count: z.number().int().min(0).optional().default(10).describe("Number of commits to show (default: 10)"),
  /** One line per commit (default: false) */
  oneline: z.boolean().optional().default(false).describe("One line per commit (default: false)"),
  /** Branch/tag/commit to start from (default: HEAD) */
  ref: z.string().optional().describe("Branch/tag/commit to start from (default: HEAD)"),
  /** Give the text of each message after its subject (default: false) */
  body: z.boolean().optional().describe("Give the text of each message after its subject (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitLogInput = z.infer<typeof GitLogInputSchema>;

export interface GitLogCommit {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  date: string;
  /** The subject of the commit message */
  message: string;
  /** With `body: true`: the commit message after the subject */
  body?: string | undefined;
}

export interface GitLogOutput {
  commits: GitLogCommit[];
  /** With `oneline: true`, one line per commit: the short hash and the subject */
  lines?: string[] | undefined;
}

// =============================================================================
// git.diff Types - Show changes
// =============================================================================

export const GitDiffInputSchema: z.ZodObject<{
  staged: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  ref: z.ZodOptional<z.ZodString>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  stat: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Show staged changes (default: false, shows unstaged) */
  staged: z.boolean().optional().default(false).describe("Show staged changes (default: false, shows unstaged)"),
  /** Compare against ref (branch/commit) */
  ref: z.string().optional().describe("Compare against ref (branch/commit)"),
  /** Specific paths to diff */
  paths: z.array(z.string()).optional().describe("Specific paths to diff"),
  /** Show stat summary only (default: false) */
  stat: z.boolean().optional().default(false).describe("Show stat summary only (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitDiffInput = z.infer<typeof GitDiffInputSchema>;

export interface GitDiffFile {
  /** The path of the file (for a rename, the new path) */
  path: string;
  /** For a rename, the old path */
  from?: string | undefined;
  /** Added lines (0 for a binary file) */
  additions: number;
  /** Deleted lines (0 for a binary file) */
  deletions: number;
}

export interface GitDiffOutput {
  files: GitDiffFile[];
  additions: number;
  deletions: number;
  diff?: string | undefined;
}

// =============================================================================
// git.nameStatus Types - The changed paths with their status
// =============================================================================

export const GitNameStatusInputSchema: z.ZodObject<{
  ref: z.ZodOptional<z.ZodString>;
  to: z.ZodOptional<z.ZodString>;
  staged: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  renames: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  ref: z.string().optional().describe("The commit to compare against (default: the index, or the work tree)"),
  to: z.string().optional().describe("With ref: the second commit. The diff goes from ref to to"),
  staged: z.boolean().optional().default(false).describe("Compare the index with ref (default: HEAD) instead of the work tree"),
  renames: z.boolean().optional().default(true).describe("Detect renames (default: true). With false, a rename is a delete and an add"),
  paths: z.array(z.string()).optional().describe("Specific paths to diff"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitNameStatusInput = z.infer<typeof GitNameStatusInputSchema>;

/** The kind of change of one entry of `git diff --name-status`. */
export type GitNameStatusKind = "added" | "modified" | "deleted" | "renamed" | "copied" | "typechange" | "unmerged";

/** One entry of `git diff --name-status -z`. */
export interface GitNameStatusEntry {
  /** The kind of change. A status letter that git does not document gives "deleted". */
  status: GitNameStatusKind;
  /** The status letter of git: A, M, D, R, C, T or U. For an unknown letter, the letter as it is. */
  code: string;
  /** The path (for a rename or a copy, the new path) */
  path: string;
  /** For a rename or a copy, the old path */
  from?: string | undefined;
  /** For a rename or a copy, the similarity from 0 to 100 */
  score?: number | undefined;
}

export interface GitNameStatusOutput {
  entries: GitNameStatusEntry[];
}

// =============================================================================
// git.init Types - Initialize a git repository
// =============================================================================

export const GitInitInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
  bare: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  initialBranch: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Directory to initialize (default: process.cwd()) */
  cwd: z.string().optional().describe("Directory to initialize (default: process.cwd())"),
  /** Create a bare repository (default: false) */
  bare: z.boolean().optional().default(false).describe("Create a bare repository (default: false)"),
  /** Name for the initial branch */
  initialBranch: z.string().optional().describe("Name for the initial branch"),
});

export type GitInitInput = z.infer<typeof GitInitInputSchema>;

export interface GitInitOutput {
  /** The initialized repository path */
  path: string;
  /** Whether the repo was newly created */
  created: boolean;
}

// =============================================================================
// git.remote Types - Get or set remote URLs
// =============================================================================

export const GitRemoteInputSchema: z.ZodObject<{
  name: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Remote name (default: origin) */
  name: z.string().optional().default("origin").describe("Remote name (default: origin)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRemoteInput = z.infer<typeof GitRemoteInputSchema>;

/**
 * The input of git.remote.set. Before 0.2.0, `git.remote` with `url` set the URL: one procedure
 * read and wrote, so a reader of the URL had to declare that it writes (CAPABILITIES-2026-10).
 */
export const GitRemoteSetInputSchema: z.ZodObject<{
  name: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  url: z.ZodString;
  pushUrl: z.ZodOptional<z.ZodNullable<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Remote name (default: origin) */
  name: z.string().optional().default("origin").describe("Remote name (default: origin)"),
  /** The URL of the remote: it replaces the URL, or adds the remote when it is missing */
  url: z.string().describe("The URL of the remote: it replaces the URL, or adds the remote when it is missing"),
  /** The URL of a push. It replaces the push URLs of the remote, and null removes them. Without it, they stay */
  pushUrl: z.string().nullable().optional().describe("The URL of a push. It replaces the push URLs of the remote, and null removes them. Without it, they stay"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRemoteSetInput = z.infer<typeof GitRemoteSetInputSchema>;

export interface GitRemoteOutput {
  /** Remote name */
  name: string;
  /** Remote URL */
  url: string;
  /** For git.remote.set: the push URLs of the remote, when it has them. A push goes to them and not to `url` */
  pushUrls?: string[] | undefined;
}

// =============================================================================
// git.fetch Types - Fetch from remote
// =============================================================================

export const GitFetchInputSchema: z.ZodObject<{
  remote: z.ZodDefault<z.ZodOptional<z.ZodString>>;
  branch: z.ZodOptional<z.ZodString>;
  all: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  prune: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Remote name (default: origin) */
  remote: z.string().optional().default("origin").describe("Remote name (default: origin)"),
  /** Specific branch to fetch (default: all) */
  branch: z.string().optional().describe("Specific branch to fetch (default: all)"),
  /** Fetch all remotes (default: false) */
  all: z.boolean().optional().default(false).describe("Fetch all remotes (default: false). Then the call takes no remote and no branch"),
  /** Prune deleted branches (default: false) */
  prune: z.boolean().optional().default(false).describe("Prune deleted branches (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitFetchInput = z.infer<typeof GitFetchInputSchema>;

export interface GitFetchOutput {
  /** The remote. With `all`, it is origin or the first remote, and it is empty in a repository with no remote */
  remote: string;
  /** With `all`: each remote of the repository */
  remotes?: string[] | undefined;
  fetched: boolean;
}

// =============================================================================
// git.* Predicate Types
// =============================================================================

export const GitPredicateInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Working directory (default: process.cwd()) */
  cwd: z.string().optional().describe("Working directory (default: process.cwd())"),
});

export type GitPredicateInput = {
  /** Working directory (default: process.cwd()) */
  cwd?: string | undefined;
};

export interface GitPredicateOutput {
  /** The predicate result */
  value: boolean;
}

// =============================================================================
// git.stash.* Types - Stash operations
// =============================================================================

export interface GitStashEntry {
  /** Stash index (0 = most recent) */
  index: number;
  /** Stash reference (e.g., stash@{0}) */
  ref: string;
  /** Commit hash of the stash */
  hash: string;
  /** Stash message */
  message: string;
}

// git.stash.list
export const GitStashListInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Working directory (default: process.cwd()) */
  cwd: z.string().optional().describe("Working directory (default: process.cwd())"),
});

export type GitStashListInput = z.infer<typeof GitStashListInputSchema>;

export interface GitStashListOutput {
  /** List of stashes */
  stashes: GitStashEntry[];
  /** Total count */
  count: number;
}

// git.stash.push
export const GitStashPushInputSchema: z.ZodObject<{
  message: z.ZodOptional<z.ZodString>;
  includeUntracked: z.ZodOptional<z.ZodBoolean>;
  keepIndex: z.ZodOptional<z.ZodBoolean>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Stash message */
  message: z.string().optional().describe("Stash message"),
  /** Include untracked files (default: false) */
  includeUntracked: z.boolean().optional().describe("Include untracked files (default: false)"),
  /** Keep staged changes in index (default: false) */
  keepIndex: z.boolean().optional().describe("Keep staged changes in index (default: false)"),
  /** Specific paths to stash */
  paths: z.array(z.string()).optional().describe("Specific paths to stash"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitStashPushInput = z.infer<typeof GitStashPushInputSchema>;

export interface GitStashPushOutput {
  /** Whether changes were stashed */
  stashed: boolean;
  /** Stash reference if created */
  ref?: string | undefined;
  /** Stash message */
  message?: string | undefined;
}

// git.stash.pop
export const GitStashPopInputSchema: z.ZodObject<{
  index: z.ZodOptional<z.ZodNumber>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Stash index to pop (default: 0 = most recent) */
  index: z.number().int().min(0).optional().describe("Stash index to pop (default: 0 = most recent)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitStashPopInput = z.infer<typeof GitStashPopInputSchema>;

export interface GitStashPopOutput {
  /** Whether stash was applied */
  applied: boolean;
  /** Stash reference that was popped */
  ref: string;
  /** Whether stash was dropped (false if conflict) */
  dropped: boolean;
  /** Whether there was a merge conflict */
  conflict?: boolean | undefined;
}

// git.stash.apply
export const GitStashApplyInputSchema: z.ZodObject<{
  index: z.ZodOptional<z.ZodNumber>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Stash index to apply (default: 0 = most recent) */
  index: z.number().int().min(0).optional().describe("Stash index to apply (default: 0 = most recent)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitStashApplyInput = z.infer<typeof GitStashApplyInputSchema>;

export interface GitStashApplyOutput {
  /** Whether stash was applied */
  applied: boolean;
  /** Stash reference that was applied */
  ref: string;
  /** Whether there was a merge conflict */
  conflict?: boolean | undefined;
}

// git.stash.drop
export const GitStashDropInputSchema: z.ZodObject<{
  index: z.ZodOptional<z.ZodNumber>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Stash index to drop (default: 0 = most recent) */
  index: z.number().int().min(0).optional().describe("Stash index to drop (default: 0 = most recent)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitStashDropInput = z.infer<typeof GitStashDropInputSchema>;

export interface GitStashDropOutput {
  /** Whether stash was dropped */
  dropped: boolean;
  /** Stash reference that was dropped */
  ref: string;
}

// git.stash.export - Export stash as patch for snapshot storage
export const GitStashExportInputSchema: z.ZodObject<{
  index: z.ZodOptional<z.ZodNumber>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Stash index to export (default: 0 = most recent) */
  index: z.number().int().min(0).optional().describe("Stash index to export (default: 0 = most recent)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitStashExportInput = z.infer<typeof GitStashExportInputSchema>;

export interface GitStashExportOutput {
  /** Stash reference */
  ref: string;
  /** Commit hash */
  hash: string;
  /** Stash message */
  message: string;
  /** Patch content (diff) */
  patch: string;
  /** Whether stash includes untracked files */
  hasUntracked: boolean;
  /** Untracked files patch if present */
  untrackedPatch?: string | undefined;
}

// git.stash.import - Import stash from patch
export const GitStashImportInputSchema: z.ZodObject<{
  patch: z.ZodString;
  message: z.ZodOptional<z.ZodString>;
  includeUntracked: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Patch content to apply and stash */
  patch: z.string().describe("Patch content to apply and stash"),
  /** Message for the new stash */
  message: z.string().optional().describe("Message for the new stash"),
  /** Include untracked files (default: false) */
  includeUntracked: z.boolean().optional().describe("Include untracked files (default: false)"),
  /** Working directory */
  cwd: z.string().optional().describe("Working directory"),
});

export type GitStashImportInput = z.infer<typeof GitStashImportInputSchema>;

export interface GitStashImportOutput {
  /** Whether import succeeded */
  imported: boolean;
  /** New stash reference if created */
  ref?: string | undefined;
  /** Error message if failed */
  error?: string | undefined;
}

// =============================================================================
// Output schemas (roadmap 2.1)
// =============================================================================

// Loose objects: a field that a schema does not name stays in the result (a strict schema would
// remove it when the output is validated).

const statusFile = z.looseObject({
  path: z.string().describe("The path of the file (for a rename or a copy, the new path)"),
  from: z.string().optional().describe("For a rename or a copy, the old path"),
  status: z
    .enum(["modified", "added", "deleted", "renamed", "copied", "untracked", "ignored"])
    .describe("The change of the file"),
  staged: z.boolean().describe("True when the change is in the index"),
});

const diffFile = z.looseObject({
  path: z.string().describe("The path of the file (for a rename, the new path)"),
  from: z.string().optional().describe("For a rename, the old path"),
  additions: z.number().describe("The added lines (0 for a binary file)"),
  deletions: z.number().describe("The deleted lines (0 for a binary file)"),
});

const branchInfo = z.looseObject({
  name: z.string().describe("The branch name"),
  current: z.boolean().describe("True for the current branch"),
  remote: z.boolean().describe("True for a remote-tracking branch"),
  tracking: z.string().optional().describe("The upstream of the branch"),
});

export const GitStatusOutputSchema: z.ZodType<GitStatusOutput> = z.looseObject({
  branch: z.string().describe('The current branch ("HEAD" when detached)'),
  ahead: z.number().describe("The commits that the upstream does not have"),
  behind: z.number().describe("The commits of the upstream that the branch does not have"),
  files: z.array(statusFile).describe("The changed, untracked and ignored files"),
  clean: z.boolean().describe("True when nothing changed"),
  lines: z.array(z.string()).optional().describe("With short: true, one line per file as git status --short gives it"),
});

export const GitAddOutputSchema: z.ZodType<GitAddOutput> = z.looseObject({
  staged: z.array(z.string()).describe("All the staged files after the call, also the files that were staged before it"),
});

export const GitCommitOutputSchema: z.ZodType<GitCommitOutput> = z.looseObject({
  hash: z.string().describe("The hash of the new commit"),
  message: z.string().describe("The subject of the commit message"),
  author: z.string().describe("The author"),
  date: z.string().describe("The date of the commit"),
  skipped: z.boolean().optional().describe("True when there was nothing to commit"),
});

export const GitPushOutputSchema: z.ZodType<GitPushOutput> = z.looseObject({
  remote: z.string().describe("The remote"),
  branch: z.string().describe("The branch"),
  commits: z.number().describe("The number of commits that the push sent"),
});

export const GitPullOutputSchema: z.ZodType<GitPullOutput> = z.looseObject({
  remote: z.string().describe("The remote"),
  branch: z.string().describe("The branch"),
  commits: z.number().describe("The number of commits that the pull brought"),
  fastForward: z.boolean().describe("True for a fast-forward"),
});

export const GitCloneOutputSchema: z.ZodType<GitCloneOutput> = z.looseObject({
  path: z.string().describe("The folder of the clone"),
  branch: z.string().describe("The branch of the clone"),
});

export const GitCheckoutOutputSchema: z.ZodType<GitCheckoutOutput> = z.looseObject({
  ref: z.string().describe("The branch or the ref that is checked out"),
  created: z.boolean().describe("True when the call made the branch"),
});

export const GitBranchOutputSchema: z.ZodType<GitBranchOutput> = z.looseObject({
  branches: z
    .array(branchInfo)
    .optional()
    .describe("The branches, for a list"),
  created: z.string().optional().describe("The branch that the call made"),
  deleted: z.string().optional().describe("The branch that the call deleted"),
  current: z.string().describe("The current branch"),
});

export const GitLogOutputSchema: z.ZodType<GitLogOutput> = z.looseObject({
  commits: z
    .array(
      z.looseObject({
        hash: z.string().describe("The commit hash"),
        shortHash: z.string().describe("The short hash"),
        author: z.string().describe("The author name"),
        email: z.string().describe("The author email"),
        date: z.string().describe("The author date"),
        message: z.string().describe("The subject of the commit message"),
        body: z.string().optional().describe("With body: true, the commit message after the subject"),
      })
    )
    .describe("The commits, newest first"),
  lines: z.array(z.string()).optional().describe("With oneline: true, the short hash and the subject of each commit"),
});

export const GitDiffOutputSchema: z.ZodType<GitDiffOutput> = z.looseObject({
  files: z.array(diffFile).describe("The changed files"),
  additions: z.number().describe("The added lines of all files"),
  deletions: z.number().describe("The deleted lines of all files"),
  diff: z.string().optional().describe("The text of the diff"),
});

export const GitNameStatusOutputSchema: z.ZodType<GitNameStatusOutput> = z.looseObject({
  entries: z
    .array(
      z.looseObject({
        status: z.enum(["added", "modified", "deleted", "renamed", "copied", "typechange", "unmerged"]).describe("The kind of change"),
        code: z.string().describe("The status letter of git"),
        path: z.string().describe("The path (for a rename or a copy, the new path)"),
        from: z.string().optional().describe("For a rename or a copy, the old path"),
        score: z.number().optional().describe("For a rename or a copy, the similarity from 0 to 100"),
      })
    )
    .describe("The changed paths"),
});

export const GitInitOutputSchema: z.ZodType<GitInitOutput> = z.looseObject({
  path: z.string().describe("The folder of the repository"),
  created: z.boolean().describe("True when the call made a new repository"),
});

export const GitRemoteOutputSchema: z.ZodType<GitRemoteOutput> = z.looseObject({
  name: z.string().describe("The remote name"),
  url: z.string().describe("The remote URL"),
  pushUrls: z.array(z.string()).optional().describe("For git.remote.set: the push URLs of the remote, when it has them. A push goes to them and not to url"),
});

export const GitFetchOutputSchema: z.ZodType<GitFetchOutput> = z.looseObject({
  remote: z.string().describe("The remote. With all, it is origin or the first remote"),
  remotes: z.array(z.string()).optional().describe("With all: each remote of the repository"),
  fetched: z.boolean().describe("True when the fetch ran"),
});

export const GitPredicateOutputSchema: z.ZodType<GitPredicateOutput> = z.looseObject({
  value: z.boolean().describe("The answer of the predicate"),
});

export const GitStashListOutputSchema: z.ZodType<GitStashListOutput> = z.looseObject({
  stashes: z
    .array(
      z.looseObject({
        index: z.number().describe("The stash index (0 is the newest)"),
        ref: z.string().describe("The stash reference, for example stash@{0}"),
        hash: z.string().describe("The commit hash of the stash"),
        message: z.string().describe("The stash message"),
      })
    )
    .describe("The stashes"),
  count: z.number().describe("The number of stashes"),
});

export const GitStashPushOutputSchema: z.ZodType<GitStashPushOutput> = z.looseObject({
  stashed: z.boolean().describe("True when the call stashed changes"),
  ref: z.string().optional().describe("The new stash reference"),
  message: z.string().optional().describe("The stash message"),
});

export const GitStashPopOutputSchema: z.ZodType<GitStashPopOutput> = z.looseObject({
  applied: z.boolean().describe("True when the stash was applied"),
  ref: z.string().describe("The stash reference"),
  dropped: z.boolean().describe("True when the stash was dropped (false after a conflict)"),
  conflict: z.boolean().optional().describe("True when the stash had a merge conflict"),
});

export const GitStashApplyOutputSchema: z.ZodType<GitStashApplyOutput> = z.looseObject({
  applied: z.boolean().describe("True when the stash was applied"),
  ref: z.string().describe("The stash reference"),
  conflict: z.boolean().optional().describe("True when the stash had a merge conflict"),
});

export const GitStashDropOutputSchema: z.ZodType<GitStashDropOutput> = z.looseObject({
  dropped: z.boolean().describe("True when the stash was dropped"),
  ref: z.string().describe("The stash reference"),
});

export const GitStashExportOutputSchema: z.ZodType<GitStashExportOutput> = z.looseObject({
  ref: z.string().describe("The stash reference"),
  hash: z.string().describe("The commit hash of the stash"),
  message: z.string().describe("The stash message"),
  patch: z.string().describe("The patch of the tracked changes"),
  hasUntracked: z.boolean().describe("True when the stash has untracked files"),
  untrackedPatch: z.string().optional().describe("The patch of the untracked files"),
});

export const GitStashImportOutputSchema: z.ZodType<GitStashImportOutput> = z.looseObject({
  imported: z.boolean().describe("True when the import succeeded"),
  ref: z.string().optional().describe("The new stash reference"),
  error: z.string().optional().describe("Why the import failed"),
});

// =============================================================================
// git.show Types - Show a commit, or a file at a commit (roadmap R40)
// =============================================================================

export const GitShowInputSchema: z.ZodObject<{
  ref: z.ZodOptional<z.ZodString>;
  path: z.ZodOptional<z.ZodString>;
  stat: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  ref: z.string().optional().describe("The commit, branch or tag (default: HEAD)"),
  path: z.string().optional().describe("A file, relative to the root of the repository: the call gives its content at the commit. A path that starts with ./ is relative to the working directory"),
  stat: z.boolean().optional().describe("Give the counts of the files, without the text of the diff (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitShowInput = z.infer<typeof GitShowInputSchema>;

export interface GitShowOutput {
  /** The ref of the input */
  ref: string;
  /** The hash of the commit */
  hash: string;
  /** Without `path`: the short hash */
  shortHash?: string | undefined;
  /** Without `path`: the author name */
  author?: string | undefined;
  /** Without `path`: the author email */
  email?: string | undefined;
  /** Without `path`: the author date */
  date?: string | undefined;
  /** Without `path`: the subject of the commit message */
  message?: string | undefined;
  /** Without `path`: the commit message after the subject */
  body?: string | undefined;
  /** Without `path`: the changed files, against the first parent */
  files?: GitDiffFile[] | undefined;
  additions?: number | undefined;
  deletions?: number | undefined;
  /** Without `path` and `stat`: the text of the diff */
  diff?: string | undefined;
  /** With `path`: the file */
  path?: string | undefined;
  /** With `path`: the content of the file at the commit. A file that is not UTF-8 is in base64 */
  content?: string | undefined;
  /** With `path`: the encoding of `content`, when it is not UTF-8 text */
  encoding?: "base64" | undefined;
  /** With `path`: true for a file that is not UTF-8 text */
  binary?: boolean | undefined;
}

// =============================================================================
// git.blame Types - The commit and the author of each line of a file (roadmap R40)
// =============================================================================

export const GitBlameInputSchema: z.ZodObject<{
  path: z.ZodString;
  ref: z.ZodOptional<z.ZodString>;
  startLine: z.ZodOptional<z.ZodNumber>;
  endLine: z.ZodOptional<z.ZodNumber>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  path: z.string().describe("The file, relative to the working directory. The path of git.show is relative to the root of the repository"),
  ref: z.string().optional().describe("The commit (default: the working tree)"),
  startLine: z.number().int().positive().optional().describe("The first line (default: 1)"),
  endLine: z.number().int().positive().optional().describe("The last line (default: the last line of the file)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitBlameInput = z.infer<typeof GitBlameInputSchema>;

export interface GitBlameLine {
  /** The line number in the file (1 is the first line) */
  line: number;
  /** The commit that last changed the line (zeros for a change that is not committed) */
  hash: string;
  author: string;
  email: string;
  /** The author date, as an ISO 8601 string. It is empty for a time that is no date */
  date: string;
  /** The subject of the commit */
  summary: string;
  /** The text of the line */
  content: string;
}

export interface GitBlameOutput {
  path: string;
  lines: GitBlameLine[];
}

// =============================================================================
// git.tag.* Types - Tags (roadmap R40)
// =============================================================================

export const GitTagListInputSchema: z.ZodObject<{
  pattern: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  pattern: z.string().optional().describe("A glob pattern for the tag names, for example v1.*"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitTagListInput = z.infer<typeof GitTagListInputSchema>;

export interface GitTagInfo {
  name: string;
  /** The commit of the tag */
  hash: string;
  /** True for an annotated tag */
  annotated: boolean;
  /** For an annotated tag: the subject of its message */
  message?: string | undefined;
}

export interface GitTagListOutput {
  tags: GitTagInfo[];
}

export const GitTagAddInputSchema: z.ZodObject<{
  name: z.ZodString;
  ref: z.ZodOptional<z.ZodString>;
  message: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  name: z.string().describe("The tag name"),
  ref: z.string().optional().describe("The commit of the tag (default: HEAD)"),
  message: z.string().optional().describe("The message: with it, the tag is an annotated tag"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitTagAddInput = z.infer<typeof GitTagAddInputSchema>;

export interface GitTagAddOutput {
  name: string;
  /** The commit of the tag */
  hash: string;
  annotated: boolean;
}

/** The modes of a file in a tree: a file, a program and a symbolic link. */
export type GitTreeMode = "100644" | "100755" | "120000";

/** One changed file of a tree. It has exactly one of `content`, `hash` and `remove`. */
export interface GitTreeEntry {
  /** The path of the file from the top of the repository, with `/` */
  path: string;
  content?: string | undefined;
  hash?: string | undefined;
  remove?: boolean | undefined;
  mode?: GitTreeMode | undefined;
}

export interface GitTreeWriteInput {
  base?: string | undefined;
  entries: GitTreeEntry[];
  cwd?: string | undefined;
}

export interface GitTreeWriteOutput {
  /** The hash of the new tree */
  tree: string;
  /** The hash of the base tree. A call with no base has none */
  baseTree?: string | undefined;
  /** False when the new tree is the base tree */
  changed: boolean;
  /** The removed paths that the base does not have. Such a path changes nothing */
  missing?: string[] | undefined;
}

export const GitTreeWriteInputSchema: z.ZodType<GitTreeWriteInput> = z.object({
  base: z.string().optional().describe("The commit or the tree to start from. Without it, the new tree has only the entries"),
  entries: z
    .array(
      z.object({
        path: z.string().describe("The path of the file from the top of the repository"),
        content: z.string().optional().describe("The new text of the file"),
        hash: z.string().regex(FULL_HASH).optional().describe("The full hash of a file content (blob) that the repository has"),
        remove: z.boolean().optional().describe("True removes the file from the tree. A folder is refused, and a path that the base does not have changes nothing"),
        mode: z.enum(["100644", "100755", "120000"]).optional().describe("The mode: a file (default), a program or a symbolic link"),
      }),
    )
    .describe("The changed files. Each one has exactly one of content, hash and remove"),
  cwd: z.string().optional().describe("Working directory"),
});

export interface GitTreeCommitInput {
  tree: string;
  parents?: string[] | undefined;
  message: string;
  cwd?: string | undefined;
}

export interface GitTreeCommitOutput {
  /** The hash of the new commit */
  hash: string;
  tree: string;
  parents: string[];
}

export const GitTreeCommitInputSchema: z.ZodType<GitTreeCommitInput> = z.object({
  tree: z.string().describe("The tree of the commit, for example the tree of git.tree.write"),
  parents: z.array(z.string()).optional().describe("The parent commits, the first parent first. Without it, the commit is a first commit"),
  message: z.string().min(1).describe("The commit message"),
  cwd: z.string().optional().describe("Working directory"),
});

export interface GitRefUpdateInput {
  ref: string;
  hash: string;
  /** The value that the ref must have. Null means that the ref must not exist */
  old: string | null;
  message?: string | undefined;
  cwd?: string | undefined;
}

export interface GitRefUpdateOutput {
  ref: string;
  /** False when the ref did not have the expected old value: nothing changed */
  updated: boolean;
  /** The value of the ref after the call, or null when it does not exist */
  hash: string | null;
}

export const GitRefUpdateInputSchema: z.ZodType<GitRefUpdateInput> = z.object({
  ref: z.string().startsWith("refs/").describe("The full name of the ref, for example refs/heads/main"),
  hash: z.string().describe("The commit that the ref gets"),
  old: z.string().regex(FULL_HASH).nullable().describe("The full hash that the ref must have. Null means that the ref must not exist"),
  message: z.string().optional().describe("The message of the reflog"),
  cwd: z.string().optional().describe("Working directory"),
});

export const GitTagDeleteInputSchema: z.ZodObject<{
  name: z.ZodString;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  name: z.string().describe("The tag name"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitTagDeleteInput = z.infer<typeof GitTagDeleteInputSchema>;

export interface GitTagDeleteOutput {
  name: string;
  /** The object of the deleted tag: a tag object or a commit */
  hash: string;
}

// =============================================================================
// git.revParse Types - The hash or the name of a ref (roadmap R40)
// =============================================================================

export const GitRevParseInputSchema: z.ZodObject<{
  ref: z.ZodOptional<z.ZodString>;
  abbrevRef: z.ZodOptional<z.ZodBoolean>;
  short: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  ref: z.string().optional().describe("The ref, for example HEAD, main, v1.0 or HEAD~2 (default: HEAD)"),
  abbrevRef: z.boolean().optional().describe("Give the short name of the ref, for example main for HEAD (default: false). The call fails for a hash, because it has no name"),
  short: z.boolean().optional().describe("Give the short hash (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRevParseInput = z.infer<typeof GitRevParseInputSchema>;

export interface GitRevParseOutput {
  ref: string;
  /** The hash, the short hash or the short name */
  value: string;
}

// =============================================================================
// git.reset Types - Move HEAD, and reset the index or the working tree (roadmap R40)
// =============================================================================

export const GitResetInputSchema: z.ZodObject<{
  ref: z.ZodOptional<z.ZodString>;
  mode: z.ZodOptional<z.ZodEnum<{ soft: "soft"; mixed: "mixed"; hard: "hard"; merge: "merge"; keep: "keep" }>>;
  paths: z.ZodOptional<z.ZodArray<z.ZodString>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  ref: z.string().optional().describe("The commit (default: HEAD)"),
  mode: z
    .enum(["soft", "mixed", "hard", "merge", "keep"])
    .optional()
    .describe("soft keeps the index, mixed resets the index, hard also resets the working tree (default: mixed)"),
  paths: z.array(z.string()).optional().describe("Reset only these paths in the index. HEAD does not move. Only the mode mixed accepts paths"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitResetInput = z.infer<typeof GitResetInputSchema>;

export interface GitResetOutput {
  ref: string;
  mode: "soft" | "mixed" | "hard" | "merge" | "keep";
  /** HEAD after the reset. It is empty in a repository with no commit */
  hash: string;
}

// =============================================================================
// git.restore Types - Restore files of the working tree or the index (roadmap R40)
// =============================================================================

export const GitRestoreInputSchema: z.ZodObject<{
  paths: z.ZodArray<z.ZodString>;
  source: z.ZodOptional<z.ZodString>;
  staged: z.ZodOptional<z.ZodBoolean>;
  worktree: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  paths: z.array(z.string()).min(1).describe("The paths to restore: files or folders. A path is no pattern, so page-[id].ts names only that file"),
  source: z.string().optional().describe("The commit to restore from (default: the index for the working tree, HEAD for the index)"),
  staged: z.boolean().optional().describe("Restore the index: this unstages the changes (default: false)"),
  worktree: z.boolean().optional().describe("Restore the working tree (default: true without staged, false with staged)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRestoreInput = z.infer<typeof GitRestoreInputSchema>;

export interface GitRestoreOutput {
  /** The paths of the input */
  restored: string[];
}

// =============================================================================
// git.merge Types - Merge into the current branch (roadmap R40)
// =============================================================================

export const GitMergeInputSchema: z.ZodObject<{
  ref: z.ZodString;
  fastForward: z.ZodOptional<z.ZodEnum<{ auto: "auto"; only: "only"; never: "never" }>>;
  message: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  ref: z.string().describe("The branch or the commit to merge"),
  fastForward: z
    .enum(["auto", "only", "never"])
    .optional()
    .describe("auto: a fast-forward when possible. only: fail without a fast-forward. never: always a merge commit (default: auto)"),
  message: z.string().optional().describe("The message of the merge commit (default: the message of git)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitMergeInput = z.infer<typeof GitMergeInputSchema>;

export interface GitMergeOutput {
  ref: string;
  /** HEAD after the call */
  hash: string;
  /** True when the branch moved to the ref without a merge commit */
  fastForward: boolean;
  /** True when the branch has the ref already: nothing changed */
  upToDate: boolean;
  /** True when the merge stopped on conflicts: resolve them and commit, or call git.merge.abort */
  conflict: boolean;
  /** The files with conflicts */
  conflicts?: string[] | undefined;
}

export const GitMergeAbortInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  cwd: z.string().optional().describe("Working directory"),
});

export type GitMergeAbortInput = z.infer<typeof GitMergeAbortInputSchema>;

export interface GitMergeAbortOutput {
  aborted: boolean;
  /** HEAD after the call */
  hash: string;
}

export const GitMergeProbeInputSchema: z.ZodObject<{
  owner: z.ZodString;
  repo: z.ZodString;
  number: z.ZodNumber;
  base: z.ZodString;
  head: z.ZodString;
  cache: z.ZodString;
  url: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  owner: z.string().describe("The owner of the repository on GitHub"),
  repo: z.string().describe("The name of the repository"),
  number: z.number().int().min(1).describe("The number of the pull request"),
  base: z.string().describe("The name of the base branch"),
  head: z.string().describe("The full id of the head commit of the pull request"),
  cache: z.string().describe("The folder of the bare caches. Each repository gets the folder <owner>/<repo>.git in it"),
  url: z.string().optional().describe("The URL to fetch (default: the repository on GitHub)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitMergeProbeInput = z.infer<typeof GitMergeProbeInputSchema>;

/** The result of a merge test: a clean merge, or the paths with a conflict */
export type GitMergeProbeOutput = ({ conflict: false } | { conflict: true; conflicts: string[] }) & {
  /** The head that the pull request has on GitHub, when it is not the head of the input */
  movedTo?: string | undefined;
};

const MOVED_TO = z.string().optional().describe("The head that the pull request has on GitHub, when it is not the head of the input. The test used the head of the input");

export const GitMergeProbeOutputSchema: z.ZodType<GitMergeProbeOutput> = z.discriminatedUnion("conflict", [
  z.looseObject({ conflict: z.literal(false).describe("False when the pull request merges with no conflict"), movedTo: MOVED_TO }),
  z.looseObject({
    conflict: z.literal(true).describe("True when the merge has a conflict"),
    conflicts: z.array(z.string()).describe("The files with conflicts"),
    movedTo: MOVED_TO,
  }),
]);

/** The members that a join or its check could not read */
const MEMBER_FAULTS = z
  .array(z.looseObject({ name: z.string(), reason: z.string() }))
  .optional()
  .describe("The members that git could not read, with the reasons. Only a call with leaveFaults gives it");

const LEAVE_FAULTS = z.boolean().optional().describe("With true, a member with a wrong name stays out and is in faults. The default is an error for the whole call");

export const GitJoinMakeInputSchema: z.ZodObject<{
  base: z.ZodString;
  members: z.ZodArray<z.ZodObject<{ head: z.ZodString; name: z.ZodOptional<z.ZodString> }>>;
  branch: z.ZodOptional<z.ZodString>;
  leaveFaults: z.ZodOptional<z.ZodBoolean>;
  refuseMergeDrivers: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  base: z.string().min(1).describe("The commit or the ref that the join starts from, for example origin/main"),
  members: z
    .array(
      z.object({
        head: z.string().min(1).describe("The commit or the ref of the head of the branch"),
        name: z.string().min(1).optional().describe("The name of the branch in the answer and in the merge commit (default: head)"),
      }),
    )
    .min(1)
    .describe("The branches to join, in the order of their merges"),
  branch: z.string().min(1).optional().describe("The short name of the new branch. With no name, the join is a commit that no branch has"),
  leaveFaults: LEAVE_FAULTS,
  refuseMergeDrivers: z.boolean().optional().describe("With true, the join refuses a repository whose configuration names a merge program, because git starts it"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitJoinMakeInput = z.infer<typeof GitJoinMakeInputSchema>;

export type GitJoinMakeOutput = BranchJoinResult;

export const GitJoinMakeOutputSchema: z.ZodType<GitJoinMakeOutput> = z.looseObject({
  base: z.string().describe("The hash of the base"),
  head: z.string().describe("The hash of the join. It is the base when no branch merged"),
  branch: z.string().nullable().describe("The new branch, or null when the call made none"),
  members: z.array(
    z.discriminatedUnion("outcome", [
      z.looseObject({ name: z.string(), head: z.string(), outcome: z.literal("joined"), commit: z.string().describe("The hash of the merge commit") }),
      z.looseObject({ name: z.string(), head: z.string(), outcome: z.literal("present").describe("The join has the commits of the branch already") }),
      z.looseObject({ name: z.string(), head: z.string(), outcome: z.literal("conflict"), conflicts: z.array(z.string()).describe("The files with a conflict") }),
    ]),
  ),
  left: z.number().describe("The count of the branches that stay out"),
  faults: MEMBER_FAULTS,
});

export const GitJoinCheckInputSchema: z.ZodObject<{
  target: z.ZodString;
  join: z.ZodOptional<z.ZodString>;
  members: z.ZodArray<z.ZodObject<{ head: z.ZodString; base: z.ZodOptional<z.ZodString>; name: z.ZodOptional<z.ZodString> }>>;
  exclude: z.ZodOptional<z.ZodArray<z.ZodString>>;
  limits: z.ZodOptional<z.ZodObject<{ share: z.ZodOptional<z.ZodNumber>; fileLines: z.ZodOptional<z.ZodNumber>; fileShare: z.ZodOptional<z.ZodNumber>; historyFiles: z.ZodOptional<z.ZodNumber>; removals: z.ZodOptional<z.ZodNumber> }>>;
  leaveFaults: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  target: z.string().min(1).describe("The commit or the ref whose files must have the lines, for example origin/main"),
  join: z.string().min(1).optional().describe("The commit or the ref whose history must have the head of each member (default: the target). After a squash merge, give the head of the join"),
  members: z
    .array(
      z.object({
        head: z.string().min(1).describe("The commit or the ref of the head of the member"),
        base: z.string().min(1).optional().describe("The branch that the member started from (default: the target). After a merge with a merge commit, give the base from before it"),
        name: z.string().optional().describe("The name of the member in the answer (default: head)"),
      }),
    )
    .min(1)
    .describe("The branches that the join has"),
  exclude: z.array(z.string().min(1)).optional().describe("The glob patterns of files that are no code, from the top of the repository, for example pnpm-lock.yaml"),
  limits: z
    .object({
      share: z.number().min(0).max(1).optional().describe("The share of missing lines that gives a hold (default: 0.1)"),
      fileLines: z.number().int().min(1).optional().describe("The fewest added lines of a file for the limit of one file (default: 20)"),
      fileShare: z.number().min(0).max(1).optional().describe("The share of missing lines of one file that gives a hold (default: 0.5)"),
      historyFiles: z.number().int().min(0).optional().describe("The count of the files whose history the check reads (default: 8)"),
      removals: z.number().int().min(0).optional().describe("The most commits that the answer names for a member (default: 3)"),
    })
    .optional()
    .describe("The limits of the check"),
  leaveFaults: LEAVE_FAULTS,
  cwd: z.string().optional().describe("Working directory"),
});

export type GitJoinCheckInput = z.infer<typeof GitJoinCheckInputSchema>;

export type GitJoinCheckOutput = JoinCheckResult;

export const GitJoinCheckOutputSchema: z.ZodType<GitJoinCheckOutput> = z.looseObject({
  target: z.string().describe("The hash of the target"),
  join: z.string().describe("The hash of the join"),
  members: z.array(
    z.looseObject({
      name: z.string().describe("The name of the member"),
      head: z.string().describe("The hash of the head"),
      added: z.number().describe("The count of the added lines that the check compared"),
      missing: z.number().describe("The count of the added lines that the target does not have"),
      share: z.number().describe("The missing part of the added lines, from 0 to 1"),
      files: z.array(z.looseObject({ path: z.string(), added: z.number(), missing: z.number(), onTarget: z.boolean().describe("True when the target has a file at this path") })).describe("The files with a missing line, the most first"),
      removals: z.array(z.looseObject({ commit: z.string(), subject: z.string(), lines: z.number() })).describe("The commits after the head that took the missing lines out"),
      holds: z.array(z.string()).describe("The reasons to keep the member open. With none, the target has its content"),
    }),
  ),
  held: z.number().describe("The count of the members with a hold. A member in faults has one too"),
  faults: MEMBER_FAULTS,
});

// =============================================================================
// git.rebase.* Types - A rebase that is not interactive (roadmap R40)
// =============================================================================

export const GitRebaseInputSchema: z.ZodObject<{
  upstream: z.ZodString;
  onto: z.ZodOptional<z.ZodString>;
  branch: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  upstream: z.string().describe("The branch or the commit to rebase on"),
  onto: z.string().optional().describe("The new base of the commits, when it is not the upstream"),
  branch: z.string().optional().describe("The branch to rebase. Git checks it out first (default: the current branch)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRebaseInput = z.infer<typeof GitRebaseInputSchema>;

export interface GitRebaseOutput {
  /** HEAD after the call */
  hash: string;
  /** True when the rebase is complete */
  completed: boolean;
  /** True when the branch had nothing to rebase: nothing changed */
  upToDate: boolean;
  /** True when the rebase stopped on conflicts: resolve them, then call git.rebase.continue or git.rebase.abort */
  conflict: boolean;
  /** The files with conflicts */
  conflicts?: string[] | undefined;
}

export const GitRebaseContinueInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRebaseContinueInput = z.infer<typeof GitRebaseContinueInputSchema>;

/** git.rebase.continue gives the result of git.rebase. */
export type GitRebaseContinueOutput = GitRebaseOutput;

export const GitRebaseAbortInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  cwd: z.string().optional().describe("Working directory"),
});

export type GitRebaseAbortInput = z.infer<typeof GitRebaseAbortInputSchema>;

export interface GitRebaseAbortOutput {
  aborted: boolean;
  /** HEAD after the call: the branch as it was before the rebase */
  hash: string;
}

// =============================================================================
// git.worktree.* Types - Working trees (roadmap R40)
// =============================================================================

export const GitWorktreeListInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  cwd: z.string().optional().describe("Working directory"),
});

export type GitWorktreeListInput = z.infer<typeof GitWorktreeListInputSchema>;

export interface GitWorktreeInfo {
  /** The absolute path of the working tree */
  path: string;
  /** The commit that is checked out */
  head?: string | undefined;
  /** The branch that is checked out */
  branch?: string | undefined;
  detached: boolean;
  bare: boolean;
  locked: boolean;
  /** True when the folder of the working tree is gone */
  prunable: boolean;
}

export interface GitWorktreeListOutput {
  worktrees: GitWorktreeInfo[];
}

export const GitWorktreeAddInputSchema: z.ZodObject<{
  path: z.ZodString;
  ref: z.ZodOptional<z.ZodString>;
  branch: z.ZodOptional<z.ZodString>;
  detach: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  path: z.string().describe("The folder of the new working tree. It must not exist, or it must be empty"),
  ref: z.string().optional().describe("The branch or the commit to check out (default: HEAD)"),
  branch: z.string().optional().describe("Make this new branch at the ref, and check it out"),
  detach: z.boolean().optional().describe("Check out the commit of the ref without a branch (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitWorktreeAddInput = z.infer<typeof GitWorktreeAddInputSchema>;

export interface GitWorktreeAddOutput {
  /** The absolute path of the new working tree */
  path: string;
  /** The commit that is checked out */
  head: string;
  /** The branch that is checked out, if there is one */
  branch?: string | undefined;
}

export const GitWorktreeRemoveInputSchema: z.ZodObject<{
  path: z.ZodString;
  force: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  path: z.string().describe("The folder of the working tree"),
  force: z.boolean().optional().describe("Remove it also with changes that are not committed. They are lost (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitWorktreeRemoveInput = z.infer<typeof GitWorktreeRemoveInputSchema>;

export interface GitWorktreeRemoveOutput {
  /** The absolute path of the removed working tree */
  path: string;
}

export const GitWorktreeUnlinkInputSchema: z.ZodObject<{
  path: z.ZodString;
  dryRun: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  path: z.string().describe("The folder of the working tree"),
  dryRun: z.boolean().optional().describe("Remove nothing, and give the links that a call removes (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitWorktreeUnlinkInput = z.infer<typeof GitWorktreeUnlinkInputSchema>;

export interface GitWorktreeUnlinkOutput {
  /** The full path of the working tree */
  path: string;
  /** The links that the call removed. With `dryRun`, the links that it found */
  removed: { path: string; target: string }[];
  /** The reason that the call did nothing, for example a folder that is no linked worktree */
  refusal?: string | undefined;
}

export const GitWorktreeUnlinkOutputSchema: z.ZodType<GitWorktreeUnlinkOutput> = z.looseObject({
  path: z.string().describe("The full path of the working tree"),
  removed: z
    .array(z.looseObject({ path: z.string().describe("The path of the link"), target: z.string().describe("The path that the link names") }))
    .describe("The links that the call removed. With dryRun, the links that it found"),
  refusal: z.string().optional().describe("The reason that the call did nothing"),
});

// =============================================================================
// git.push.repo Types - The repository of a push
// =============================================================================

export const GitPushRepoInputSchema: z.ZodObject<{
  remote: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  remote: z.string().optional().describe("The remote of the push (default: the push remote of the branch)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitPushRepoInput = z.infer<typeof GitPushRepoInputSchema>;

export interface GitPushRepoOutput {
  /** The repository (`<owner>/<name>`). It is missing when there is no one sure answer */
  repo?: string | undefined;
}

export const GitPushRepoOutputSchema: z.ZodType<GitPushRepoOutput> = z.looseObject({
  repo: z.string().optional().describe("The repository (owner/name). It is missing for an unknown remote, a different host, or two repositories"),
});

// =============================================================================
// git.branch.* Types - Branches (roadmap R40). They replace git.branch.
// =============================================================================

export const GitBranchListInputSchema: z.ZodObject<{
  remote: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  remote: z.boolean().optional().describe("Also list the remote-tracking branches (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitBranchListInput = z.infer<typeof GitBranchListInputSchema>;

export interface GitBranchListOutput {
  branches: GitBranchInfo[];
  /** The current branch ("HEAD" when detached). A repository without commits has it too. */
  current: string;
}

export const GitBranchAddInputSchema: z.ZodObject<{
  name: z.ZodString;
  startPoint: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  name: z.string().describe("The branch name"),
  startPoint: z.string().optional().describe("The commit of the new branch (default: HEAD)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitBranchAddInput = z.infer<typeof GitBranchAddInputSchema>;

export interface GitBranchAddOutput {
  name: string;
  /** The commit of the new branch */
  hash: string;
}

export const GitBranchDeleteInputSchema: z.ZodObject<{
  name: z.ZodString;
  force: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  name: z.string().describe("The branch name"),
  force: z.boolean().optional().describe("Delete it also when it is not merged. Its commits can be lost (default: false)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitBranchDeleteInput = z.infer<typeof GitBranchDeleteInputSchema>;

export interface GitBranchDeleteOutput {
  name: string;
  /** The last commit of the deleted branch: git.branch.add with it makes the branch again */
  hash: string;
}

// =============================================================================
// Output schemas of the procedures of roadmap R40
// =============================================================================

export const GitShowOutputSchema: z.ZodType<GitShowOutput> = z.looseObject({
  ref: z.string().describe("The ref of the input"),
  hash: z.string().describe("The hash of the commit"),
  shortHash: z.string().optional().describe("The short hash"),
  author: z.string().optional().describe("The author name"),
  email: z.string().optional().describe("The author email"),
  date: z.string().optional().describe("The author date"),
  message: z.string().optional().describe("The subject of the commit message"),
  body: z.string().optional().describe("The commit message after the subject"),
  files: z.array(diffFile).optional().describe("The changed files, against the first parent"),
  additions: z.number().optional().describe("The added lines of all files"),
  deletions: z.number().optional().describe("The deleted lines of all files"),
  diff: z.string().optional().describe("The text of the diff"),
  path: z.string().optional().describe("With path: the file"),
  content: z.string().optional().describe("With path: the content of the file at the commit. A file that is not UTF-8 is in base64"),
  encoding: z.literal("base64").optional().describe("With path: the encoding of content, when it is not UTF-8 text"),
  binary: z.boolean().optional().describe("With path: true for a file that is not UTF-8 text"),
});

export const GitBlameOutputSchema: z.ZodType<GitBlameOutput> = z.looseObject({
  path: z.string().describe("The file"),
  lines: z
    .array(
      z.looseObject({
        line: z.number().describe("The line number (1 is the first line)"),
        hash: z.string().describe("The commit that last changed the line (zeros when it is not committed)"),
        author: z.string().describe("The author name"),
        email: z.string().describe("The author email"),
        date: z.string().describe("The author date, as an ISO 8601 string. It is empty for a time that is no date"),
        summary: z.string().describe("The subject of the commit"),
        content: z.string().describe("The text of the line"),
      })
    )
    .describe("The lines of the file"),
});

export const GitTagListOutputSchema: z.ZodType<GitTagListOutput> = z.looseObject({
  tags: z
    .array(
      z.looseObject({
        name: z.string().describe("The tag name"),
        hash: z.string().describe("The commit of the tag"),
        annotated: z.boolean().describe("True for an annotated tag"),
        message: z.string().optional().describe("For an annotated tag: the subject of its message"),
      })
    )
    .describe("The tags, sorted by name"),
});

export const GitTagAddOutputSchema: z.ZodType<GitTagAddOutput> = z.looseObject({
  name: z.string().describe("The tag name"),
  hash: z.string().describe("The commit of the tag"),
  annotated: z.boolean().describe("True for an annotated tag"),
});

export const GitTagDeleteOutputSchema: z.ZodType<GitTagDeleteOutput> = z.looseObject({
  name: z.string().describe("The tag name"),
  hash: z.string().describe("The object of the deleted tag"),
});

export const GitRevParseOutputSchema: z.ZodType<GitRevParseOutput> = z.looseObject({
  ref: z.string().describe("The ref of the input"),
  value: z.string().describe("The hash, the short hash or the short name"),
});

export const GitResetOutputSchema: z.ZodType<GitResetOutput> = z.looseObject({
  ref: z.string().describe("The commit of the reset"),
  mode: z.enum(["soft", "mixed", "hard", "merge", "keep"]).describe("The mode of the reset"),
  hash: z.string().describe("HEAD after the reset. It is empty in a repository with no commit"),
});

export const GitRestoreOutputSchema: z.ZodType<GitRestoreOutput> = z.looseObject({
  restored: z.array(z.string()).describe("The paths of the input"),
});

export const GitMergeOutputSchema: z.ZodType<GitMergeOutput> = z.looseObject({
  ref: z.string().describe("The ref of the input"),
  hash: z.string().describe("HEAD after the call"),
  fastForward: z.boolean().describe("True for a fast-forward"),
  upToDate: z.boolean().describe("True when nothing changed"),
  conflict: z.boolean().describe("True when the merge stopped on conflicts"),
  conflicts: z.array(z.string()).optional().describe("The files with conflicts"),
});

export const GitMergeAbortOutputSchema: z.ZodType<GitMergeAbortOutput> = z.looseObject({
  aborted: z.boolean().describe("True when the merge was stopped"),
  hash: z.string().describe("HEAD after the call"),
});

export const GitRebaseOutputSchema: z.ZodType<GitRebaseOutput> = z.looseObject({
  hash: z.string().describe("HEAD after the call"),
  completed: z.boolean().describe("True when the rebase is complete"),
  upToDate: z.boolean().describe("True when nothing changed"),
  conflict: z.boolean().describe("True when the rebase stopped on conflicts"),
  conflicts: z.array(z.string()).optional().describe("The files with conflicts"),
});

export const GitRebaseContinueOutputSchema: z.ZodType<GitRebaseContinueOutput> = GitRebaseOutputSchema;

export const GitRebaseAbortOutputSchema: z.ZodType<GitRebaseAbortOutput> = z.looseObject({
  aborted: z.boolean().describe("True when the rebase was stopped"),
  hash: z.string().describe("HEAD after the call"),
});

export const GitWorktreeListOutputSchema: z.ZodType<GitWorktreeListOutput> = z.looseObject({
  worktrees: z
    .array(
      z.looseObject({
        path: z.string().describe("The absolute path of the working tree"),
        head: z.string().optional().describe("The commit that is checked out"),
        branch: z.string().optional().describe("The branch that is checked out"),
        detached: z.boolean().describe("True without a branch"),
        bare: z.boolean().describe("True for the bare repository"),
        locked: z.boolean().describe("True when the working tree is locked"),
        prunable: z.boolean().describe("True when the folder of the working tree is gone"),
      })
    )
    .describe("The working trees: the main one first"),
});

export const GitWorktreeAddOutputSchema: z.ZodType<GitWorktreeAddOutput> = z.looseObject({
  path: z.string().describe("The absolute path of the new working tree"),
  head: z.string().describe("The commit that is checked out"),
  branch: z.string().optional().describe("The branch that is checked out"),
});

export const GitWorktreeRemoveOutputSchema: z.ZodType<GitWorktreeRemoveOutput> = z.looseObject({
  path: z.string().describe("The absolute path of the removed working tree"),
});

export const GitBranchListOutputSchema: z.ZodType<GitBranchListOutput> = z.looseObject({
  branches: z.array(branchInfo).describe("The branches"),
  current: z.string().describe('The current branch ("HEAD" when detached)'),
});

// =============================================================================
// git.objects.read, git.mergeFile and git.sharedTree.check Types
// =============================================================================

export const GitObjectsReadInputSchema: z.ZodObject<{
  names: z.ZodArray<z.ZodString>;
  encoding: z.ZodOptional<z.ZodEnum<{ utf8: "utf8"; base64: "base64" }>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  names: z.array(z.string()).describe("The names of the objects, for example HEAD:<path>, a commit or the hash of a blob. One start of git reads all of them"),
  encoding: z.enum(["utf8", "base64"]).optional().describe("The encoding of the content (default: utf8). Use base64 for content that is no text"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitObjectsReadInput = z.infer<typeof GitObjectsReadInputSchema>;

/** One object of git.objects.read. A name that the repository does not have gives `found: false` and no other field. */
export interface GitObjectRead {
  name: string;
  found: boolean;
  type?: string | undefined;
  hash?: string | undefined;
  size?: number | undefined;
  content?: string | undefined;
}

export interface GitObjectsReadOutput {
  objects: GitObjectRead[];
}

export const GitObjectsReadOutputSchema: z.ZodType<GitObjectsReadOutput> = z.looseObject({
  objects: z
    .array(
      z.looseObject({
        name: z.string().describe("The name of the input"),
        found: z.boolean().describe("False when the repository does not have the object"),
        type: z.string().optional().describe("The type: blob, tree, commit or tag"),
        hash: z.string().optional().describe("The hash of the object"),
        size: z.number().optional().describe("The size of the content in bytes"),
        content: z.string().optional().describe("The content, in the encoding of the input"),
      })
    )
    .describe("One entry for each different name, in the order of the names"),
});

/** A name in a conflict mark. A mark is one line. */
const MARK_LABEL = z.string().regex(/^[^\r\n\0]*$/);

export const GitMergeFileInputSchema: z.ZodObject<{
  ours: z.ZodString;
  base: z.ZodString;
  theirs: z.ZodString;
  union: z.ZodOptional<z.ZodBoolean>;
  labels: z.ZodOptional<z.ZodObject<{ ours: z.ZodOptional<z.ZodString>; base: z.ZodOptional<z.ZodString>; theirs: z.ZodOptional<z.ZodString> }>>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  ours: z.string().describe("The first text that comes from the base"),
  base: z.string().describe("The text from which the two others come"),
  theirs: z.string().describe("The second text that comes from the base"),
  union: z.boolean().optional().describe("Keep the lines of both texts at a conflict, as merge=union of .gitattributes does (default: false)"),
  labels: z
    .object({ ours: MARK_LABEL.optional(), base: MARK_LABEL.optional(), theirs: MARK_LABEL.optional() })
    .optional()
    .describe("The names of the texts in the conflict marks (default: ours, base and theirs)"),
  cwd: z.string().optional().describe("Working directory"),
});

export type GitMergeFileInput = z.infer<typeof GitMergeFileInputSchema>;

/** The merge of three texts. With a conflict, the text has the conflict marks of git. The count of the conflicts stops at 127. */
export type GitMergeFileOutput = { conflict: false; text: string } | { conflict: true; conflicts: number; text: string };

export const GitMergeFileOutputSchema: z.ZodType<GitMergeFileOutput> = z.discriminatedUnion("conflict", [
  z.looseObject({ conflict: z.literal(false).describe("False when git merged the texts"), text: z.string().describe("The merged text") }),
  z.looseObject({
    conflict: z.literal(true).describe("True when the two texts change the same lines"),
    conflicts: z.number().describe("The count of the conflicts. Git counts to 127, so 127 is 127 or more"),
    text: z.string().describe("The merged text, with conflict marks"),
  }),
]);

export const GitSharedTreeCheckInputSchema: z.ZodObject<{
  args: z.ZodArray<z.ZodString>;
}> = z.object({
  args: z.array(z.string()).describe("The arguments after git, for example reset and --hard. The command does not run"),
});

export type GitSharedTreeCheckInput = z.infer<typeof GitSharedTreeCheckInputSchema>;

export type GitSharedTreeCheckOutput = { command: string; safe: true } | { command: string; safe: false; reason: string };

export const GitSharedTreeCheckOutputSchema: z.ZodType<GitSharedTreeCheckOutput> = z.discriminatedUnion("safe", [
  z.looseObject({ command: z.string().describe("The git command of the arguments"), safe: z.literal(true).describe("True when the command does not move, hide or replace uncommitted files") }),
  z.looseObject({
    command: z.string().describe("The git command of the arguments"),
    safe: z.literal(false).describe("False when the command can change the uncommitted files of other processes"),
    reason: z.string().describe("The reason as a text"),
  }),
]);

export const GitChangeNotesInputSchema: z.ZodObject<{
  ref: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** The branch or the commit to read (default: HEAD) */
  ref: z.string().optional().describe("The branch or the commit to read, for example origin/main (default: HEAD). The call fetches nothing"),
  /** Working directory (defaults to cwd) */
  cwd: z.string().optional().describe("Working directory (defaults to cwd)"),
});

export type GitChangeNotesInput = z.infer<typeof GitChangeNotesInputSchema>;

/** One change note of git.changeNotes */
export interface GitChangeNote {
  path: string;
  addedAt: string;
  packages: string[];
}

export interface GitChangeNotesOutput {
  notes: GitChangeNote[];
  oldest?: (GitChangeNote & { ageMs: number }) | undefined;
}

const CHANGE_NOTE_FIELDS = {
  path: z.string().describe("The path of the note from the top of the repository"),
  addedAt: z.string().describe("The time when the note came to the branch, in UTC"),
  packages: z.array(z.string()).describe("The packages that get a new version from the note. An empty note has none"),
};

export const GitChangeNotesOutputSchema: z.ZodType<GitChangeNotesOutput> = z.looseObject({
  notes: z.array(z.looseObject(CHANGE_NOTE_FIELDS)).describe("The change notes that wait for a release, also the empty ones"),
  oldest: z
    .looseObject({ ...CHANGE_NOTE_FIELDS, ageMs: z.number().describe("The wait of the note until now, in milliseconds") })
    .optional()
    .describe("The note with a package that waits the longest. No field: no note asks for a release"),
});

export const GitTreeWriteOutputSchema: z.ZodType<GitTreeWriteOutput> = z.looseObject({
  tree: z.string().describe("The hash of the new tree"),
  baseTree: z.string().optional().describe("The hash of the base tree. A call with no base has none"),
  changed: z.boolean().describe("False when the new tree is the base tree, so a commit of it is empty"),
  missing: z.array(z.string()).optional().describe("The removed paths that the base does not have"),
});

export const GitTreeCommitOutputSchema: z.ZodType<GitTreeCommitOutput> = z.looseObject({
  hash: z.string().describe("The hash of the new commit"),
  tree: z.string().describe("The hash of its tree"),
  parents: z.array(z.string()).describe("The hashes of its parents"),
});

export const GitRefUpdateOutputSchema: z.ZodType<GitRefUpdateOutput> = z.looseObject({
  ref: z.string().describe("The ref of the input"),
  updated: z.boolean().describe("True when the ref moved. False when it did not have the expected old value"),
  hash: z.string().nullable().describe("The value of the ref after the call, or null when it does not exist"),
});

export const GitBranchAddOutputSchema: z.ZodType<GitBranchAddOutput> = z.looseObject({
  name: z.string().describe("The branch name"),
  hash: z.string().describe("The commit of the new branch"),
});

export const GitBranchDeleteOutputSchema: z.ZodType<GitBranchDeleteOutput> = z.looseObject({
  name: z.string().describe("The branch name"),
  hash: z.string().describe("The last commit of the deleted branch"),
});
