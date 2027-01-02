---
"@procedures/gh": patch
---

`@procedures/gh` tells the runs of a concurrency group and the cron lines of the past correctly.

- `dispatchGroups` compares the values of an expression as GitHub does: it knows the base branch and the number of a pull request, a tag and a branch of one name, and it ignores the case of a group. A value that the API does not give makes the verdict `unknown`.
- The verdict `cancels` has the new fields `mayCancel` and `unsure` for the runs that an expression decides.
- `gh.workflow.group`, `gh.workflow.schedule` and `gh.run.merged` read all the states of an open run, and up to 5 pages for each state.
- `cronVersions` takes the newest of two commits of one second, accepts a space in a file name, and gives the cause of an answer with no data.
- `cronVersions` refuses a batch that is not a whole number of 1 or more. Before, a batch of 0 did not end.

PATCH: additions and repairs, before 1.0.0.
