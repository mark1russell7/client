---
"@procedures/git": patch
---

New procedures make a commit from data, with no index and no working tree. `git.tree.write` writes a tree from a base tree and a list of changed files. `git.tree.commit` makes a commit of a tree. `git.ref.update` moves a ref only when it still has the expected value, and gives the value of the ref when another writer was first.
