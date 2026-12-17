---
"@procedures/pages": patch
---

Hidden arguments in `pages.read`, and a time budget with typed errors for the store of the pages.

- An action whose fixed arguments name a workspace that the reader cannot read keeps its place. Its arguments are the marker `HIDDEN_ARGUMENTS`, and `hasHiddenArguments` finds it. `pages.change` refuses a change that writes the marker.
- Each call of the store has a time budget, the field `storeBudgetMs` of the field `pages` (5000 ms). A failed call gives `STORE_TIMEOUT` or `STORE_FAILED` with the operation and the field `retryable`. The words of the store error do not go to the caller.
- Each call of the store has the span `pages.store` and a point of the histogram `procedures.pages.store.duration`.
- A speed gate for `pages.read` and `pages.draw`, fault tests of the store, and the package in the mutation lane.

A patch: the rule for 0.x gives a PATCH for a feature and for a fix.
