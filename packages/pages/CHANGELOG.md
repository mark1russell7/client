# @procedures/pages

## 0.72.0

### Patch Changes

- 26ff3ff: The new package `@procedures/pages` gives the catalog of view components as five procedures. They are `components.list`, `components.describe`, `components.rank`, `components.validate` and `components.draw`, as thin calls of the entry `/catalog` of `@mark1russell7/splay`. A host gives its catalog, its source adapters and its step runner to `createPagesModule`. `components.draw` checks the props first. Then it reads the rows inline or through a binding, and gives a draw plan or the problems. Each read has a bound: a row limit of the plan, a row limit and a time budget for each step of a binding, and a time budget for the read of the source. Each procedure gives a span, a point of the histogram `procedures.pages.duration` and a log record for a failure. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
