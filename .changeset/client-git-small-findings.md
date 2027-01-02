---
"@procedures/git": patch
---

Many small repairs of the git procedures. Each new field and each new option is additive.

The procedures:

- `git.stash.pop` and `git.stash.apply` give `conflict` only for conflicts that were not there before. `git.stash.export` gives the hash and the message of the stash that it exports.
- `git.clone` names its folder by the rule of git. `git.restore` reads each path as a name and not as a pattern.
- `git.remote.set` takes `pushUrl` and gives `pushUrls`. `git.fetch` with `all` gives `remotes`, and refuses one remote or a branch.
- `git.log` gives the text of each message with `body: true`. `git.show` gives a binary file in base64, with `encoding` and `binary`.
- `git.tree.write` gives the removed paths that were not there in `missing`, and refuses the removal of a folder.
- `git.mergeFile` takes `labels` for the conflict marks.
- A count, a depth and an index are whole numbers.

The guard of a shared checkout:

- It permits `git clean -n`. Each refusal has its own reason and a next step.

The start of git:

- A signal and a time limit also stop the examination of a repository. An error names a working folder that is not there.
- The entries `ask` and `push-remote` load no procedure and no schema.
- The package root also exports the handlers of the predicates, of `git.push.repo` and of `git.worktree.unlink`.
- `ownerRepoOf` gives no user, no password and no folder of a page as the owner.

The reads of git files (`@procedures/git/repo-files`):

- The reads give `null` in each case that only git can decide. Examples are the reftable format, grafts, replaced objects and a file that the reader cannot read.
- The reader of the index reads each path of version 4 correctly. Such a path can share a part of a letter with the path before it.
- `readRefs` misses no branch while git packs the refs.
- An object over 128 MB gives `null`, and a walk of many commits opens each pack file only some times.
- New names: `StoredObject`, `REPO_FILES_SCOPE`, `REPO_FILES_ATTRIBUTES`, `GitFileStat.executable`, `IndexEntry.assumeUnchanged`, and `refsInFiles`, `bare`, `refIsAbsent` and `hasReplacements` of `GitRepoFiles`.
- `GitObject` of this entry is deprecated. Use `StoredObject`.

The reads of objects and the work files (`/objects`, `/work-files`):

- `readObjectsOrThrow` and `readObjectsOrThrowSync` give the error of git. They also read a name with a line end. An ambiguous short hash has the type `ambiguous`.
- `setAside` keeps the first archive copy when a second call has the same time.
- The functions delete no file out of the root, and no file below a folder of HEAD.
- A JSON file with comments goes to the text merge, because its two sides do not parse.

The change notes (`/change-notes`):

- `isChangeNote` refuses the other Markdown files that Changesets does not read: `README.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md` and a name with a first dot.
- The error of a damaged `pre.json` names its path.

The network commands (`/network`):

- `isNetworkGit` knows `pull`, `clone`, `ls-remote`, and the words of `remote` and `submodule` that use the network.
- `networkArgs` puts the credential helper first, also before other `-c` pairs of the caller. Before, a caller with a `-c` pair got no helper. A caller that names its own helper keeps its arguments.
- The outcome names a signal, an abort and an output that is not whole.
- The functions throw a `RangeError` for a time limit that is not over 0.
- `runNetworkGit` takes a `signal`. The synchronous form stops the tree of git before it ends its worker.
- `gitTimeoutOf` is deprecated. The name `gitSubcommand` of this entry is deprecated too: import it from `/shared-tree`.

The merge probe (`/merge-probe`, `git.merge.probe`):

- The probe takes the names of repositories and branches that GitHub permits, for example `.github` and `fix-#1`.
- A conflicting path has its own characters, also a quote, a tab and a line end.
- The probe repairs a cache folder that is empty, and it leaves no object of a merge in the cache.
- The field `movedTo` tells the new head of a pull request when the target has an old head.
- New options: `fetchMs`, `gitMs` and `signal`. New function: `mergedTree`.

The joins (`/join-branches`, `/join-check`, `git.join.make`, `git.join.check`):

- `joinBranches` refuses a branch that exists before the merges. When a different process makes the branch first, the error has the hash of the join.
- The variables and the time limit of the caller go to each git command.
- New options of `joinBranches`: `leaveFaults` and `refuseMergeDrivers`. New option of `checkJoin`: `leaveFaults`. The answers then have `faults`. The procedures take these options too.
- `checkJoin` names the commit that took a line out after a move to a different file, and after a squash merge.
- `checkJoin` throws a `RangeError` for a limit that turns its holds off. Each of its git commands has a time limit of 10 minutes (`JOIN_CHECK_GIT_MS`).
- A search for many moved lines reads each file one time.

The links of a worktree (`/worktree-links`, `git.worktree.unlink`):

- `unlinkOutside` tries each link before it fails. Its `UnlinkOutsideError` has the removed links and the links that stay, each with its reason. New option: `report`.
- A submodule with the name `worktrees/<name>` is no linked worktree.
- A link to an absent place in the same tree stays, also when the path of the tree goes through a link.

Each step gives one point of the histogram `procedure.git.step.duration`, with its outcome and the class of its failure. The steps are network commands, merge probes, joins, checks of joins and merges of work files.
