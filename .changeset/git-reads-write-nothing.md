---
"@procedures/git": patch
---

A procedure that reads the status of a repository does not write its index.

- `git.status`, `git.hasChanges` and `git.isClean` set `GIT_OPTIONAL_LOCKS=0`. Before, such a read could write the index again, and a second git command could fail on its lock. `git diff` does not read this variable, so `git.diff`, `git.nameStatus` and `git.hasUnstagedChanges` can still write the new times of the files into the index.
- The examples of the README run as tests. The examples of `git.stash` and of a clone are correct now.

PATCH: a repair before 1.0.0.
