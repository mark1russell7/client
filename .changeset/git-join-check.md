---
"@procedures/git": patch
---

The new procedure `git.join.check` proves that a join of branches lost no line.

- It compares the added lines of each member with the target, and it finds a line that moved to another file.
- A member with too many missing lines has a hold. The answer names the files and the commits that took the lines out.
- It reads only the repository: no fetch, no work tree and no write.
- The new entry `@procedures/git/join-check` has the function `checkJoin` and its parts with no I/O.
- Each check and each member is a span with its counts, and a counter has the members by outcome.

A patch: the rule for 0.x gives a PATCH for a new feature.
