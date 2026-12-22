---
"@procedures/gh": patch
---

Reads that wait for the late answers of GitHub.

- The new function `readMergeable` reads a pull request until GitHub gives its mergeable state. The result is `mergeable`, `conflict`, `closed` or `unknown`. A `null` after the last read is `unknown`, not a conflict.
- The new function `readCommitPulls` reads the pull requests of a commit until GitHub lists one. An empty list after the last read is `unknown`.
- The new function `lateRead` is the loop of both. It uses `retry` of `@mark1russell7/service` on the clock of the caller.
- The new procedures `gh.pr.mergeable` and `gh.commit.pulls` make these reads through `gh api`.
- `readBehindMerge` uses `readMergeable`. A closed pull request stops it at the first read. Its other decisions stay the same.

A patch: the rule for 0.x gives a PATCH for a new feature.
