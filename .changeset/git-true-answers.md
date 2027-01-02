---
"@procedures/git": minor
---

The git procedures give a true answer, or an error.

- **Break:** `git.pull` gives a conflict as an answer (`conflict`, `conflicts`), as `git.merge` does. Before, it was an error.
- **Break:** `git.stash.list` and the predicates, for example `git.hasChanges`, give the error of git when git fails. Before, they gave an empty list or `false`. Outside a repository, the predicates still give `false`.
- **Break:** `git.status` marks a file with a conflict as `unmerged`. Before, it was `modified`.
- **Break:** the input `remote` of `git.pull` has no default value. The default is the remote of the current branch, or `origin`, also with a `branch`.
- `git.pull` pulls the upstream of the branch. It gives `fastForward: true` only for a fast-forward, and it counts only the commits of the remote.
- `git.push` counts the commits of the pushed branch that the remote did not have. Before, it counted the commits of `HEAD`.
- `git.commit` concludes a merge that keeps all of our files. Before, it gave `skipped: true`, and the merge stayed open.
- `git.status` has the new input `pathsFrom: "cwd"`, for paths that `git.add` and `git.restore` can read. Each file has the new fields `index` and `worktree`.
- `git.stash.pop`, `git.stash.apply` and `git.stash.drop` give the new field `error` with the cause.
- `git.branch.list` gives only the branches that exist, with their exact names.
- `git.clone` works with an absolute `dest` and with a repository that has no commit.
- `git.hasUntrackedFiles` reads the whole repository, and not only the folder of `cwd`.
- `askGit` gives a `fault` for a damaged repository. It gives `no` for more plain answers, for example for `git describe` with no tags.
- `pushRepo` reads `remote.pushDefault` also for a detached `HEAD`. It gives nothing when git is slow or fails, and not the repository of `origin`.
- `gitHubRepoOf` reads the other forms of a GitHub URL, for example `ssh://git@ssh.github.com:443/<owner>/<name>`.
- `GitRepoFiles.unpushed` reads a loose remote ref in the place of its old packed line. `cleanFromFiles` gives `null` when a file outside the sparse checkout is present.
- `GitRepoFiles.refs` is new. `readRefs`, `readHead`, `readWorktrees` and `onRemote` are deprecated, and they now use `GitRepoFiles`.

What to do after the update:

- Read `conflict` of the answer of `git.pull`, in place of a `catch` for a conflict.
- Handle an error of `git.stash.list` and of the predicates.
- Add `unmerged` where code looks for a `modified` file with a conflict.
- Give `remote: "origin"` to `git.pull` when the pull must use `origin` for each branch.

MINOR: a break, before 1.0.0.
