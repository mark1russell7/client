---
"@procedures/git": patch
---

Two new entries help a tool that pushes from worktrees and removes them.

- `@procedures/git/push-remote`: `pushRepo(folder, { remote })` gives the GitHub repository of a push. It reads the push remote of the branch, a `pushurl` and an `insteadOf`.
- `@procedures/git/worktree-links`: `unlinkOutside(tree)` removes each link in `node_modules` that goes out of a linked worktree. A delete of the worktree then keeps the files of the main checkout.
