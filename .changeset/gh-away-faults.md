---
"@procedures/gh": patch
---

A failed read of GitHub tells if GitHub is away, and the procedure `gh.fault.kind` gives the kind of a failure text.

- `READ_FAULT_KINDS` has the new kind `no-link`: the connection to GitHub failed.
- A fault has the new optional field `away`: true when a later read can pass with no change of the caller.
- The words `returned error: 5xx` of git and an answer that is cut have their kinds.
- `ReadFaultError.of` makes the error from the output of a failed command.
