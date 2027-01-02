---
"@procedures/git": patch
---

The guard of a shared checkout and the work files keep the uncommitted changes of other processes.

- `sharedTreeRefusal` has a list of the commands that it knows as safe, `PERMITTED_COMMANDS`. It refuses each other command, for example `checkout-index`, `cherry-pick`, `mv` and an alias.
- `--` with no path after it is no path. A checkout of `.`, of a pattern or of a folder with an end slash is refused.
- The unsafe forms of a safe command are refused: `read-tree -u`, `rm` without `--cached`, `commit --all`, `merge --autostash`, a second option after `--ff-only`, and the short form of an option, for example `--har`.
- New: the option `ownPaths` refuses a checkout of a path that the caller does not own. The option `strict` also refuses a checkout without `ownPaths`, and a merge without `--no-autostash`. `git.sharedTree.check` has both inputs.
- `workOntoHead` and `setAside` replace a symbolic link and do not write the file that it names. They write nothing behind a linked folder.
- CRLF line ends and filters are no change of a work file. A binary file with changes on both sides is a conflict, not an error.
- All the texts are ready before the first write. After a failure, each written file is put back. A `WorkFilesError` names the files that stay changed.

PATCH: repairs, and two new options, before 1.0.0.
