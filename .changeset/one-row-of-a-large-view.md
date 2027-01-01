---
"@procedures/mongo": patch
---

`ViewMaterializer` writes a small change of a large view in one transaction.

- A view with more rows than `maxTransactionRows` no longer writes a new generation for each change. Its run finds the changed rows first, and writes at most `maxTransactionRows` changes in one transaction.
- The hint of that run has the ids of the changed and removed rows, with no `reset`.
- A run of a large view with no change writes nothing.
- A run with more changes, or whose transaction fails, writes a new generation in groups, as before. The pipeline then runs a second time.

PATCH: the option keeps its name and its default, and no export changes. A view of at most `maxTransactionRows` rows has the run of before.
