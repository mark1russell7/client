# @procedures/pages

## 0.73.0

### Patch Changes

- daa9ed2: Hidden arguments in `pages.read`, and a time budget with typed errors for the store of the pages.
  
  - An action whose fixed arguments name a workspace that the reader cannot read keeps its place. Its arguments are the marker `HIDDEN_ARGUMENTS`, and `hasHiddenArguments` finds it. `pages.change` refuses a change that writes the marker.
  - Each call of the store has a time budget, the field `storeBudgetMs` of the field `pages` (5000 ms). A failed call gives `STORE_TIMEOUT` or `STORE_FAILED` with the operation and the field `retryable`. The words of the store error do not go to the caller.
  - Each call of the store has the span `pages.store` and a point of the histogram `procedures.pages.store.duration`.
  - A speed gate for `pages.read` and `pages.draw`, fault tests of the store, and the package in the mutation lane.
  
  A patch: the rule for 0.x gives a PATCH for a feature and for a fix.
- 351c245: Three procedures for page documents: `pages.read`, `pages.change` and `pages.draw`. The store of the pages is a parameter of the host.
  
  - A read through a page is the intersection of the rights of the caller and the rights of the workspace of the page. A source outside of it gives the reason and no rows.
  - The key of a cached source holds the class of rights of the reader.
  - `pages.change` saves typed changes as a version, keeps them as a proposal, or decides a proposal change by change. An old base gives `CONFLICT`. No procedure makes or removes a page.
  - `pages.draw` checks the output of a call against the JSON Schema of its state field. An output that does not fit gives `BAD_OUTPUT`, and the state stays the same.
  - Each call has a span, a duration point and a log record for a failure. Each read of a source has a child span.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- @procedures/access@0.73.0
  - @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- 26ff3ff: The new package `@procedures/pages` gives the catalog of view components as five procedures. They are `components.list`, `components.describe`, `components.rank`, `components.validate` and `components.draw`, as thin calls of the entry `/catalog` of `@mark1russell7/splay`. A host gives its catalog, its source adapters and its step runner to `createPagesModule`. `components.draw` checks the props first. Then it reads the rows inline or through a binding, and gives a draw plan or the problems. Each read has a bound: a row limit of the plan, a row limit and a time budget for each step of a binding, and a time budget for the read of the source. Each procedure gives a span, a point of the histogram `procedures.pages.duration` and a log record for a failure. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
