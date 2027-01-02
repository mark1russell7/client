---
"@procedures/gh": patch
---

Two verdicts on workflows are now correct.

- `gh.workflow.group` and `dispatchVerdict` read `concurrency.queue`. A group with `queue: max` keeps its waiting runs, so a dispatch waits behind them and cancels none. `pendingInputsRisk` gives no run there. `workflowGroups` takes the plain YAML document as an optional second parameter, and reads `queue` from it.
- `gh.workflow.schedule` and `scheduleProblem` name a workflow that is off first, then missing periods, then red runs. Before, an old red run hid that GitHub had stopped the schedule. A workflow that is not active has no `next`.

PATCH: repairs and new optional fields, before 1.0.0.
