---
"@procedures/git": minor
---

A git that a signal ended is no answer. `gitTry` gives the field `signal`. The questions with the answer "no" at exit code 1, for example an ancestor check or a merge check, throw an error with the signal. Before, they answered "no".

This is a MINOR version before 1.0.0, because the class of one error changes. When a signal ended git, `git()` throws an `Error` that names the signal, not a `GitError` with the exit code 1. A time limit and an abort already gave an `Error`. `gitMergeFile` and the check of a join now give these errors too, and an error for a git that did not start. Before, they gave a `GitError` for each of them. To handle a signal in a `catch`, do not test for `GitError`, or call `gitTry` and read `signal`.
