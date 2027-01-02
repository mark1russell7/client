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

The reads from the files of git:

- `GitRepoFiles`, `cleanFromFiles` and `parseIndex` give `null` in each case that only git can judge. Examples are a `reftable`, a submodule and a filter.
- `readRefs` misses no branch while git packs the refs.
- The type `StoredObject` is the new name of `GitObject` in the entry `repo-files`. The old name is deprecated.

The joins, the network and the worktrees:

- `git.join.make` refuses a branch that exists before it starts a merge. `git.join.check` names the commit that took a line out, also after a move.
- `joinBranches` and `checkJoin` take `leaveFaults`, which leaves a member out that git cannot read. `joinBranches` also takes `refuseMergeDrivers`.
- `runNetworkGit` and `probeMerge` take a `signal`. `probeMerge` also takes the limits `fetchMs` and `gitMs`.
- `unlinkOutside` tries each link, and its `UnlinkOutsideError` names the links that stay.
- `readObjectsOrThrow` and `readObjectsOrThrowSync` throw the error of git in place of an empty answer.
- `git.changeNotes` follows the rule of Changesets for its other Markdown files.
