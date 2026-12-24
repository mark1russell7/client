---
"@procedures/git": patch
---

A new entry `@procedures/git/join-branches` and its procedure `git.join.make` join many branches on one new branch. Only the join then goes through the checks. The merges use no work tree and no index, and they start no hook. A branch with a conflict stays out, and the answer names its files. `git.join.check` proves after the merge that no line is lost.
