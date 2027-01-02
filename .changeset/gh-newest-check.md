---
"@procedures/gh": patch
---

One rule tells which check is the newest, and a red check is never read as green.

- A check is its workflow and its name. Before, `newestState` and `gh.commit.rollup` read a red job as green when another workflow had a green job with the same name. `ROLLUP_SELECTION` now asks for the workflow run and the status of each check.
- A check that waits for a runner has no start time, and it counts as the newest. The state is then `PENDING`, not `SUCCESS`.
- `checkVerdict` and `gh.pr.verdict` keep a red job when a newer run of the same workflow does not have the job, or skips it. Before, the verdict was `passed`.
- `latestChecks`, `newestResults`, `newestState` and `checkVerdict` use one rule, one state function and one set of words, so they agree on each list.

A caller with its own GraphQL query adds `status` and `checkSuite { workflowRun { databaseId workflow { name } } }` to its check runs, or uses `ROLLUP_SELECTION`.

PATCH: a repair before 1.0.0. The new fields of `RollupContext` are optional.
