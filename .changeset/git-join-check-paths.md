---
"@procedures/git": minor
---

The proof of a join sees each lost path, and the merge probe repairs its cache.

- `git.join.check` gives the field `lost` for each member: a binary file, a file with short lines only, a mode or a deletion that the join dropped. Each one is a hold. Before, such a loss gave no hold.
- A member that only removes lines has no hold of its own now, because the check compares its paths.
- The configuration of the user does not change the answer of `git.join.check` and `git.changeNotes`. Before, `diff.orderFile`, `diff.interHunkContext`, `grep.lineNumber`, `log.showRoot` and `log.diffMerges` changed it or stopped the command.
- `git.merge.probe` gives the right answer to callers at the same time. The commands for one cache run one after the other. A ref that a different process holds gets one more fetch.
- A cache that lost an object, because its lender dropped it, gets the object again. Before, each later test of this cache failed until a person deleted the folder.
- **Breaking:** `JoinMemberCheck` has the new field `lost`. Add it to a result that your code makes.

MINOR: a breaking change of a type before 1.0.0.
