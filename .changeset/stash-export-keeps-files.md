---
"@procedures/git": patch
---

The stash export keeps each file, and a wrong name does not discard local work.

- `git.stash.export` gives the content of the untracked files in `untrackedPatch`. Before, it gave only their names. Binary files are in the patches, and `encoding` is `base64` when a patch has bytes that are not UTF-8.
- `git.stash.import` takes all the fields of an export. It does not change the working tree or the index. Untracked files with no content give `imported: false`.
- `git.checkout`, `git.reset`, `git.log`, `git.diff` and `git.nameStatus` read a ref only as a ref. Before, a ref with the name of a file restored or filtered that file.
- `git.push`, `git.pull` and `git.fetch` refuse a refspec as the branch, for example `+main` or `:main`. `git.push` gives the full name of a local branch to git.
- `git.add` refuses an empty list of paths. Before, it staged the working folder. A call with no `paths` stages the working folder as before.

PATCH: repairs, and new optional fields, before 1.0.0.
