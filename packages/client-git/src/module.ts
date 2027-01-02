/**
 * Module (no side effects): the procedures of this package as data, for `createRegistry()`.
 *
 * Procedure Registration for git operations
 *
 * Registers git.* procedures with the client system.
 * This file is referenced by package.json's client.procedures field.
 */

import { definePackage, createProcedure, pathToKey, type AnyProcedure, type Effects, type FsRootRules, type ProcedureContext, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import { underGitLimits } from "./procedures/git/limits.js";
import { underGitRoot } from "./procedures/git/root.js";
import { gitStatus } from "./procedures/git/status.js";
import { gitAdd } from "./procedures/git/add.js";
import { gitCommit } from "./procedures/git/commit.js";
import { gitPush } from "./procedures/git/push.js";
import { gitPull } from "./procedures/git/pull.js";
import { gitClone } from "./procedures/git/clone.js";
import { gitCheckout } from "./procedures/git/checkout.js";
import { gitBranch } from "./procedures/git/branch.js";
import { gitLog } from "./procedures/git/log.js";
import { gitDiff } from "./procedures/git/diff.js";
import { gitNameStatus } from "./procedures/git/nameStatus.js";
import { gitInit } from "./procedures/git/init.js";
import { gitRemote, gitRemoteSet } from "./procedures/git/remote.js";
import { gitFetch } from "./procedures/git/fetch.js";
import {
  gitHasChanges,
  gitHasStagedChanges,
  gitHasUnstagedChanges,
  gitHasUntrackedFiles,
  gitHasLocalCommits,
  gitIsClean,
} from "./procedures/git/predicates.js";
import {
  gitStashList,
  gitStashPush,
  gitStashPop,
  gitStashApply,
  gitStashDrop,
  gitStashExport,
  gitStashImport,
} from "./procedures/git/stash.js";
import {
  GitStatusInputSchema,
  GitAddInputSchema,
  GitCommitInputSchema,
  GitPushInputSchema,
  GitPullInputSchema,
  GitCloneInputSchema,
  GitCheckoutInputSchema,
  GitBranchInputSchema,
  GitLogInputSchema,
  GitDiffInputSchema,
  GitNameStatusInputSchema,
  type GitStatusInput,
  type GitStatusOutput,
  type GitAddInput,
  type GitAddOutput,
  type GitCommitInput,
  type GitCommitOutput,
  type GitPushInput,
  type GitPushOutput,
  type GitPullInput,
  type GitPullOutput,
  type GitCloneInput,
  type GitCloneOutput,
  type GitCheckoutInput,
  type GitCheckoutOutput,
  type GitBranchInput,
  type GitBranchOutput,
  type GitLogInput,
  type GitLogOutput,
  type GitDiffInput,
  type GitNameStatusInput,
  type GitNameStatusOutput,
  type GitDiffOutput,
  GitInitInputSchema,
  type GitInitInput,
  type GitInitOutput,
  GitRemoteInputSchema,
  type GitRemoteInput,
  GitRemoteSetInputSchema,
  type GitRemoteSetInput,
  type GitRemoteOutput,
  GitFetchInputSchema,
  type GitFetchInput,
  type GitFetchOutput,
  GitPredicateInputSchema,
  type GitPredicateInput,
  type GitPredicateOutput,
  GitStashListInputSchema,
  GitStashPushInputSchema,
  GitStashPopInputSchema,
  GitStashApplyInputSchema,
  GitStashDropInputSchema,
  GitStashExportInputSchema,
  GitStashImportInputSchema,
  type GitStashListInput,
  type GitStashListOutput,
  type GitStashPushInput,
  type GitStashPushOutput,
  type GitStashPopInput,
  type GitStashPopOutput,
  type GitStashApplyInput,
  type GitStashApplyOutput,
  type GitStashDropInput,
  type GitStashDropOutput,
  type GitStashExportInput,
  type GitStashExportOutput,
  type GitStashImportInput,
  type GitStashImportOutput,
  GitStatusOutputSchema,
  GitAddOutputSchema,
  GitCommitOutputSchema,
  GitPushOutputSchema,
  GitPullOutputSchema,
  GitCloneOutputSchema,
  GitCheckoutOutputSchema,
  GitBranchOutputSchema,
  GitLogOutputSchema,
  GitDiffOutputSchema,
  GitNameStatusOutputSchema,
  GitInitOutputSchema,
  GitRemoteOutputSchema,
  GitFetchOutputSchema,
  GitPredicateOutputSchema,
  GitStashListOutputSchema,
  GitStashPushOutputSchema,
  GitStashPopOutputSchema,
  GitStashApplyOutputSchema,
  GitStashDropOutputSchema,
  GitStashExportOutputSchema,
  GitStashImportOutputSchema,
} from "./types.js";
import { gitShow } from "./procedures/git/show.js";
import { gitBlame } from "./procedures/git/blame.js";
import { gitTagList } from "./procedures/git/tag/list.js";
import { gitTagAdd } from "./procedures/git/tag/add.js";
import { gitTagDelete } from "./procedures/git/tag/delete.js";
import { gitRevParse } from "./procedures/git/revParse.js";
import { gitReset } from "./procedures/git/reset.js";
import { gitRestore } from "./procedures/git/restore.js";
import { gitMerge } from "./procedures/git/merge.js";
import { gitMergeAbort } from "./procedures/git/merge/abort.js";
import { gitMergeProbe } from "./procedures/git/merge/probe.js";
import { gitJoinCheck } from "./procedures/git/join/check.js";
import { gitJoinMake } from "./procedures/git/join/make.js";
import { gitRebase } from "./procedures/git/rebase.js";
import { gitRebaseContinue } from "./procedures/git/rebase/continue.js";
import { gitRebaseAbort } from "./procedures/git/rebase/abort.js";
import { gitWorktreeList } from "./procedures/git/worktree/list.js";
import { gitWorktreeAdd } from "./procedures/git/worktree/add.js";
import { gitWorktreeRemove } from "./procedures/git/worktree/remove.js";
import { gitWorktreeUnlink } from "./procedures/git/worktree/unlink.js";
import { gitPushRepo } from "./procedures/git/push/repo.js";
import { gitBranchList } from "./procedures/git/branch/list.js";
import { gitBranchAdd } from "./procedures/git/branch/add.js";
import { gitBranchDelete } from "./procedures/git/branch/delete.js";
import { gitTreeWrite } from "./procedures/git/tree/write.js";
import { gitTreeCommit } from "./procedures/git/tree/commit.js";
import { gitRefUpdate } from "./procedures/git/ref/update.js";
import { gitChangeNotes } from "./procedures/git/changeNotes.js";
import { gitObjectsRead } from "./procedures/git/objects/read.js";
import { gitMergeFile } from "./procedures/git/mergeFile.js";
import { gitSharedTreeCheck } from "./procedures/git/sharedTree/check.js";
import {
  GitShowInputSchema,
  GitShowOutputSchema,
  type GitShowInput,
  type GitShowOutput,
  GitBlameInputSchema,
  GitBlameOutputSchema,
  type GitBlameInput,
  type GitBlameOutput,
  GitTagListInputSchema,
  GitTagListOutputSchema,
  type GitTagListInput,
  type GitTagListOutput,
  GitTagAddInputSchema,
  GitTagAddOutputSchema,
  type GitTagAddInput,
  type GitTagAddOutput,
  GitTagDeleteInputSchema,
  GitTagDeleteOutputSchema,
  type GitTagDeleteInput,
  type GitTagDeleteOutput,
  GitRevParseInputSchema,
  GitRevParseOutputSchema,
  type GitRevParseInput,
  type GitRevParseOutput,
  GitResetInputSchema,
  GitResetOutputSchema,
  type GitResetInput,
  type GitResetOutput,
  GitRestoreInputSchema,
  GitRestoreOutputSchema,
  type GitRestoreInput,
  type GitRestoreOutput,
  GitMergeInputSchema,
  GitMergeOutputSchema,
  type GitMergeInput,
  type GitMergeOutput,
  GitMergeAbortInputSchema,
  GitMergeAbortOutputSchema,
  type GitMergeAbortInput,
  type GitMergeAbortOutput,
  GitMergeProbeInputSchema,
  GitMergeProbeOutputSchema,
  type GitMergeProbeInput,
  type GitMergeProbeOutput,
  GitRebaseInputSchema,
  GitRebaseOutputSchema,
  type GitRebaseInput,
  type GitRebaseOutput,
  GitRebaseContinueInputSchema,
  GitRebaseContinueOutputSchema,
  type GitRebaseContinueInput,
  type GitRebaseContinueOutput,
  GitRebaseAbortInputSchema,
  GitRebaseAbortOutputSchema,
  type GitRebaseAbortInput,
  type GitRebaseAbortOutput,
  GitWorktreeListInputSchema,
  GitWorktreeListOutputSchema,
  type GitWorktreeListInput,
  type GitWorktreeListOutput,
  GitWorktreeAddInputSchema,
  GitWorktreeAddOutputSchema,
  type GitWorktreeAddInput,
  type GitWorktreeAddOutput,
  GitWorktreeRemoveInputSchema,
  GitWorktreeRemoveOutputSchema,
  type GitWorktreeRemoveInput,
  type GitWorktreeRemoveOutput,
  GitWorktreeUnlinkInputSchema,
  GitWorktreeUnlinkOutputSchema,
  type GitWorktreeUnlinkInput,
  type GitWorktreeUnlinkOutput,
  GitPushRepoInputSchema,
  GitPushRepoOutputSchema,
  type GitPushRepoInput,
  type GitPushRepoOutput,
  GitBranchListInputSchema,
  GitBranchListOutputSchema,
  type GitBranchListInput,
  type GitBranchListOutput,
  GitBranchAddInputSchema,
  GitBranchAddOutputSchema,
  type GitBranchAddInput,
  type GitBranchAddOutput,
  GitBranchDeleteInputSchema,
  GitBranchDeleteOutputSchema,
  type GitBranchDeleteInput,
  type GitBranchDeleteOutput,
  GitTreeWriteInputSchema,
  GitTreeWriteOutputSchema,
  type GitTreeWriteInput,
  type GitTreeWriteOutput,
  GitTreeCommitInputSchema,
  GitTreeCommitOutputSchema,
  type GitTreeCommitInput,
  type GitTreeCommitOutput,
  GitRefUpdateInputSchema,
  GitRefUpdateOutputSchema,
  type GitRefUpdateInput,
  type GitRefUpdateOutput,
  GitChangeNotesInputSchema,
  GitChangeNotesOutputSchema,
  type GitChangeNotesInput,
  type GitChangeNotesOutput,
  GitObjectsReadInputSchema,
  GitObjectsReadOutputSchema,
  type GitObjectsReadInput,
  type GitObjectsReadOutput,
  GitMergeFileInputSchema,
  GitMergeFileOutputSchema,
  type GitMergeFileInput,
  type GitMergeFileOutput,
  GitSharedTreeCheckInputSchema,
  GitSharedTreeCheckOutputSchema,
  type GitSharedTreeCheckInput,
  type GitSharedTreeCheckOutput,
  GitJoinCheckInputSchema,
  GitJoinCheckOutputSchema,
  type GitJoinCheckInput,
  type GitJoinCheckOutput,
  GitJoinMakeInputSchema,
  GitJoinMakeOutputSchema,
  type GitJoinMakeInput,
  type GitJoinMakeOutput,
} from "./types.js";

// =============================================================================
// Effects
// =============================================================================

// Git is a fixed program, so the declarations name what git reads and changes, not "process".
// Git can also start programs of the repository: hooks, core.fsmonitor, filters and diff drivers.
// When the capability of a call does not permit process, git starts none of them
// (`underGitLimits()` of `procedures/git/limits.ts`).

/** The effects of a git command that reads the repository and changes nothing. */
const READS_REPOSITORY: Effects = { reads: ["fs"], writes: [] };

/** The effects of a git command that can replace or remove the data of the repository. */
const CHANGES_REPOSITORY: Effects = { reads: ["fs"], writes: ["fs"] };

/**
 * A change that starts the hooks of the repository (commit, push, pull, checkout). A hook is code
 * of the project (husky, for example), so these write process (CAPABILITIES-2026-10). A hook
 * that only the reference-transaction event starts (branch, fetch, stash) is not counted: under
 * a capability without process, these procedures start no hook.
 */
const RUNS_HOOKS: Effects = { reads: ["fs"], writes: ["fs", "process"] };

/**
 * The rules of the git procedures under a root of the files (roadmap R33, tracker item O35). Each
 * git procedure is confined: the working folder `cwd` is in the root, and its default is the root.
 * The handler runs in `underGitRoot()`, so git stays in the root (`procedures/git/root.ts`):
 * - `GIT_CEILING_DIRECTORIES` stops git at the root, so git finds no repository above the root.
 * - The `-c` options turn off the hooks, `core.fsmonitor`, the local transports and the
 *   submodules. The configuration of the system and the global configuration do not apply.
 * - Before the first command in a folder, git examines the repository: a configuration key that
 *   starts a program, a folder outside the root or a submodule is refused.
 */
const IN_A_ROOT: FsRootRules = { cwd: "cwd" };

/** A procedure whose `paths` are pathspecs from the working folder. */
const WITH_PATHSPECS: FsRootRules = { cwd: "cwd", names: ["paths"] };

/** The rules of the procedures that name more than the working folder. The others get `IN_A_ROOT`. */
const ROOT_RULES: Readonly<Record<string, FsRootRules>> = {
  "git.status": WITH_PATHSPECS,
  "git.add": WITH_PATHSPECS,
  "git.commit": WITH_PATHSPECS,
  "git.checkout": WITH_PATHSPECS,
  "git.diff": WITH_PATHSPECS,
  "git.nameStatus": WITH_PATHSPECS,
  "git.stash.push": WITH_PATHSPECS,
  "git.reset": WITH_PATHSPECS,
  "git.restore": WITH_PATHSPECS,
  "git.blame": { cwd: "cwd", names: ["path"] },
  // The URL goes to the network only: the transports file and ext are off under a root
  "git.clone": { cwd: "cwd", names: ["dest"] },
  "git.merge.probe": { cwd: "cwd", names: ["cache"] },
  "git.worktree.add": { cwd: "cwd", names: ["path"] },
  "git.worktree.remove": { cwd: "cwd", names: ["path"] },
  "git.worktree.unlink": { cwd: "cwd", names: ["path"] },
};

/**
 * The procedure with its rules under a root. Its handler runs in `underGitRoot()` with the root of
 * the call (`ctx.fsRoot`), and in `underGitLimits()` with the capability of the call. Without a
 * root and without a capability that limits process, network or fs, the handler runs as before.
 */
function underARoot(procedure: AnyProcedure): AnyProcedure {
  const handler = procedure.handler as ((input: unknown, ctx: ProcedureContext) => Promise<unknown>) | undefined;
  const fsRoot = ROOT_RULES[pathToKey(procedure.path)] ?? IN_A_ROOT;
  return {
    ...procedure,
    metadata: { ...procedure.metadata, fsRoot },
    ...(handler === undefined
      ? {}
      : {
          handler: ((input: unknown, ctx: ProcedureContext) =>
            underGitRoot(ctx?.fsRoot, procedure.path, () => underGitLimits(ctx?.capability, procedure.path, () => handler(input, ctx)))) as AnyProcedure["handler"],
        }),
  };
}

// =============================================================================
// Procedure Definitions
// =============================================================================

const gitStatusProcedure = createProcedure()
  .path(["git", "status"])
  .input(GitStatusInputSchema)
  .output(GitStatusOutputSchema)
  .meta({
    description: "Get git status",
    args: ["paths"],
    shorts: { cwd: "C", short: "s", untrackedFiles: "u" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitStatusInput, ctx): Promise<GitStatusOutput> => {
    return gitStatus(input, ctx);
  })
  .build();

const gitAddProcedure = createProcedure()
  .path(["git", "add"])
  .input(GitAddInputSchema)
  .output(GitAddOutputSchema)
  .meta({
    description: "Stage files",
    args: ["paths"],
    shorts: { all: "A", cwd: "C" },
    output: "json",
    effects: { reads: ["fs"], writes: ["fs"], destructive: false, idempotent: true },
  })
  .handler(async (input: GitAddInput, ctx): Promise<GitAddOutput> => {
    return gitAdd(input, ctx);
  })
  .build();

const gitCommitProcedure = createProcedure()
  .path(["git", "commit"])
  .input(GitCommitInputSchema)
  .output(GitCommitOutputSchema)
  .meta({
    description: "Create commit",
    args: ["message"],
    shorts: { message: "m", all: "a", amend: "A", cwd: "C" },
    output: "json",
    // With `amend`, it replaces the last commit, so it is destructive
    effects: RUNS_HOOKS,
  })
  .handler(async (input: GitCommitInput, ctx): Promise<GitCommitOutput> => {
    return gitCommit(input, ctx);
  })
  .build();

const gitPushProcedure = createProcedure()
  .path(["git", "push"])
  .input(GitPushInputSchema)
  .output(GitPushOutputSchema)
  .meta({
    description: "Push to remote",
    args: [],
    shorts: { remote: "r", branch: "b", force: "f", setUpstream: "u", cwd: "C" },
    output: "json",
    // With `force`, it replaces the commits of the remote. It also writes the remote-tracking ref.
    effects: { reads: ["fs", "network"], writes: ["fs", "network", "process"], idempotent: true },
  })
  .handler(async (input: GitPushInput, ctx): Promise<GitPushOutput> => {
    return gitPush(input, ctx);
  })
  .build();

const gitPullProcedure = createProcedure()
  .path(["git", "pull"])
  .input(GitPullInputSchema)
  .output(GitPullOutputSchema)
  .meta({
    description: "Pull from remote",
    args: [],
    shorts: { remote: "r", branch: "b", rebase: "R", cwd: "C" },
    output: "json",
    // It merges or rebases into the working tree
    effects: { reads: ["fs", "network"], writes: ["fs", "process"], idempotent: true },
  })
  .handler(async (input: GitPullInput, ctx): Promise<GitPullOutput> => {
    return gitPull(input, ctx);
  })
  .build();

const gitCloneProcedure = createProcedure()
  .path(["git", "clone"])
  .input(GitCloneInputSchema)
  .output(GitCloneOutputSchema)
  .meta({
    description: "Clone repository",
    args: ["url"],
    shorts: { dest: "d", branch: "b", depth: "D", cwd: "C" },
    output: "json",
    // The source can be a local path. Git clones only into a new or empty folder.
    effects: { reads: ["fs", "network"], writes: ["fs"], destructive: false, idempotent: true },
  })
  .handler(async (input: GitCloneInput, ctx): Promise<GitCloneOutput> => {
    return gitClone(input, ctx);
  })
  .build();

const gitCheckoutProcedure = createProcedure()
  .path(["git", "checkout"])
  .input(GitCheckoutInputSchema)
  .output(GitCheckoutOutputSchema)
  .meta({
    description: "Checkout branch or files",
    args: ["ref"],
    shorts: { create: "b", cwd: "C" },
    output: "json",
    // It replaces files of the working tree
    effects: { reads: ["fs"], writes: ["fs", "process"], idempotent: true },
  })
  .handler(async (input: GitCheckoutInput, ctx): Promise<GitCheckoutOutput> => {
    return gitCheckout(input, ctx);
  })
  .build();

const gitBranchProcedure = createProcedure()
  .path(["git", "branch"])
  .input(GitBranchInputSchema)
  .output(GitBranchOutputSchema)
  .meta({
    description: "Deprecated: use git.branch.list, git.branch.add or git.branch.delete. Branch operations",
    // Roadmap R40: it stays for one release, and calls the code of the three new procedures
    deprecated: true,
    deprecationMessage: "Use git.branch.list, git.branch.add or git.branch.delete. git.branch goes away in the next release.",
    args: ["name"],
    shorts: { delete: "d", list: "l", remote: "r", cwd: "C" },
    output: "json",
    // It lists, creates or deletes a branch
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
  })
  .handler(async (input: GitBranchInput, ctx): Promise<GitBranchOutput> => {
    return gitBranch(input, ctx);
  })
  .build();

const gitLogProcedure = createProcedure()
  .path(["git", "log"])
  .input(GitLogInputSchema)
  .output(GitLogOutputSchema)
  .meta({
    description: "Show commit log",
    args: [],
    shorts: { count: "n", oneline: "o", ref: "r", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitLogInput, ctx): Promise<GitLogOutput> => {
    return gitLog(input, ctx);
  })
  .build();

const gitDiffProcedure = createProcedure()
  .path(["git", "diff"])
  .input(GitDiffInputSchema)
  .output(GitDiffOutputSchema)
  .meta({
    description: "Show changes",
    args: [],
    shorts: { staged: "s", ref: "r", stat: "S", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitDiffInput, ctx): Promise<GitDiffOutput> => {
    return gitDiff(input, ctx);
  })
  .build();


const gitNameStatusProcedure = createProcedure()
  .path(["git", "nameStatus"])
  .input(GitNameStatusInputSchema)
  .output(GitNameStatusOutputSchema)
  .meta({
    description: "List the changed paths with their status (git diff --name-status -z): renames with their old path, exact paths",
    args: [],
    shorts: { staged: "s", ref: "r", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitNameStatusInput, ctx): Promise<GitNameStatusOutput> => {
    return gitNameStatus(input, ctx);
  })
  .build();

const gitInitProcedure = createProcedure()
  .path(["git", "init"])
  .input(GitInitInputSchema)
  .output(GitInitOutputSchema)
  .meta({
    description: "Initialize a git repository",
    args: [],
    shorts: { cwd: "C", bare: "b", initialBranch: "B" },
    output: "json",
    // It runs `git init` only when the folder has no .git
    effects: { reads: ["fs"], writes: ["fs"], destructive: false, idempotent: true },
  })
  .handler(async (input: GitInitInput, ctx): Promise<GitInitOutput> => {
    return gitInit(input, ctx);
  })
  .build();

const gitRemoteProcedure = createProcedure()
  .path(["git", "remote"])
  .input(GitRemoteInputSchema)
  .output(GitRemoteOutputSchema)
  .meta({
    description: "Get the URL of a remote",
    args: [],
    shorts: { name: "n", cwd: "C" },
    output: "json",
    effects: { reads: ["fs"], writes: [] },
  })
  .handler(async (input: GitRemoteInput, ctx): Promise<GitRemoteOutput> => {
    return gitRemote(input, ctx);
  })
  .build();

const gitRemoteSetProcedure = createProcedure()
  .path(["git", "remote", "set"])
  .input(GitRemoteSetInputSchema)
  .output(GitRemoteOutputSchema)
  .meta({
    description: "Set the URL of a remote, or add the remote",
    args: ["url"],
    shorts: { name: "n", cwd: "C" },
    output: "json",
    // It replaces the URL of the remote in the git configuration
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
  })
  .handler(async (input: GitRemoteSetInput, ctx): Promise<GitRemoteOutput> => {
    return gitRemoteSet(input, ctx);
  })
  .build();

const gitFetchProcedure = createProcedure()
  .path(["git", "fetch"])
  .input(GitFetchInputSchema)
  .output(GitFetchOutputSchema)
  .meta({
    description: "Fetch from remote",
    args: [],
    shorts: { remote: "r", branch: "b", all: "a", prune: "p", cwd: "C" },
    output: "json",
    // With `prune`, it deletes remote-tracking refs
    effects: { reads: ["fs", "network"], writes: ["fs"], idempotent: true },
  })
  .handler(async (input: GitFetchInput, ctx): Promise<GitFetchOutput> => {
    return gitFetch(input, ctx);
  })
  .build();

// =============================================================================
// Predicate Procedures (boolean checks for conditionals)
// =============================================================================

const gitHasChangesProcedure = createProcedure()
  .path(["git", "hasChanges"])
  .input(GitPredicateInputSchema)
  .output(GitPredicateOutputSchema)
  .meta({
    description: "Check if there are any changes (unstaged, staged, or untracked)",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPredicateInput, ctx): Promise<GitPredicateOutput> => {
    return gitHasChanges(input, ctx);
  })
  .build();

const gitHasStagedChangesProcedure = createProcedure()
  .path(["git", "hasStagedChanges"])
  .input(GitPredicateInputSchema)
  .output(GitPredicateOutputSchema)
  .meta({
    description: "Check if there are any staged changes ready to commit",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPredicateInput, ctx): Promise<GitPredicateOutput> => {
    return gitHasStagedChanges(input, ctx);
  })
  .build();

const gitHasUnstagedChangesProcedure = createProcedure()
  .path(["git", "hasUnstagedChanges"])
  .input(GitPredicateInputSchema)
  .output(GitPredicateOutputSchema)
  .meta({
    description: "Check if there are any unstaged changes",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPredicateInput, ctx): Promise<GitPredicateOutput> => {
    return gitHasUnstagedChanges(input, ctx);
  })
  .build();

const gitHasUntrackedFilesProcedure = createProcedure()
  .path(["git", "hasUntrackedFiles"])
  .input(GitPredicateInputSchema)
  .output(GitPredicateOutputSchema)
  .meta({
    description: "Check if there are any untracked files",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPredicateInput, ctx): Promise<GitPredicateOutput> => {
    return gitHasUntrackedFiles(input, ctx);
  })
  .build();

const gitHasLocalCommitsProcedure = createProcedure()
  .path(["git", "hasLocalCommits"])
  .input(GitPredicateInputSchema)
  .output(GitPredicateOutputSchema)
  .meta({
    description: "Check if there are local commits that haven't been pushed",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    // It compares with the local remote-tracking ref and does not fetch
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPredicateInput, ctx): Promise<GitPredicateOutput> => {
    return gitHasLocalCommits(input, ctx);
  })
  .build();

const gitIsCleanProcedure = createProcedure()
  .path(["git", "isClean"])
  .input(GitPredicateInputSchema)
  .output(GitPredicateOutputSchema)
  .meta({
    description: "Check if the working directory is clean",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPredicateInput, ctx): Promise<GitPredicateOutput> => {
    return gitIsClean(input, ctx);
  })
  .build();

// =============================================================================
// Stash Procedures
// =============================================================================

const gitStashListProcedure = createProcedure()
  .path(["git", "stash", "list"])
  .input(GitStashListInputSchema)
  .output(GitStashListOutputSchema)
  .meta({
    description: "List all stashes",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitStashListInput, ctx): Promise<GitStashListOutput> => {
    return gitStashList(input, ctx);
  })
  .build();

const gitStashPushProcedure = createProcedure()
  .path(["git", "stash", "push"])
  .input(GitStashPushInputSchema)
  .output(GitStashPushOutputSchema)
  .meta({
    description: "Push changes to stash",
    args: ["message"],
    shorts: { message: "m", includeUntracked: "u", keepIndex: "k", cwd: "C" },
    output: "json",
    // It removes the changes from the working tree. With `keepIndex`, a second call stashes again.
    effects: CHANGES_REPOSITORY,
  })
  .handler(async (input: GitStashPushInput, ctx): Promise<GitStashPushOutput> => {
    return gitStashPush(input, ctx);
  })
  .build();

const gitStashPopProcedure = createProcedure()
  .path(["git", "stash", "pop"])
  .input(GitStashPopInputSchema)
  .output(GitStashPopOutputSchema)
  .meta({
    description: "Pop stash (apply and remove)",
    args: [],
    shorts: { index: "n", cwd: "C" },
    output: "json",
    effects: CHANGES_REPOSITORY,
  })
  .handler(async (input: GitStashPopInput, ctx): Promise<GitStashPopOutput> => {
    return gitStashPop(input, ctx);
  })
  .build();

const gitStashApplyProcedure = createProcedure()
  .path(["git", "stash", "apply"])
  .input(GitStashApplyInputSchema)
  .output(GitStashApplyOutputSchema)
  .meta({
    description: "Apply stash without removing",
    args: [],
    shorts: { index: "n", cwd: "C" },
    output: "json",
    effects: CHANGES_REPOSITORY,
  })
  .handler(async (input: GitStashApplyInput, ctx): Promise<GitStashApplyOutput> => {
    return gitStashApply(input, ctx);
  })
  .build();

const gitStashDropProcedure = createProcedure()
  .path(["git", "stash", "drop"])
  .input(GitStashDropInputSchema)
  .output(GitStashDropOutputSchema)
  .meta({
    description: "Drop a stash",
    args: [],
    shorts: { index: "n", cwd: "C" },
    output: "json",
    effects: CHANGES_REPOSITORY,
  })
  .handler(async (input: GitStashDropInput, ctx): Promise<GitStashDropOutput> => {
    return gitStashDrop(input, ctx);
  })
  .build();

const gitStashExportProcedure = createProcedure()
  .path(["git", "stash", "export"])
  .input(GitStashExportInputSchema)
  .output(GitStashExportOutputSchema)
  .meta({
    description: "Export stash as patch for snapshot storage",
    args: [],
    shorts: { index: "n", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitStashExportInput, ctx): Promise<GitStashExportOutput> => {
    return gitStashExport(input, ctx);
  })
  .build();

const gitStashImportProcedure = createProcedure()
  .path(["git", "stash", "import"])
  .input(GitStashImportInputSchema)
  .output(GitStashImportOutputSchema)
  .meta({
    description: "Import stash from patch",
    args: ["patch"],
    shorts: { message: "m", includeUntracked: "u", cwd: "C" },
    output: "json",
    // It writes commits and the ref of the stash. It does not read or change the working tree and the index
    effects: CHANGES_REPOSITORY,
  })
  .handler(async (input: GitStashImportInput, ctx): Promise<GitStashImportOutput> => {
    return gitStashImport(input, ctx);
  })
  .build();

// =============================================================================
// Roadmap R40: show, blame, tags, rev-parse, reset, restore, merge, rebase, worktrees, branches
// =============================================================================

/** A new ref (a tag or a branch). Git refuses a ref that exists, so a second call changes nothing. */
const ADDS_REF: Effects = { reads: ["fs"], writes: ["fs"], destructive: false, idempotent: true };

/**
 * A deletion: of a ref, a working tree, or the state of a stopped merge or rebase. A second call
 * fails, and changes nothing.
 */
const DELETES: Effects = { reads: ["fs"], writes: ["fs"], destructive: true, idempotent: true };

const gitShowProcedure = createProcedure()
  .path(["git", "show"])
  .input(GitShowInputSchema)
  .output(GitShowOutputSchema)
  .meta({
    description: "Show a commit (its fields, files and diff), or a file at a commit",
    args: ["ref"],
    shorts: { path: "p", stat: "s", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitShowInput, ctx): Promise<GitShowOutput> => gitShow(input, ctx))
  .build();

const gitBlameProcedure = createProcedure()
  .path(["git", "blame"])
  .input(GitBlameInputSchema)
  .output(GitBlameOutputSchema)
  .meta({
    description: "Show the commit and the author of each line of a file",
    args: ["path"],
    shorts: { ref: "r", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitBlameInput, ctx): Promise<GitBlameOutput> => gitBlame(input, ctx))
  .build();

const gitTagListProcedure = createProcedure()
  .path(["git", "tag", "list"])
  .input(GitTagListInputSchema)
  .output(GitTagListOutputSchema)
  .meta({
    description: "List the tags, with their commits",
    args: ["pattern"],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitTagListInput, ctx): Promise<GitTagListOutput> => gitTagList(input, ctx))
  .build();

const gitTagAddProcedure = createProcedure()
  .path(["git", "tag", "add"])
  .input(GitTagAddInputSchema)
  .output(GitTagAddOutputSchema)
  .meta({
    description: "Make a tag. With a message, the tag is annotated. An existing tag is an error",
    args: ["name", "ref"],
    shorts: { message: "m", cwd: "C" },
    output: "json",
    effects: ADDS_REF,
  })
  .handler(async (input: GitTagAddInput, ctx): Promise<GitTagAddOutput> => gitTagAdd(input, ctx))
  .build();

const gitTagDeleteProcedure = createProcedure()
  .path(["git", "tag", "delete"])
  .input(GitTagDeleteInputSchema)
  .output(GitTagDeleteOutputSchema)
  .meta({
    description: "Delete a tag",
    args: ["name"],
    shorts: { cwd: "C" },
    output: "json",
    effects: DELETES,
  })
  .handler(async (input: GitTagDeleteInput, ctx): Promise<GitTagDeleteOutput> => gitTagDelete(input, ctx))
  .build();

const gitRevParseProcedure = createProcedure()
  .path(["git", "revParse"])
  .input(GitRevParseInputSchema)
  .output(GitRevParseOutputSchema)
  .meta({
    description: "Give the hash or the short name of a ref. An unknown ref is an error",
    args: ["ref"],
    shorts: { abbrevRef: "a", short: "s", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitRevParseInput, ctx): Promise<GitRevParseOutput> => gitRevParse(input, ctx))
  .build();

const gitResetProcedure = createProcedure()
  .path(["git", "reset"])
  .input(GitResetInputSchema)
  .output(GitResetOutputSchema)
  .meta({
    description: "Move HEAD to a commit, and reset the index (mixed) or also the working tree (hard)",
    args: ["ref"],
    shorts: { mode: "m", cwd: "C" },
    output: "json",
    // The mode hard deletes the changes that are not committed. A relative ref (HEAD~1) moves
    // HEAD again at a second call, so it is not idempotent.
    effects: { reads: ["fs"], writes: ["fs"], destructive: true },
  })
  .handler(async (input: GitResetInput, ctx): Promise<GitResetOutput> => gitReset(input, ctx))
  .build();

const gitRestoreProcedure = createProcedure()
  .path(["git", "restore"])
  .input(GitRestoreInputSchema)
  .output(GitRestoreOutputSchema)
  .meta({
    description: "Restore files of the working tree or the index. The changes of the files are lost",
    args: ["paths"],
    shorts: { source: "s", staged: "S", worktree: "W", cwd: "C" },
    output: "json",
    // It replaces the changes of the files. Git starts the post-checkout hook for it.
    effects: { reads: ["fs"], writes: ["fs", "process"], destructive: true, idempotent: true },
  })
  .handler(async (input: GitRestoreInput, ctx): Promise<GitRestoreOutput> => gitRestore(input, ctx))
  .build();

const gitMergeProcedure = createProcedure()
  .path(["git", "merge"])
  .input(GitMergeInputSchema)
  .output(GitMergeOutputSchema)
  .meta({
    description: "Merge a branch or a commit into the current branch. Conflicts give conflict: true",
    args: ["ref"],
    shorts: { message: "m", cwd: "C" },
    output: "json",
    // As git.pull: it changes the working tree, and starts the merge hooks
    effects: { reads: ["fs"], writes: ["fs", "process"], idempotent: true },
  })
  .handler(async (input: GitMergeInput, ctx): Promise<GitMergeOutput> => gitMerge(input, ctx))
  .build();

const gitMergeAbortProcedure = createProcedure()
  .path(["git", "merge", "abort"])
  .input(GitMergeAbortInputSchema)
  .output(GitMergeAbortOutputSchema)
  .meta({
    description: "Stop a merge that has conflicts, and put back the state before it",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    // The resolutions of the conflicts are lost
    effects: DELETES,
  })
  .handler(async (input: GitMergeAbortInput, ctx): Promise<GitMergeAbortOutput> => gitMergeAbort(input, ctx))
  .build();

const gitMergeProbeProcedure = createProcedure()
  .path(["git", "merge", "probe"])
  .input(GitMergeProbeInputSchema)
  .output(GitMergeProbeOutputSchema)
  .meta({
    description: "Test the merge of a pull request into its base branch in a bare cache, and give the files with conflicts. No checkout changes",
    args: ["owner", "repo", "number"],
    shorts: { base: "b", cwd: "C" },
    output: "json",
    // The fetch writes the cache. A second call fetches the same commits, and it changes nothing more
    effects: { reads: ["fs", "network"], writes: ["fs"], destructive: false, idempotent: true },
  })
  .handler(async (input: GitMergeProbeInput, ctx): Promise<GitMergeProbeOutput> => gitMergeProbe(input, ctx))
  .build();

const gitJoinCheckProcedure = createProcedure()
  .path(["git", "join", "check"])
  .input(GitJoinCheckInputSchema)
  .output(GitJoinCheckOutputSchema)
  .meta({
    description: "Prove that a join of branches lost no line: compare the added lines of each member with the target, and name the commits that took lines out",
    args: ["target"],
    shorts: { join: "j", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitJoinCheckInput, ctx): Promise<GitJoinCheckOutput> => gitJoinCheck(input, ctx))
  .build();

const gitJoinMakeProcedure = createProcedure()
  .path(["git", "join", "make"])
  .input(GitJoinMakeInputSchema)
  .output(GitJoinMakeOutputSchema)
  .meta({
    description: "Join many branches on one new branch with no work tree. A branch with a conflict stays out, and the answer names its files",
    args: ["base"],
    shorts: { branch: "b", cwd: "C" },
    output: "json",
    // The join writes new objects and one new branch. A merge can start a merge driver of the repository
    effects: { reads: ["fs"], writes: ["fs", "process"], destructive: false },
  })
  .handler(async (input: GitJoinMakeInput, ctx): Promise<GitJoinMakeOutput> => gitJoinMake(input, ctx))
  .build();

const gitRebaseProcedure = createProcedure()
  .path(["git", "rebase"])
  .input(GitRebaseInputSchema)
  .output(GitRebaseOutputSchema)
  .meta({
    description: "Rebase the current branch on another branch (not interactive). Conflicts give conflict: true",
    args: ["upstream"],
    shorts: { onto: "o", branch: "b", cwd: "C" },
    output: "json",
    // It replaces the commits of the branch, and starts the rebase and checkout hooks
    effects: { reads: ["fs"], writes: ["fs", "process"], destructive: true, idempotent: true },
  })
  .handler(async (input: GitRebaseInput, ctx): Promise<GitRebaseOutput> => gitRebase(input, ctx))
  .build();

const gitRebaseContinueProcedure = createProcedure()
  .path(["git", "rebase", "continue"])
  .input(GitRebaseContinueInputSchema)
  .output(GitRebaseContinueOutputSchema)
  .meta({
    description: "Continue a rebase after the conflicts are resolved and staged",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: { reads: ["fs"], writes: ["fs", "process"], destructive: true },
  })
  .handler(async (input: GitRebaseContinueInput, ctx): Promise<GitRebaseContinueOutput> => gitRebaseContinue(input, ctx))
  .build();

const gitRebaseAbortProcedure = createProcedure()
  .path(["git", "rebase", "abort"])
  .input(GitRebaseAbortInputSchema)
  .output(GitRebaseAbortOutputSchema)
  .meta({
    description: "Stop a rebase, and go back to the branch as it was before the rebase",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    // The resolutions of the conflicts are lost. Git starts no hook for it.
    effects: DELETES,
  })
  .handler(async (input: GitRebaseAbortInput, ctx): Promise<GitRebaseAbortOutput> => gitRebaseAbort(input, ctx))
  .build();

const gitWorktreeListProcedure = createProcedure()
  .path(["git", "worktree", "list"])
  .input(GitWorktreeListInputSchema)
  .output(GitWorktreeListOutputSchema)
  .meta({
    description: "List the working trees of the repository",
    args: [],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitWorktreeListInput, ctx): Promise<GitWorktreeListOutput> => gitWorktreeList(input, ctx))
  .build();

const gitWorktreeAddProcedure = createProcedure()
  .path(["git", "worktree", "add"])
  .input(GitWorktreeAddInputSchema)
  .output(GitWorktreeAddOutputSchema)
  .meta({
    description: "Add a working tree in a new folder",
    args: ["path", "ref"],
    shorts: { branch: "b", detach: "d", cwd: "C" },
    output: "json",
    // Git refuses a folder that is not empty. It starts the post-checkout hook in the new folder.
    effects: { reads: ["fs"], writes: ["fs", "process"], destructive: false, idempotent: true },
  })
  .handler(async (input: GitWorktreeAddInput, ctx): Promise<GitWorktreeAddOutput> => gitWorktreeAdd(input, ctx))
  .build();

const gitWorktreeRemoveProcedure = createProcedure()
  .path(["git", "worktree", "remove"])
  .input(GitWorktreeRemoveInputSchema)
  .output(GitWorktreeRemoveOutputSchema)
  .meta({
    description: "Remove a working tree and its folder",
    args: ["path"],
    shorts: { force: "f", cwd: "C" },
    output: "json",
    // With force, the changes of the working tree are lost
    effects: DELETES,
  })
  .handler(async (input: GitWorktreeRemoveInput, ctx): Promise<GitWorktreeRemoveOutput> => gitWorktreeRemove(input, ctx))
  .build();

const gitWorktreeUnlinkProcedure = createProcedure()
  .path(["git", "worktree", "unlink"])
  .input(GitWorktreeUnlinkInputSchema)
  .output(GitWorktreeUnlinkOutputSchema)
  .meta({
    description: "Remove the node_modules links of a linked worktree that go out of it, before a recursive delete. No target changes",
    args: ["path"],
    shorts: { dryRun: "n", cwd: "C" },
    output: "json",
    effects: DELETES,
  })
  .handler(async (input: GitWorktreeUnlinkInput): Promise<GitWorktreeUnlinkOutput> => gitWorktreeUnlink(input))
  .build();

const gitPushRepoProcedure = createProcedure()
  .path(["git", "push", "repo"])
  .input(GitPushRepoInputSchema)
  .output(GitPushRepoOutputSchema)
  .meta({
    description: "Give the GitHub repository that a push from this folder goes to. No push starts",
    args: ["remote"],
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitPushRepoInput, ctx): Promise<GitPushRepoOutput> => gitPushRepo(input, ctx))
  .build();

const gitBranchListProcedure = createProcedure()
  .path(["git", "branch", "list"])
  .input(GitBranchListInputSchema)
  .output(GitBranchListOutputSchema)
  .meta({
    description: "List the branches, and give the current branch",
    args: [],
    shorts: { remote: "r", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitBranchListInput, ctx): Promise<GitBranchListOutput> => gitBranchList(input, ctx))
  .build();

const gitBranchAddProcedure = createProcedure()
  .path(["git", "branch", "add"])
  .input(GitBranchAddInputSchema)
  .output(GitBranchAddOutputSchema)
  .meta({
    description: "Make a branch. An existing branch is an error",
    args: ["name", "startPoint"],
    shorts: { cwd: "C" },
    output: "json",
    effects: ADDS_REF,
  })
  .handler(async (input: GitBranchAddInput, ctx): Promise<GitBranchAddOutput> => gitBranchAdd(input, ctx))
  .build();

const gitBranchDeleteProcedure = createProcedure()
  .path(["git", "branch", "delete"])
  .input(GitBranchDeleteInputSchema)
  .output(GitBranchDeleteOutputSchema)
  .meta({
    description: "Delete a branch. With force, also a branch that is not merged",
    args: ["name"],
    shorts: { force: "f", cwd: "C" },
    output: "json",
    // With force, the commits of the branch can be lost
    effects: DELETES,
  })
  .handler(async (input: GitBranchDeleteInput, ctx): Promise<GitBranchDeleteOutput> => gitBranchDelete(input, ctx))
  .build();

const gitTreeWriteProcedure = createProcedure()
  .path(["git", "tree", "write"])
  .input(GitTreeWriteInputSchema)
  .output(GitTreeWriteOutputSchema)
  .meta({
    description: "Write a tree from a base tree and a list of changed files. The index and the working tree do not change",
    shorts: { cwd: "C" },
    output: "json",
    effects: { reads: ["fs"], writes: ["fs"], destructive: false, idempotent: true },
  })
  .handler(async (input: GitTreeWriteInput, ctx): Promise<GitTreeWriteOutput> => gitTreeWrite(input, ctx))
  .build();

const gitTreeCommitProcedure = createProcedure()
  .path(["git", "tree", "commit"])
  .input(GitTreeCommitInputSchema)
  .output(GitTreeCommitOutputSchema)
  .meta({
    description: "Make a commit of a tree. No ref moves: git.ref.update puts the commit on a branch",
    args: ["tree"],
    shorts: { message: "m", cwd: "C" },
    output: "json",
    // The hash holds the time of the commit, so a second call makes a second commit
    effects: { reads: ["fs"], writes: ["fs"], destructive: false },
  })
  .handler(async (input: GitTreeCommitInput, ctx): Promise<GitTreeCommitOutput> => gitTreeCommit(input, ctx))
  .build();

const gitRefUpdateProcedure = createProcedure()
  .path(["git", "ref", "update"])
  .input(GitRefUpdateInputSchema)
  .output(GitRefUpdateOutputSchema)
  .meta({
    description: "Move a ref to a commit, only when the ref still has the expected old value",
    args: ["ref", "hash"],
    shorts: { message: "m", cwd: "C" },
    output: "json",
    // The old commits can be lost, as with a forced branch. A second call finds another value and changes nothing
    effects: { reads: ["fs"], writes: ["fs"], idempotent: true },
  })
  .handler(async (input: GitRefUpdateInput, ctx): Promise<GitRefUpdateOutput> => gitRefUpdate(input, ctx))
  .build();

const gitChangeNotesProcedure = createProcedure()
  .path(["git", "changeNotes"])
  .input(GitChangeNotesInputSchema)
  .output(GitChangeNotesOutputSchema)
  .meta({
    description: "List the change notes of Changesets that wait on a branch for a release, with the oldest one and its age",
    args: [],
    shorts: { ref: "r", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitChangeNotesInput, ctx): Promise<GitChangeNotesOutput> => gitChangeNotes(input, ctx))
  .build();

const gitObjectsReadProcedure = createProcedure()
  .path(["git", "objects", "read"])
  .input(GitObjectsReadInputSchema)
  .output(GitObjectsReadOutputSchema)
  .meta({
    description: "Read many objects of the repository with one start of git: files at a commit, commits or blobs",
    args: ["names"],
    shorts: { encoding: "e", cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitObjectsReadInput, ctx): Promise<GitObjectsReadOutput> => gitObjectsRead(input, ctx))
  .build();

const gitMergeFileProcedure = createProcedure()
  .path(["git", "mergeFile"])
  .input(GitMergeFileInputSchema)
  .output(GitMergeFileOutputSchema)
  .meta({
    description: "Merge three texts: a base and two texts that come from it. No file of the repository changes",
    shorts: { cwd: "C" },
    output: "json",
    effects: READS_REPOSITORY,
  })
  .handler(async (input: GitMergeFileInput, ctx): Promise<GitMergeFileOutput> => gitMergeFile(input, ctx))
  .build();

const gitSharedTreeCheckProcedure = createProcedure()
  .path(["git", "sharedTree", "check"])
  .input(GitSharedTreeCheckInputSchema)
  .output(GitSharedTreeCheckOutputSchema)
  .meta({
    description: "Tell if a git command is safe in a checkout that many processes share. The command does not run",
    args: ["args"],
    shorts: {},
    output: "json",
    // A calculation on the arguments: no program starts and no file is read
    effects: { reads: [], writes: [] },
  })
  .handler(async (input: GitSharedTreeCheckInput): Promise<GitSharedTreeCheckOutput> => gitSharedTreeCheck(input))
  .build();

// =============================================================================
// Registration
// =============================================================================

const gitPackage: PackageDefinition = definePackage("@procedures/git", [
    gitStatusProcedure,
    gitAddProcedure,
    gitCommitProcedure,
    gitPushProcedure,
    gitPullProcedure,
    gitCloneProcedure,
    gitCheckoutProcedure,
    gitBranchProcedure,
    gitLogProcedure,
    gitDiffProcedure,
    gitNameStatusProcedure,
    gitInitProcedure,
    gitRemoteProcedure,
    gitRemoteSetProcedure,
    gitFetchProcedure,
    // Predicate procedures
    gitHasChangesProcedure,
    gitHasStagedChangesProcedure,
    gitHasUnstagedChangesProcedure,
    gitHasUntrackedFilesProcedure,
    gitHasLocalCommitsProcedure,
    gitIsCleanProcedure,
    // Stash procedures
    gitStashListProcedure,
    gitStashPushProcedure,
    gitStashPopProcedure,
    gitStashApplyProcedure,
    gitStashDropProcedure,
    gitStashExportProcedure,
    gitStashImportProcedure,
    // Roadmap R40
    gitShowProcedure,
    gitBlameProcedure,
    gitTagListProcedure,
    gitTagAddProcedure,
    gitTagDeleteProcedure,
    gitRevParseProcedure,
    gitResetProcedure,
    gitRestoreProcedure,
    gitMergeProcedure,
    gitMergeAbortProcedure,
    gitMergeProbeProcedure,
    gitJoinCheckProcedure,
    gitJoinMakeProcedure,
    gitRebaseProcedure,
    gitRebaseContinueProcedure,
    gitRebaseAbortProcedure,
    gitWorktreeListProcedure,
    gitWorktreeAddProcedure,
    gitWorktreeRemoveProcedure,
    gitWorktreeUnlinkProcedure,
    gitPushRepoProcedure,
    gitBranchListProcedure,
    gitBranchAddProcedure,
    gitBranchDeleteProcedure,
    // Commits with no index and no working tree
    gitTreeWriteProcedure,
    gitTreeCommitProcedure,
    gitRefUpdateProcedure,
    // Objects, a merge of three texts and the guard of a shared checkout
    gitChangeNotesProcedure,
    gitObjectsReadProcedure,
    gitMergeFileProcedure,
    gitSharedTreeCheckProcedure,
  ].map(underARoot));

/**
 * The module of this package, for `createRegistry()`: its procedures as data. Importing this
 * file registers nothing. (`register.ts` registers the same procedures in the global registry.)
 */
export const gitModule: ProcedureModule = gitPackage.module;

export default gitModule;

/**
 * This function registers the procedures of @procedures/git, and of the modules that it requires, in
 * a registry. The default is the global registry. Importing this file registers nothing: the
 * `./register` entry starts this function (ARCHITECTURE-PROPOSALS-2026-10, P9).
 */
export const registerGitProcedures: PackageDefinition["register"] = gitPackage.register;
