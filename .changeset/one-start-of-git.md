---
"@procedures/git": patch
"@procedures/snapshot": patch
"@procedures/lib": patch
---

Each command of git starts with the same environment, options and limits, and an error holds no credential of a URL.

- A call with `cwd` reads the repository of `cwd`, also in a hook that has `GIT_DIR`. `keepGitEnv` keeps the variables of the hook.
- The messages of git are in English, so a conflict has the same answer on each computer. `git.stash.push` tells correctly if it made a stash.
- The color, column, signature, status and diff settings of a person do not change an output. A status always has the untracked files.
- `git.fetch`, `git.pull` and `git.push` have a time limit of 10 minutes, and `git.clone` has 30 minutes. New: the input `timeout` changes it. git asks no question on a terminal.
- A `GitError` has a mark in place of each password or token of a URL, in its message and in its fields.
- New: `git.remote` tells in `hasCredentials` that the URL holds a credential, and `credentials: false` removes it. `snapshot.create` and `lib.scan` use it.
- A command of `@procedures/git/network` starts no program that asks for a password. The procedures keep the `GIT_ASKPASS` of the host.
- `runNetworkGitSync` tells at once that the file of its worker is missing.

PATCH: repairs, and new optional inputs and fields, before 1.0.0.
