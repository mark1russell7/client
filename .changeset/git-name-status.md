---
"@procedures/git": patch
---

A parser of `git diff --name-status -z` and a git call that gives its exit code.

- The new function `parseNameStatus` reads the text of `git diff --name-status -z`, with or without `--no-renames`. Each entry has its kind, its status letter and its exact path. A rename or a copy also has its old path and its score. A status letter that git does not document gives the kind `deleted`.
- The new procedure `git.nameStatus` runs the command and gives the entries. It reads the repository and changes nothing. Under a root of the files, its `paths` are pathspecs from `cwd`, as for `git.diff`.
- The new function `gitTry` runs git and gives `{ exitCode, stdout, stderr, success, aborted, truncated, error }` with no throw for the end of git. `git()` now uses it, and it behaves as before.

A patch: the rule for 0.x gives a PATCH for a new feature.
