---
"@procedures/git": patch
---

Add the procedures `git.push.repo` and `git.worktree.unlink`, and the function `ownerRepoOf` of `@procedures/git/push-remote`. `pushRepo` asks git through `askGit`, so an unknown remote or a folder with no checkout gives no error span.
