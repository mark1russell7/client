---
"@procedures/gh": patch
---

The rules of `@procedures/gh/workflow-rules` read the conditions and the filters as GitHub does.

- `pathFilterFaults` reads the patterns of the path filter, and not only the names of files.
- `lockFilterFaults` reads `paths-ignore` and the trigger `pull_request_target`.
- A condition skips a draft only when the whole condition is false for a draft. The option `evaluate` takes a reader of expressions, for example `evaluateExpression` of `@mark1russell7/conventions`. `gh.workflow.faults` uses it when that package is there.
- A group that cancels only on a different event is a fault.
- `startsOnNoPullRequest` takes the events of the workflow.
- A path pattern that GitHub does not accept is a fault, and a pattern with many stars takes no exponential time.
- The rules find an action with no version. The names of the shared actions and workflows are data, with the default `WORKFLOW_RULE_NAMES`.

PATCH: additions and repairs, before 1.0.0.
