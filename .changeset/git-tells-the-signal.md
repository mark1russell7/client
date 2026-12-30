---
"@procedures/git": patch
---

A git that a signal ended is no answer. `gitTry` gives the field `signal`. The questions with the answer "no" at exit code 1, for example an ancestor check or a merge check, throw an error with the signal. Before, they answered "no". `git()` throws an error that names the signal, not a `GitError` with the exit code 1.
