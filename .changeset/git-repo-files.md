---
"@procedures/git": patch
---

The new entry `@procedures/git/repo-files` reads the facts of a repository from the files of git, with no git process. `GitRepoFiles` reads the refs, the objects and the packs, and counts the commits on no remote. `worktreesFromFiles` gives the worktrees, `cleanFromFiles` tells if a linked tree is clean, and `parseIndex` reads the index. `nodeGitFileAccess` reads the local disk. Each read gives `null` when it is not sure. A patch, as the rule for 0.x gives for a new feature.
