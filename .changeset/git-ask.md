---
"@procedures/shell": patch
"@procedures/git": patch
---

A "no" of git is an answer, and it gives no error in the telemetry.

- `runCommand` has the new option `isAnswer`. It tells if an exit code that is not 0 is an answer of the program. Then the span has no error.
- The new entry `@procedures/git/ask` has `askGit`. It gives `yes` with the output, `no`, or `fault` with the cause.
- The predicates, for example `git.hasLocalCommits`, give no failed span for a branch with no upstream or a folder that is no checkout.
