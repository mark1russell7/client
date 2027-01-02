# @procedures/git

[![npm version](https://img.shields.io/npm/v/@procedures/git.svg)](https://www.npmjs.com/package/@procedures/git)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Git operations as RPC procedures - `git.add`, `git.commit`, `git.push`, `git.status`, and 52 more git commands exposed as type-safe procedures.

## Overview

`@procedures/git` exposes comprehensive Git functionality as RPC procedures through the client system. It provides 59 procedures covering all major Git operations including repository state management, staging, commits, branching, tags, merges, rebases, working trees, remote operations, stashing, and repository predicates.

The package starts git with `runCommand` of `@procedures/shell`: an argument list, no shell. Each call is async, and its signal stops git. Zod schemas validate the input and the output.

## Architecture

```mermaid
graph TB
    A[client-git] -->|depends on| B[@procedures/client]
    A -->|validates with| C[zod]

    D[Application] -->|calls| E[git.* procedures]
    E -->|executes| F[Git CLI]
    E -->|parses| G[Structured Output]

    H[Repository State<br/>status, log, diff, branch] -.-> E
    I[Staging & Commits<br/>add, commit, checkout] -.-> E
    J[Remote Sync<br/>push, pull, fetch, clone] -.-> E
    K[Stash Operations<br/>stash.*, export, import] -.-> E
    L[Predicates<br/>hasChanges, isClean, etc] -.-> E

    style A fill:#e1f5ff
    style E fill:#e1ffe1
```

### Procedure Categories

```mermaid
graph LR
    A[client-git<br/>59 Procedures] --> B[Repository State<br/>7 procedures]
    A --> C[Staging & Commits<br/>3 procedures]
    A --> D[Remote Operations<br/>6 procedures]
    A --> E[Predicates<br/>6 procedures]
    A --> F[Stash Operations<br/>7 procedures]
    A --> G[History, Tags, Merge, Rebase,<br/>Working Trees, Branches, Trees, Refs,<br/>Objects, Joins, Change Notes<br/>30 procedures]

    B -.-> B1[status, log, diff,<br/>branch, init]
    C -.-> C1[add, commit,<br/>checkout]
    D -.-> D1[push, pull, fetch,<br/>clone, remote]
    E -.-> E1[hasChanges, isClean,<br/>hasStagedChanges,<br/>hasUnstagedChanges,<br/>hasUntrackedFiles,<br/>hasLocalCommits]
    F -.-> F1[stash.list, stash.push,<br/>stash.pop, stash.apply,<br/>stash.drop, stash.export,<br/>stash.import]

    style A fill:#e1f5ff
    style B fill:#ffe1e1
    style C fill:#ffe1e1
    style D fill:#ffe1e1
    style E fill:#fff4e1
    style F fill:#e1ffe1
```

## Installation

```bash
# Using pnpm (recommended)
pnpm add @procedures/git

# Using npm
npm install @procedures/git

# Using yarn
yarn add @procedures/git
```

## Quick Start

```typescript
import { Client, LocalTransport, PROCEDURE_REGISTRY } from "@procedures/client";
import "@procedures/git/register"; // registers its procedures

const client = new Client(new LocalTransport({ registry: PROCEDURE_REGISTRY }));

// Get repository status
const status = await client.exec(["git", "status"], {
  cwd: "/path/to/repo",
});
console.log(status.branch, status.files);

// Stage and commit
await client.exec(["git", "add"], { all: true });
await client.exec(["git", "commit"], { message: "feat: add new feature" });

// Push to remote
await client.exec(["git", "push"], { remote: "origin" });
```

## API Reference

### Repository State Procedures

#### `git.status`

Get current repository status including branch, tracking info, and file changes.

**Path:** `["git", "status"]`

```typescript
interface GitStatusInput {
  /** Working directory (default: process.cwd()) */
  cwd?: string;
  /** Also give `lines` in the format of `git status --short` (default: false) */
  short?: boolean;
  /** Only the files of these pathspecs (`git status -- <paths>`) */
  paths?: string[];
  /** `--untracked-files`: "no", "normal" (a new folder is one entry) or "all" (each file) */
  untrackedFiles?: "no" | "normal" | "all";
}

interface GitStatusFile {
  /** The path (for a rename or a copy, the new path). Paths are exact: no quotes. */
  path: string;
  /** For a rename or a copy, the old path */
  from?: string;
  status: "modified" | "added" | "deleted" | "renamed" | "copied" | "untracked" | "ignored";
  staged: boolean;
}

interface GitStatusOutput {
  branch: string;
  ahead: number;
  behind: number;
  files: GitStatusFile[];
  clean: boolean;
  /** With `short: true`: one line per file, for example "R  old.ts -> new.ts" */
  lines?: string[];
}
```

**Example:**
```typescript
const status = await client.exec(["git", "status"], { cwd: "./my-repo" });
console.log(`On branch ${status.branch}`);
console.log(`${status.ahead} commits ahead, ${status.behind} behind`);
console.log(`${status.files.length} changed files`);

// Each new file under notes/, one entry for each file
const notes = await client.exec(["git", "status"], { cwd: "./my-repo", paths: ["notes"], untrackedFiles: "all" });
```

- Without `paths` and `untrackedFiles`, the procedure starts the same git command as before.
- After `--`, git reads each path as a pathspec. A path that starts with `-` is not an option.
- Without `untrackedFiles: "all"`, git gives a new folder as one entry, for example `notes/`.

#### `git.log`

Show commit history.

**Path:** `["git", "log"]`

```typescript
interface GitLogInput {
  /** Number of commits to show (default: 10) */
  count?: number;
  /** Also give `lines`: one line per commit, the short hash and the subject (default: false) */
  oneline?: boolean;
  /** Branch/tag/commit to start from (default: HEAD) */
  ref?: string;
  /** Working directory */
  cwd?: string;
}

interface GitLogCommit {
  hash: string;
  shortHash: string;
  author: string;
  email: string;
  date: string;
  message: string;
}

interface GitLogOutput {
  commits: GitLogCommit[];
  /** With `oneline: true` */
  lines?: string[];
}
```

**Example:**
```typescript
const log = await client.exec(["git", "log"], { count: 5 });
for (const commit of log.commits) {
  console.log(`${commit.shortHash} - ${commit.message}`);
}
```

#### `git.diff`

Show changes between commits, branches, or working directory.

**Path:** `["git", "diff"]`

```typescript
interface GitDiffInput {
  /** Show staged changes (default: false, shows unstaged) */
  staged?: boolean;
  /** Compare against ref (branch/commit) */
  ref?: string;
  /** Specific paths to diff */
  paths?: string[];
  /** Show stat summary only (default: false) */
  stat?: boolean;
  /** Working directory */
  cwd?: string;
}

interface GitDiffFile {
  /** The path (for a rename, the new path) */
  path: string;
  /** For a rename, the old path */
  from?: string;
  additions: number;
  deletions: number;
}

interface GitDiffOutput {
  files: GitDiffFile[];
  additions: number;
  deletions: number;
  diff?: string;
}
```

**Example:**
```typescript
// Show unstaged changes
const diff = await client.exec(["git", "diff"], { stat: true });
console.log(`${diff.additions} additions, ${diff.deletions} deletions`);

// Show staged changes
const staged = await client.exec(["git", "diff"], { staged: true });
```

#### `git.nameStatus`

List the changed paths with their status. The procedure runs `git diff --name-status -z`, so each path is exact: a path with a space or with non-ASCII text has no quotes and no escapes.

**Path:** `["git", "nameStatus"]`

```typescript
interface GitNameStatusInput {
  /** The commit to compare against (default: the index, or the work tree) */
  ref?: string;
  /** With ref: the second commit */
  to?: string;
  /** Compare the index with ref (default: HEAD) */
  staged?: boolean;
  /** Detect renames (default: true). With false, a rename is a delete and an add. */
  renames?: boolean;
  paths?: string[];
  cwd?: string;
}

interface GitNameStatusEntry {
  status: "added" | "modified" | "deleted" | "renamed" | "copied" | "typechange" | "unmerged";
  /** The status letter of git */
  code: string;
  /** The path (for a rename or a copy, the new path) */
  path: string;
  /** For a rename or a copy, the old path */
  from?: string;
  /** For a rename or a copy, the similarity from 0 to 100 */
  score?: number;
}
```

A status letter that git does not document gives the status `deleted`: the path counts as a removed path.

The package also exports the plain parser `parseNameStatus(output)` for the text of `git diff --name-status -z`, and `gitTry(args, options)`. `gitTry` runs git and gives `{ exitCode, stdout, stderr, success, aborted, truncated, signal?, error? }` with no throw for the end of git. A question that git answers with exit code 1 (for example `git merge-base --is-ancestor`) is then a value, not a fault.

**Example:**
```typescript
const { entries } = await client.exec(["git", "nameStatus"], { ref: "main", to: "HEAD" });
const touched = entries.flatMap((entry) => (entry.from === undefined ? [entry.path] : [entry.from, entry.path]));
```

#### `git.branch` (deprecated)

Branch operations - list, create, delete branches.

This procedure is deprecated since roadmap R40. Use `git.branch.list`, `git.branch.add` and `git.branch.delete`. It stays for one release, and it calls the code of the three new procedures. Its metadata has `deprecated: true`.

**Path:** `["git", "branch"]`

```typescript
interface GitBranchInput {
  /** Branch name (for create/delete) */
  name?: string;
  /** Delete the branch (default: false) */
  delete?: boolean;
  /** List branches (default: true if no name provided) */
  list?: boolean;
  /** Include remote branches in list (default: false) */
  remote?: boolean;
  /** Working directory */
  cwd?: string;
}

interface GitBranchInfo {
  name: string;
  current: boolean;
  remote: boolean;
  tracking?: string;
}

interface GitBranchOutput {
  branches?: GitBranchInfo[];
  created?: string;
  deleted?: string;
  current: string;
}
```

**Example:**
```typescript
// List all branches
const branches = await client.exec(["git", "branch"], { list: true });
console.log("Branches:", branches.branches.map(b => b.name));

// Create new branch
await client.exec(["git", "branch"], { name: "feature/new-feature" });

// Delete branch
await client.exec(["git", "branch"], { name: "old-feature", delete: true });
```

#### `git.init`

Initialize a new git repository.

**Path:** `["git", "init"]`

```typescript
interface GitInitInput {
  /** Directory to initialize (default: process.cwd()) */
  cwd?: string;
  /** Create a bare repository (default: false) */
  bare?: boolean;
  /** Name for the initial branch */
  initialBranch?: string;
}

interface GitInitOutput {
  /** The initialized repository path */
  path: string;
  /** Whether the repo was newly created */
  created: boolean;
}
```

### Staging & Commit Procedures

#### `git.add`

Stage files for commit.

**Path:** `["git", "add"]`

```typescript
interface GitAddInput {
  /** Paths to stage (default: the working folder). An empty list is an error */
  paths?: string[];
  /** Stage all changes (default: false) */
  all?: boolean;
  /** Working directory */
  cwd?: string;
}

interface GitAddOutput {
  staged: string[];
}
```

**Example:**
```typescript
// Stage specific files
await client.exec(["git", "add"], { paths: ["file1.ts", "file2.ts"] });

// Stage all changes
await client.exec(["git", "add"], { all: true });
```

#### `git.commit`

Create a commit with staged changes.

**Path:** `["git", "commit"]`

```typescript
interface GitCommitInput {
  /** Commit message */
  message: string;
  /** Automatically stage modified files (default: false) */
  all?: boolean;
  /** Amend the last commit (default: false) */
  amend?: boolean;
  /** Commit only these pathspecs, as they are in the working tree (`git commit -- <paths>`) */
  paths?: string[];
  /** Working directory */
  cwd?: string;
}

interface GitCommitOutput {
  hash: string;
  message: string;
  author: string;
  date: string;
  /** True if commit was skipped (nothing to commit) */
  skipped?: boolean;
}
```

**Example:**
```typescript
const commit = await client.exec(["git", "commit"], {
  message: "feat: add new feature\n\nDetailed description here",
  all: true, // Auto-stage modified files
});
console.log(`Created commit ${commit.hash}`);
```

With `paths`, the commit has only those paths, as they are in the working tree. The other staged changes stay in the index:

```typescript
await client.exec(["git", "add"], { paths: ["ledger/new.ndjson"] });
await client.exec(["git", "commit"], { message: "ledger: the day", paths: ["ledger"] });
```

- With `paths`, a change of a tracked file counts, staged or not. When no tracked file of the paths changed, the output has `skipped: true`.
- git does not commit an untracked file. Add a new file with `git.add` first.
- git refuses `-a` with paths. Thus `all` and `paths` together give an error.

#### `git.checkout`

Checkout branch, tag, or restore files.

**Path:** `["git", "checkout"]`

```typescript
interface GitCheckoutInput {
  /** Branch, tag, or commit to checkout */
  ref: string;
  /** Create branch if it doesn't exist (default: false) */
  create?: boolean;
  /** Specific paths to checkout (default: all) */
  paths?: string[];
  /** Working directory */
  cwd?: string;
}

interface GitCheckoutOutput {
  ref: string;
  created: boolean;
}
```

**Example:**
```typescript
// Checkout existing branch
await client.exec(["git", "checkout"], { ref: "main" });

// Create and checkout new branch
await client.exec(["git", "checkout"], { ref: "feature/new", create: true });

// Restore specific file
await client.exec(["git", "checkout"], { ref: "HEAD", paths: ["file.ts"] });
```

### Remote Operations

#### `git.push`

Push commits to remote repository.

**Path:** `["git", "push"]`

```typescript
interface GitPushInput {
  /** Remote name (default: origin) */
  remote?: string;
  /** Branch to push (default: current branch). A refspec, for example +main, is an error */
  branch?: string;
  /** Force push (default: false) */
  force?: boolean;
  /** Set upstream tracking (default: false) */
  setUpstream?: boolean;
  /** Working directory */
  cwd?: string;
  /** The time limit in milliseconds (default: 600000, 10 minutes) */
  timeout?: number;
}

interface GitPushOutput {
  remote: string;
  branch: string;
  commits: number;
}
```

**Example:**
```typescript
// Push to origin
await client.exec(["git", "push"], {});

// Push and set upstream
await client.exec(["git", "push"], {
  remote: "origin",
  branch: "feature/new",
  setUpstream: true,
});

// Force push (use with caution!)
await client.exec(["git", "push"], { force: true });
```

#### `git.pull`

Pull changes from remote repository.

**Path:** `["git", "pull"]`

```typescript
interface GitPullInput {
  /** Remote name (default: origin) */
  remote?: string;
  /** Branch to pull (default: current branch). A refspec is an error */
  branch?: string;
  /** Rebase instead of merge (default: false) */
  rebase?: boolean;
  /** Working directory */
  cwd?: string;
  /** The time limit in milliseconds (default: 600000, 10 minutes) */
  timeout?: number;
}

interface GitPullOutput {
  remote: string;
  branch: string;
  commits: number;
  fastForward: boolean;
}
```

#### `git.fetch`

Fetch from remote without merging.

**Path:** `["git", "fetch"]`

```typescript
interface GitFetchInput {
  /** Remote name (default: origin) */
  remote?: string;
  /** Specific branch to fetch (default: all). A refspec, for example main:other, is an error */
  branch?: string;
  /** Fetch all remotes (default: false) */
  all?: boolean;
  /** Prune deleted branches (default: false) */
  prune?: boolean;
  /** Working directory */
  cwd?: string;
  /** The time limit in milliseconds (default: 600000, 10 minutes) */
  timeout?: number;
}

interface GitFetchOutput {
  remote: string;
  fetched: boolean;
}
```

#### `git.clone`

Clone a repository.

**Path:** `["git", "clone"]`

```typescript
interface GitCloneInput {
  /** Repository URL */
  url: string;
  /** Destination directory (default: derived from URL) */
  dest?: string;
  /** Branch to clone (default: default branch) */
  branch?: string;
  /** Create shallow clone with depth (default: full clone) */
  depth?: number;
  /** Working directory */
  cwd?: string;
  /** The time limit in milliseconds (default: 1800000, 30 minutes) */
  timeout?: number;
}

interface GitCloneOutput {
  path: string;
  branch: string;
}
```

**Example:**
```typescript
const clone = await client.exec(["git", "clone"], {
  url: "https://github.com/user/repo.git",
  dest: "./my-repo",
  depth: 1, // Shallow clone
});
console.log(`Cloned to ${clone.path}`);
```

#### `git.remote`

Get the URL of a remote. It changes nothing.

**Path:** `["git", "remote"]`

```typescript
interface GitRemoteInput {
  /** Remote name (default: origin) */
  name?: string;
  /** Working directory */
  cwd?: string;
  /** False gives the URL without its credentials. The default is the URL as it is */
  credentials?: boolean;
}

interface GitRemoteOutput {
  /** Remote name */
  name: string;
  /** Remote URL. It can hold a credential */
  url: string;
  /** True when the URL of the remote holds a credential */
  hasCredentials?: boolean;
}
```

The URL of a remote can hold a password or a token. Give `credentials: false` when you store the URL or show it. In a later minor version, `false` is the default.

#### `git.remote.set`

Set the URL of a remote, or add the remote when it is missing. Before 0.2.0, `git.remote` with `url` did this.

**Path:** `["git", "remote", "set"]`

```typescript
interface GitRemoteSetInput {
  /** Remote name (default: origin) */
  name?: string;
  /** The URL of the remote */
  url: string;
  /** Working directory */
  cwd?: string;
}
```

### Predicate Procedures

These procedures return boolean predicates useful for conditional logic.

#### `git.hasChanges`

Check if there are any changes (unstaged, staged, or untracked).

**Path:** `["git", "hasChanges"]`

```typescript
interface GitPredicateInput {
  cwd?: string;
}

interface GitPredicateOutput {
  value: boolean;
}
```

#### `git.hasStagedChanges`

Check if there are staged changes ready to commit.

**Path:** `["git", "hasStagedChanges"]`

#### `git.hasUnstagedChanges`

Check if there are unstaged changes.

**Path:** `["git", "hasUnstagedChanges"]`

#### `git.hasUntrackedFiles`

Check if there are untracked files.

**Path:** `["git", "hasUntrackedFiles"]`

#### `git.hasLocalCommits`

Check if there are local commits that haven't been pushed.

**Path:** `["git", "hasLocalCommits"]`

#### `git.isClean`

Check if the working directory is clean (no changes).

**Path:** `["git", "isClean"]`

**Example:**
```typescript
const { value: hasChanges } = await client.exec(["git", "hasChanges"], {});
if (hasChanges) {
  console.log("Repository has uncommitted changes");
}

const { value: isClean } = await client.exec(["git", "isClean"], {});
if (isClean) {
  console.log("Working directory is clean");
}
```

### Stash Procedures

#### `git.stash.list`

List all stashes.

**Path:** `["git", "stash", "list"]`

```typescript
interface GitStashEntry {
  /** Stash index (0 = most recent) */
  index: number;
  /** Stash reference (e.g., stash@{0}) */
  ref: string;
  /** Commit hash of the stash */
  hash: string;
  /** Stash message */
  message: string;
}

interface GitStashListOutput {
  /** List of stashes */
  stashes: GitStashEntry[];
  /** Total count */
  count: number;
}
```

#### `git.stash.push`

Save changes to stash.

**Path:** `["git", "stash", "push"]`

```typescript
interface GitStashPushInput {
  /** Stash message */
  message?: string;
  /** Include untracked files (default: false) */
  includeUntracked?: boolean;
  /** Keep staged changes in index (default: false) */
  keepIndex?: boolean;
  /** Specific paths to stash */
  paths?: string[];
  /** Working directory */
  cwd?: string;
}

interface GitStashPushOutput {
  /** Whether changes were stashed */
  stashed: boolean;
  /** Stash reference if created */
  ref?: string;
  /** Stash message */
  message?: string;
}
```

#### `git.stash.pop`

Apply and remove most recent stash.

**Path:** `["git", "stash", "pop"]`

```typescript
interface GitStashPopInput {
  /** Stash index to pop (default: 0 = most recent) */
  index?: number;
  cwd?: string;
}

interface GitStashPopOutput {
  /** Whether stash was applied */
  applied: boolean;
  /** Stash reference that was popped */
  ref: string;
  /** Whether stash was dropped (false if conflict) */
  dropped: boolean;
  /** Whether there was a merge conflict */
  conflict?: boolean;
}
```

#### `git.stash.apply`

Apply stash without removing it.

**Path:** `["git", "stash", "apply"]`

```typescript
interface GitStashApplyInput {
  /** Stash index to apply (default: 0 = most recent) */
  index?: number;
  cwd?: string;
}

interface GitStashApplyOutput {
  /** Whether stash was applied */
  applied: boolean;
  /** Stash reference that was applied */
  ref: string;
  /** Whether there was a merge conflict */
  conflict?: boolean;
}
```

#### `git.stash.drop`

Delete a stash.

**Path:** `["git", "stash", "drop"]`

```typescript
interface GitStashDropInput {
  /** Stash index to drop (default: 0 = most recent) */
  index?: number;
  cwd?: string;
}

interface GitStashDropOutput {
  /** Whether stash was dropped */
  dropped: boolean;
  /** Stash reference that was dropped */
  ref: string;
}
```

#### `git.stash.export`

Export a stash as patches for a backup. The patches hold binary files, and `untrackedPatch` holds the content of the untracked files. Which changes were staged is not in the export.

**Path:** `["git", "stash", "export"]`

```typescript
interface GitStashExportInput {
  /** Stash index to export (default: 0 = most recent) */
  index?: number;
  cwd?: string;
}

interface GitStashExportOutput {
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
  /** The patch of the untracked files, if present */
  untrackedPatch?: string;
  /** `base64` when a patch has bytes that are not UTF-8. Then the two patches are base64 texts */
  encoding?: "base64";
}
```

#### `git.stash.import`

Import a stash from the fields of an export. The import makes the stash in a temporary index, so your working tree and your index do not change.

**Path:** `["git", "stash", "import"]`

```typescript
interface GitStashImportInput {
  /** The patch of the tracked changes */
  patch: string;
  /** Message for the new stash */
  message?: string;
  /** The field of the export. True without untrackedPatch is an error */
  hasUntracked?: boolean;
  /** The patch of the untracked files */
  untrackedPatch?: string;
  /** The field of the export */
  encoding?: "base64";
  /** No effect: the import does not read the files of the working tree */
  includeUntracked?: boolean;
  cwd?: string;
}

interface GitStashImportOutput {
  /** Whether import succeeded */
  imported: boolean;
  /** New stash reference if created */
  ref?: string;
  /** Error message if failed */
  error?: string;
}
```

**Stash Example:**
```typescript
// Save current work
await client.exec(["git", "stash", "push"], {
  message: "WIP: feature in progress",
  includeUntracked: true,
});

// List stashes
const stashes = await client.exec(["git", "stash", "list"], {});
console.log(`${stashes.count} stashes`);

// Apply most recent stash
await client.exec(["git", "stash", "apply"], { index: 0 });

// Export stash for backup
const exported = await client.exec(["git", "stash", "export"], { index: 0 });
fs.writeFileSync("backup.json", JSON.stringify(exported));

// Import the backup as a new stash
const backup = JSON.parse(fs.readFileSync("backup.json", "utf8"));
await client.exec(["git", "stash", "import"], backup);
```

### History, tags, merges, rebases and working trees (roadmap R40)

Each procedure takes `cwd`, the folder of the repository. A value that starts with `-` is not an option: a ref or a name is refused, and a path stays a path after `--`. The effects column shows `metadata.effects`. "process" means that git starts the hooks of the repository, which are code of the project.

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.show` | `ref` (default `HEAD`), `path`, `stat` | Without `path`: `hash`, `author`, `email`, `date`, `message`, `body`, `files`, `diff`. With `path`: `content` | reads |
| `git.blame` | `path`, `ref`, `startLine`, `endLine` | `lines`: `line`, `hash`, `author`, `email`, `date`, `summary`, `content` | reads |
| `git.tag.list` | `pattern` | `tags`: `name`, `hash` (the commit), `annotated`, `message` | reads |
| `git.tag.add` | `name`, `ref`, `message` | `name`, `hash`, `annotated` | writes, not destructive, idempotent |
| `git.tag.delete` | `name` | `name`, `hash` (the object of the tag) | writes, destructive, idempotent |
| `git.revParse` | `ref` (default `HEAD`), `abbrevRef`, `short` | `ref`, `value` | reads |
| `git.reset` | `ref` (default `HEAD`), `mode` (`soft`, `mixed`, `hard`, `merge`, `keep`), `paths` | `ref`, `mode`, `hash` | writes, destructive |
| `git.restore` | `paths`, `source`, `staged`, `worktree` | `restored` | writes, process, destructive, idempotent |
| `git.merge` | `ref`, `fastForward` (`auto`, `only`, `never`), `message` | `hash`, `fastForward`, `upToDate`, `conflict`, `conflicts` | writes, process, idempotent |
| `git.merge.abort` | none | `aborted`, `hash` | writes, destructive, idempotent |
| `git.rebase` | `upstream`, `onto`, `branch` | `hash`, `completed`, `upToDate`, `conflict`, `conflicts` | writes, process, destructive, idempotent |
| `git.rebase.continue` | none | the output of `git.rebase` | writes, process, destructive |
| `git.rebase.abort` | none | `aborted`, `hash` | writes, destructive, idempotent |
| `git.worktree.list` | none | `worktrees`: `path`, `head`, `branch`, `detached`, `bare`, `locked`, `prunable` | reads |
| `git.worktree.add` | `path`, `ref`, `branch`, `detach` | `path`, `head`, `branch` | writes, process, not destructive, idempotent |
| `git.worktree.remove` | `path`, `force` | `path` | writes, destructive, idempotent |
| `git.worktree.unlink` | `path`, `dryRun` | `path`, `removed`: `path`, `target`, and `refusal` | writes, destructive, idempotent |
| `git.push.repo` | `remote` | `repo` (`<owner>/<name>`), or no field | reads |
| `git.branch.list` | `remote` | `branches`, `current` | reads |
| `git.branch.add` | `name`, `startPoint` | `name`, `hash` | writes, not destructive, idempotent |
| `git.branch.delete` | `name`, `force` | `name`, `hash` (the last commit) | writes, destructive, idempotent |

- `git.worktree.unlink` removes the `node_modules` links of a linked worktree that go out of it. Use it before a recursive delete of the folder. It does not touch the target of a link. The walk is synchronous, so a host does no other work during it.
- `git.push.repo` gives no `repo` for an unknown remote, a different host, or push URLs of two repositories. These are answers, so the span of git has no error.
- A merge or a rebase that stops on conflicts is a result, not an error. Then `conflict` is `true`, and `conflicts` names the files.
- After the conflicts of a merge, resolve them and call `git.commit`, or call `git.merge.abort`.
- After the conflicts of a rebase, resolve them, stage them with `git.add`, and call `git.rebase.continue`. Or call `git.rebase.abort`.
- A merge and a rebase never start an editor. The rebase is never interactive.
- `git.tag.add` and `git.branch.add` never move a ref. An existing tag or branch is an error.
- `git.branch.delete` and `git.tag.delete` give the deleted hash. `git.branch.add` with it makes the branch again.
- `git.branch.list` works in a repository without commits. Then `branches` is empty and `current` is the branch that `HEAD` names.

```typescript
const merge = await client.exec(["git", "merge"], { ref: "feature", cwd: "./repo" });
if (merge.conflict) {
  console.log("Conflicts in", merge.conflicts);
  await client.exec(["git", "merge", "abort"], { cwd: "./repo" });
}

const { lines } = await client.exec(["git", "blame"], { path: "src/index.ts", startLine: 1, endLine: 10 });
const { value: branch } = await client.exec(["git", "revParse"], { abbrevRef: true });
```

### Commits with no index and no working tree

These procedures make a commit from data. They do not read or change the index, the working tree or `HEAD`. A host uses them to commit its own files while other work is staged. No hook runs, except the hook `reference-transaction`.

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.tree.write` | `base`, `entries`: `path` with `content`, `hash` or `remove`, and `mode` | `tree`, `baseTree`, `changed` | writes, not destructive, idempotent |
| `git.tree.commit` | `tree`, `parents`, `message` | `hash`, `tree`, `parents` | writes, not destructive |
| `git.ref.update` | `ref` (full name), `hash`, `old` (null: the ref must not exist), `message` | `ref`, `updated`, `hash` | writes, idempotent |

- `git.ref.update` moves the ref only when it still has the value `old`. Another value is a result, not an error. Then `updated` is `false`, and `hash` is the value of the ref.
- After `updated: false`, make the tree and the commit again on the new value.
- A path of an entry starts at the top of the repository, also when `cwd` is a folder below it.
- When the ref is the current branch, the index and the working tree keep their files. Then `git.status` shows the difference.

```typescript
const ref = "refs/heads/main";
const { value: old } = await client.exec(["git", "revParse"], { ref });
const { tree, changed } = await client.exec(["git", "tree", "write"], { base: old, entries: [{ path: "notes/a.json", content: "{}\n" }] });
if (changed) {
  const { hash } = await client.exec(["git", "tree", "commit"], { tree, parents: [old], message: "Add a note" });
  const { updated } = await client.exec(["git", "ref", "update"], { ref, hash, old });
}
```

### The change notes that wait for a release

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.changeNotes` | `ref` (default `HEAD`) | `notes`: `path`, `addedAt`, `packages`. `oldest`: the same fields and `ageMs` | reads |

- A release deletes the notes that it takes. Thus each Markdown file in `.changeset` waits for a release. In the prerelease mode, the call leaves out the notes that a prerelease took. When that mode ends, those notes wait for the stable release, so the call gives them.
- `addedAt` is the time when the note came to the branch. For a merge, it is the time of the merge.
- `oldest` is the note with a package that waits the longest. An empty note asks for no release, so `oldest` does not count it.
- The call fetches nothing. It fails for a shallow clone, because that history does not have the time of each note. It also fails for a note that it cannot read.

```typescript
const { oldest } = await client.exec(["git", "changeNotes"], { ref: "origin/main" });
if (oldest !== undefined && oldest.ageMs > 24 * 60 * 60 * 1000) console.log(`${oldest.path} waits since ${oldest.addedAt}`);
```

### Objects, a merge of three texts and a shared checkout

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.objects.read` | `names`, `encoding` (`utf8` or `base64`) | `objects`: `name`, `found`, `type`, `hash`, `size`, `content` | reads |
| `git.mergeFile` | `ours`, `base`, `theirs`, `union` | `conflict`, `text`, `conflicts` | reads |
| `git.sharedTree.check` | `args`, `ownPaths`, `strict` | `command`, `safe`, `reason` | none |

- `git.objects.read` starts git one time for all the names. A name is for example `HEAD:src/index.ts` or the hash of a blob.
- A name that the repository does not have gives `found: false`. It is a result, not an error.
- `git.mergeFile` changes no file of the repository. With `union`, it keeps the lines of both texts at a conflict.
- `git.sharedTree.check` has a list of the commands that it knows as safe. It refuses each other command, for example an alias.
- It also refuses the unsafe forms of a safe command, for example `commit --all`, `read-tree -u` and `merge --autostash`.
- A checkout of a file replaces its uncommitted text. Give `ownPaths`: a checkout of another path is then not safe.
- With `strict`, a checkout needs `ownPaths` and a merge needs `--no-autostash`. A later minor version makes this the default.

```typescript
const { objects } = await client.exec(["git", "objects", "read"], { names: ["HEAD:package.json", "HEAD:README.md"] });
const merge = await client.exec(["git", "mergeFile"], { ours: "a\nb\nC\n", base: "a\nb\nc\n", theirs: "0\na\nb\nc\n" });
// { conflict: false, text: "0\na\nb\nC\n" }
const check = await client.exec(["git", "sharedTree", "check"], { args: ["reset", "--hard"] });
// { command: "reset", safe: false, reason: "git reset --hard changes the work files of other sessions" }
```

### The merge test of a pull request

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.merge.probe` | `owner`, `repo`, `number`, `base`, `head`, `cache`, `url` | `conflict`, `conflicts` | writes the cache, reads the network |

- The procedure fetches the base branch and the head of the pull request into the bare repository `<cache>/<owner>/<repo>.git`.
- Then it does `git merge-tree --write-tree`. It uses no work tree, and it changes no checkout.
- A conflict is a result. A failure of git, for example a head that the remote does not have, is an error.

```typescript
const test = await client.exec(["git", "merge", "probe"], { owner: "octocat", repo: "hello", number: 7, base: "main", head: "0123456789abcdef0123456789abcdef01234567", cache: "/tmp/merge-cache" });
if (test.conflict) console.log(test.conflicts);
```

### A join of many branches

A join merges many branches on one new branch, and only the join goes through the checks. So ten pull requests cost one run of the checks and not ten.

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.join.make` | `base`, `members`, `branch` | `base`, `head`, `branch`, `members`, `left` | writes objects and one new branch |

- The members merge in their order. Each merge is one merge commit on the result of the members before it.
- A member with a conflict stays out, and `conflicts` names its files. The next members still merge.
- A member whose commits are in the join already gets the outcome `present`.
- The procedure uses no work tree and no index, and it starts no hook. It never moves a branch that exists.
- The procedure fetches and pushes nothing. Fetch the heads of the members first.

```typescript
const join = await client.exec(["git", "join", "make"], {
  base: "origin/main",
  branch: "join-7-8",
  members: [{ name: "#7", head: "refs/remotes/pull/7" }, { name: "#8", head: "refs/remotes/pull/8" }],
});
for (const member of join.members) if (member.outcome === "conflict") console.log(member.name, member.conflicts);
const { members } = await client.exec(["git", "join", "check"], {
  target: join.head,
  members: join.members.filter(({ outcome }) => outcome !== "conflict").map(({ name, head }) => ({ name, head, base: join.base })),
});
```

Give the check the `base` of the join. The default base of a member is the target, and the join has each commit of its members already.

### The proof of a join

After the merge of a join, the branches of the members close. The ancestry of the commits is no proof of the content. A later commit can revert a member, and a merge can keep the other side. So this procedure compares the lines.

| Procedure | Input | Output | Effects |
|---|---|---|---|
| `git.join.check` | `target`, `join`, `members`, `exclude`, `limits` | `target`, `join`, `members`, `held` | reads the repository |

- The procedure takes the added lines of each member from its merge base to its head. A line with fewer than 6 letters and digits does not count.
- A line is there when the target has the same text in the same file or in another file. The spaces do not count.
- A member has a hold when 10 % or more of its lines are missing. It also has a hold when one file with 20 or more added lines lost half of them. `limits` changes these numbers.
- A member that is not in the join has a hold, and so has a member with no line to compare.
- `removals` names the commits that took the missing lines out. `exclude` leaves out made files and data.
- The check sees text, not behavior. A rename in all files looks like a loss. Thus a hold is a question for a reader.
- The procedure fetches nothing and closes nothing. Fetch the heads of the members first.

```typescript
const proof = await client.exec(["git", "join", "check"], {
  target: "origin/main",
  join: "0123456789abcdef0123456789abcdef01234567", // the head of the join, after a squash merge
  members: [{ name: "#7", head: "refs/remotes/pull/7" }, { name: "#8", head: "refs/remotes/pull/8" }],
  exclude: ["pnpm-lock.yaml"],
});
for (const member of proof.members) console.log(member.name, member.holds.length === 0 ? "close it" : member.holds);
```

### Functions for tools of a checkout

These entries register no procedures. A tool uses them when it commits its own files to a checkout that other processes also use.

| Entry | What it gives |
|---|---|
| `@procedures/git/objects` | `readObjects` and `readObjectsSync` read many objects with one start of git. `catFileReader` reads the output in chunks, with no buffer limit. |
| `@procedures/git/work-files` | `headBlobs` records the base of each work file. `workOntoHead` merges the work file with a newer `HEAD` before a commit. `setAside` copies a file with a conflict to an archive. |
| `@procedures/git/ask` | `askGit` asks git a question. Its end is `yes` with the output, `no`, or `fault` with the cause. `isGitAnswer` is the rule for a "no". |
| `@procedures/git/network` | `runNetworkGit` and `runNetworkGitSync` do a push or a fetch with a time limit. At the limit, the whole process tree of git stops. |
| `@procedures/git/change-notes` | `oldestChangeNote` gives the change note that waits the longest for a release, with its age. It has no I/O. `readChangeNotes` reads the notes of a branch from git. |
| `@procedures/git/merge-probe` | `probeMerge` does the merge test of a pull request with a runner that you can replace. `fetchCache` fetches many pull requests in one fetch. `conflictNext` gives the next step of a conflict. |
| `@procedures/git/join-branches` | `joinBranches` joins many branches on one new branch, with no work tree. |
| `@procedures/git/join-check` | `checkJoin` compares the added lines of each member of a join with the target. `addedLines`, `compareLines`, `lineRemovals` and `contentHolds` are its parts with no I/O. |
| `@procedures/git/shared-tree` | `sharedTreeRefusal` gives the reason why a git command is not safe in a shared checkout. `PERMITTED_COMMANDS` names the commands that it knows. |
| `@procedures/git/push-remote` | `pushRepo` gives the GitHub repository that a `git push` in a folder goes to, with no credential of the URL. `gitHubRepoOf` reads the URL of a remote. `ownerRepoOf` reads a value that a person typed, for example the value of `gh --repo`. |
| `@procedures/git/worktree-links` | `unlinkOutside` removes the links of a worktree that go into a different checkout. Use it before a recursive delete of the worktree. |

- `workOntoHead` and `setAside` change all their files or none. A file behind a linked folder and a binary file with two changes are a conflict.
- A function with the name `…Sync` blocks its thread. Do not use it in a server.
- A network command gets the credential helper of the GitHub CLI, and it starts no program that asks for a password. Thus no sign-in window can stop it.
- `runNetworkGitSync` needs the file `network-worker.js` next to `network.js`. In a program that is one file, give the place of your copy as `workerFile`.
- With an SDK of OpenTelemetry, each git command is a span, for example `git merge-file`. `workOntoHead` and `setAside` are spans with the counts of their files.

### The rules of each git command

Each command of this package starts with the same environment and the same options:

- The messages of git are in English (`LC_ALL=C`), and git asks no question on a terminal.
- The color, column, signature, status and diff settings of a person do not change an output.
- The git procedures keep the program for passwords of the host (`GIT_ASKPASS`), because a CI job can give its token with it. The commands of `@procedures/git/network` start none.
- A call with `cwd` reads the repository of `cwd`. In a hook, git sets `GIT_DIR` and `GIT_INDEX_FILE`, and the command does not get them.
- To keep these variables, do not give `cwd`, or give `keepGitEnv: true` to `gitTry`.
- A `GitError` has a mark in place of each credential of a URL.
- `git.fetch`, `git.pull`, `git.push` and `git.clone` have a time limit. `timeout` changes it.

## Complete Procedure List

| Category | Procedure | Description |
|----------|-----------|-------------|
| **Repository State** | `git.status` | Get repository status |
| | `git.log` | Show commit history |
| | `git.diff` | Show changes |
| | `git.nameStatus` | List the changed paths with their status |
| | `git.show` | Show a commit, or a file at a commit |
| | `git.blame` | Show the commit and the author of each line |
| | `git.revParse` | Give the hash or the name of a ref |
| | `git.changeNotes` | List the change notes that wait for a release |
| | `git.branch` | Branch operations (deprecated) |
| | `git.init` | Initialize repository |
| **Branches and Tags** | `git.branch.list` | List the branches |
| | `git.branch.add` | Make a branch |
| | `git.branch.delete` | Delete a branch |
| | `git.tag.list` | List the tags |
| | `git.tag.add` | Make a tag |
| | `git.tag.delete` | Delete a tag |
| **Merge and Rebase** | `git.merge` | Merge into the current branch |
| | `git.merge.abort` | Stop a merge with conflicts |
| | `git.merge.probe` | Test the merge of a pull request in a bare cache |
| | `git.join.make` | Join many branches on one new branch |
| | `git.join.check` | Prove that a join of branches lost no line |
| | `git.rebase` | Rebase the current branch |
| | `git.rebase.continue` | Continue a rebase |
| | `git.rebase.abort` | Stop a rebase |
| **Working Trees** | `git.worktree.list` | List the working trees |
| | `git.worktree.add` | Add a working tree |
| | `git.worktree.remove` | Remove a working tree |
| | `git.worktree.unlink` | Remove the links of a working tree that go out of it |
| **Undo** | `git.reset` | Move `HEAD`, reset the index or the working tree |
| | `git.restore` | Restore files |
| **Trees and Refs** | `git.tree.write` | Write a tree from a base tree and changed files |
| | `git.tree.commit` | Make a commit of a tree |
| | `git.ref.update` | Move a ref that has the expected value |
| **Objects and Texts** | `git.objects.read` | Read many objects with one start of git |
| | `git.mergeFile` | Merge three texts |
| | `git.sharedTree.check` | Tell if a git command is safe in a shared checkout |
| **Staging & Commits** | `git.add` | Stage files |
| | `git.commit` | Create commit |
| | `git.checkout` | Checkout branch/files |
| **Remote Operations** | `git.push` | Push to remote |
| | `git.push.repo` | Give the GitHub repository of a push |
| | `git.pull` | Pull from remote |
| | `git.fetch` | Fetch from remote |
| | `git.clone` | Clone repository |
| | `git.remote` | Get the URL of a remote |
| | `git.remote.set` | Set the URL of a remote |
| **Predicates** | `git.hasChanges` | Check for any changes |
| | `git.hasStagedChanges` | Check for staged changes |
| | `git.hasUnstagedChanges` | Check for unstaged changes |
| | `git.hasUntrackedFiles` | Check for untracked files |
| | `git.hasLocalCommits` | Check for unpushed commits |
| | `git.isClean` | Check if working dir is clean |
| **Stash** | `git.stash.list` | List stashes |
| | `git.stash.push` | Save to stash |
| | `git.stash.pop` | Apply and remove stash |
| | `git.stash.apply` | Apply stash |
| | `git.stash.drop` | Delete stash |
| | `git.stash.export` | Export stash as patch |
| | `git.stash.import` | Import stash from patch |

## Usage Examples

### Complete Git Workflow

```typescript
// 1. Check status
const status = await client.exec(["git", "status"], {});
console.log(`On branch ${status.branch}`);

// 2. Stage changes
await client.exec(["git", "add"], { all: true });

// 3. Create commit
const commit = await client.exec(["git", "commit"], {
  message: "feat: implement new feature",
});

// 4. Push to remote
await client.exec(["git", "push"], {
  remote: "origin",
  setUpstream: true,
});
```

### Conditional Operations with Predicates

```typescript
const { value: hasChanges } = await client.exec(["git", "hasChanges"], {});
if (hasChanges) {
  await client.exec(["git", "stash", "push"], {
    message: "Auto-stash before pull",
  });
}

await client.exec(["git", "pull"], { rebase: true });

const { value: hasStashes } = await client.exec(["git", "stash", "list"], {});
if (hasStashes.count > 0) {
  await client.exec(["git", "stash", "pop"], {});
}
```

### Branch Management

```typescript
// Create feature branch
await client.exec(["git", "checkout"], {
  ref: "feature/new-feature",
  create: true,
});

// Work on feature...
await client.exec(["git", "add"], { all: true });
await client.exec(["git", "commit"], { message: "feat: complete feature" });

// Merge to main
await client.exec(["git", "checkout"], { ref: "main" });
await client.exec(["git", "pull"], {});

// Merge it, then delete the feature branch
await client.exec(["git", "merge"], { ref: "feature/new-feature" });
await client.exec(["git", "branch", "delete"], { name: "feature/new-feature" });
```

### Working with Remotes

```typescript
// Clone repository
const clone = await client.exec(["git", "clone"], {
  url: "https://github.com/user/repo.git",
  dest: "./my-repo",
});

// Set remote
await client.exec(["git", "remote", "set"], {
  name: "upstream",
  url: "https://github.com/original/repo.git",
});

// Fetch from upstream
await client.exec(["git", "fetch"], {
  remote: "upstream",
  prune: true,
});
```

## Dependencies

```mermaid
graph LR
    A[@procedures/git] --> B[@procedures/client]
    A --> C[zod]

    B -.->|provides| D[Client & Procedure System]
    C -.->|provides| E[Schema Validation]

    style A fill:#e1f5ff
    style B fill:#ffe1e1
    style C fill:#fff4e1
```

- **`@procedures/client`** - Core client library providing the procedure system
- **`zod`** - Schema validation library
- **`@mark1russell7/files`** - The rules of `.gitignore` files, for the entry `@procedures/git/repo-files`

## Integration with Ecosystem

### Used By

```typescript
// bundle-dev/src/register.ts
import "@procedures/git/register"; // registers its procedures

// client-lib uses git procedures internally
import { gitStatus, gitAdd, gitCommit } from "@procedures/git";
```

### Usage in client-lib

The `client-lib` package uses git procedures extensively for package management:

```typescript
// From client-lib/src/git/operations.ts
export async function stageAll(cwd: string, ctx: ProcedureContext): Promise<void> {
  await ctx.client.call(["git", "add"], { all: true, cwd });
}

export async function commit(
  message: string,
  cwd: string,
  ctx: ProcedureContext
): Promise<string> {
  const result = await ctx.client.call(["git", "commit"], { message, cwd });
  return result.hash;
}
```

## Configuration

### Registration

An import of the package root registers nothing. Import the `./register` entry to register the procedures in the global registry:

```typescript
import "@procedures/git/register";
```

The `client.procedures` field of `package.json` names that entry. `mark` finds the package by this field:

```json
{
  "client": {
    "procedures": "./dist/register.js"
  }
}
```

### Build Scripts

```bash
# Build the package
pnpm build

# Type check
pnpm typecheck

# Clean build artifacts
pnpm clean
```

## Advanced Usage

### Direct Function Imports

The handlers start git themselves. Their context is optional: it gives only the abort `signal`.

```typescript
import { gitStatus, gitCommit, gitPush } from "@procedures/git";

const status = await gitStatus({ cwd: "./repo" });
await gitCommit({ message: "feat: new feature", cwd: "./repo" });
await gitPush({ remote: "origin", cwd: "./repo" }, { signal: AbortSignal.timeout(60_000) });
```

### The git runner and the porcelain parser

The package root also exports the functions that the procedures use:

- `git(args, { cwd, signal, input, env })` starts git with an argument list and gives its stdout. It throws a `GitError` when git fails, and an `Error` with the signal when a signal ended git.
- `parsePorcelainV1(output)` reads the output of `git status --porcelain=v1 -z`.
- Each entry has `xy` (the two status letters), the exact `path`, `status` and `staged`. A rename or a copy also has `from`.
- `classifyStatus(xy)` gives the `status` and `staged` of two status letters.

```typescript
import { git, parsePorcelainV1 } from "@procedures/git";

const output = await git(["status", "--porcelain=v1", "-z", "--untracked-files=all", "--", "ledger"], { cwd: "./repo" });
const untracked = parsePorcelainV1(output).filter((entry) => entry.status === "untracked");
```

### The protocol of a credential helper

git starts a credential helper with `get`, `store` or `erase`, and writes the description of a credential to its stdin.

- `parseCredentialRequest(text)` reads that text. It leaves out each attribute that it does not know.
- `formatCredential(credential)` writes the answer. It refuses a value with a line end, because that value can add an attribute.
- A `GitCredentialError` names the line or the attribute. Its message holds no value, because a value can be a secret.
- The two functions are plain functions and not procedures: a call record of a procedure can keep its input.

```typescript
import { formatCredential, parseCredentialRequest } from "@procedures/git";
import { text } from "node:stream/consumers";

if (process.argv[2] === "get") {
  const { host, path } = parseCredentialRequest(await text(process.stdin));
  const { token, expiresAt } = await tokenFor(host, path); // your own source of tokens
  process.stdout.write(formatCredential({ username: "x-access-token", password: token, passwordExpiryUtc: expiresAt }));
}
```

### The facts of git from its files, with no process

The entry `@procedures/git/repo-files` reads the facts of a repository from the files of git, with no git process. A scan of many working trees thus starts no process for each tree. The reads are synchronous, through a `GitFileAccess`. `nodeGitFileAccess()` reads the local disk.

- `GitRepoFiles` reads the refs, the loose objects and the pack files with their deltas. `unpushed(commit)` counts the commits on no remote, as `git rev-list --count <commit> --not --remotes` does.
- `worktreesFromFiles(main, repo, files)` gives the worktrees, as `git worktree list --porcelain` gives them.
- `cleanFromFiles(tree, repo, files)` tells if a linked tree is clean, as `git status --porcelain` gives no line. It reads the index and the rules of each `.gitignore` file.
- `parseIndex(bytes)` reads the index of git, versions 2, 3 and 4. `applyDelta(base, delta)` applies a delta of a pack.

Each read gives a fact only when it is sure. Otherwise it gives `null`, and the caller asks git. A test compares each fact with the answer of git.

```typescript
import { cleanFromFiles, GitRepoFiles, nodeGitFileAccess, worktreesFromFiles } from "@procedures/git/repo-files";

const files = nodeGitFileAccess();
const repo = new GitRepoFiles("/work/app/.git", files);
for (const tree of worktreesFromFiles("/work/app", repo, files) ?? []) {
  const clean = cleanFromFiles(tree.path, repo, files); // true, false, or null: then ask git status
  const ahead = tree.head === null ? null : repo.unpushed(tree.head);
}
```

The rules of `.gitignore` files come from `@mark1russell7/files/ignore`.

### Custom Registration

```typescript
import { createProcedure, registerProcedures } from "@procedures/client";
import { gitStatus, GitStatusInputSchema } from "@procedures/git";

// Register under custom namespace
const customStatusProcedure = createProcedure()
  .path(["custom", "git", "status"])
  .input(GitStatusInputSchema)
  .handler(gitStatus)
  .build();

registerProcedures([customStatusProcedure]);
```

## The root of the files

A host with a root (`mark --fs-root`, `procedure-server --fs-root`, `MCP_FS_ROOT`) confines each `git.*` procedure to the root (roadmap R33, tracker item O35). Without a root, nothing changes.

- The working folder `cwd` must be in the root, and its default is the root. The pathspecs `paths`, the `path` of `git.blame` and of the worktree procedures, and the `dest` of `git.clone` start at `cwd`. They must be in the root too.
- `GIT_CEILING_DIRECTORIES` is the parent of the root, so git does not find a repository above the root.
- The configuration of the system does not apply. The global configuration has only `user.name`, `user.email` and `init.defaultBranch` of the host, so a credential helper of the host does not apply.
- Git starts no hook and no `core.fsmonitor` program. Only the transports https, http, ssh and git are permitted, and git does not go into a submodule.
- Before the first command in a folder, the procedure examines the repository. It refuses a repository outside the root, a repository with submodules, and a configuration key that starts a program. Examples are `filter.*.clean`, `core.sshCommand`, `credential.helper` and `include.path`.
- A refusal is `FORBIDDEN` with the reason `outside-root`. The error names each refused key.

The list of the keys is in [CAPABILITIES-2026-10.md](../documentation/CAPABILITIES-2026-10.md#git-under-a-root).

## A capability without process

When the capability of a call does not permit `process`, each `git.*` procedure gets these rules, also without a root:

- Git starts no hook, no `core.fsmonitor` program and no remote helper, and git does not go into a submodule.
- Before the first command in a folder, the procedure examines the repository. It refuses a configuration key that starts a program, also in an included file. Examples are `filter.*.clean`, `diff.external` and `core.sshCommand`.
- It refuses a repository with submodules, and a URL with `::`.
- The programs of the system and global configuration apply, because they are programs of the host.
- A refusal is `FORBIDDEN` with the reason `effects-exceeded`. The error names each refused key.

The rules are in [CAPABILITIES-2026-10.md](../documentation/CAPABILITIES-2026-10.md#git-under-a-capability-without-process).

## Error Handling

All git procedures may throw errors for invalid operations:

```typescript
try {
  await client.exec(["git", "commit"], {
    message: "feat: new feature",
  });
} catch (error) {
  if (error.message.includes("nothing to commit")) {
    console.log("No changes to commit");
  } else {
    throw error;
  }
}
```

## Performance Considerations

- **Command Execution**: Each procedure spawns a git process
- **Large Repositories**: Operations may be slower on repos with extensive history
- **Batch Operations**: Use predicate checks to avoid unnecessary operations
- **Stash Export/Import**: Useful for snapshotting state without git history overhead

## Troubleshooting

### Git Not Found

Ensure git is installed and in PATH:
```bash
git --version
```

### Permission Errors

Check repository permissions:
```bash
ls -la .git
```

### Detached HEAD State

Use `git.checkout` to return to a branch:
```typescript
await client.exec(["git", "checkout"], { ref: "main" });
```

## License

MIT

## Related Packages

- [@procedures/client](https://github.com/mark1russell7/client) - Core client library
- [@procedures/lib](https://github.com/mark1russell7/client-lib) - Library management (uses git procedures)
- [@procedures/pnpm](https://github.com/mark1russell7/client-pnpm) - PNPM wrapper
- [@procedures/bundle-dev](https://github.com/mark1russell7/bundle-dev) - Development bundle
