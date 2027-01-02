---
"@procedures/git": patch
---

A procedure that reads a repository writes no file of it.

- `git.status`, `git.diff` and the other reads set `GIT_OPTIONAL_LOCKS=0`. Before, a read could write the index again, and a second git command could fail on its lock.
- The examples of the README run as tests. The examples of `git.stash` and of a clone are correct now.

PATCH: a repair before 1.0.0.
