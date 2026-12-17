# @procedures/collections-summary-tree

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/compiler@0.73.0

## 0.72.0

### Patch Changes

- 4321bb1: A new package: `@procedures/collections-summary-tree` gives 18 of the 21 functions of the entry `/summary-tree` of `@mark1russell7/collections` 0.12.6 as procedures, in the namespace `collections.summaryTree`.
  
  - A tree holds the functions of its spec, so it is not JSON. The procedure `of` keeps the tree in the handle scope of the caller and gives a handle.
  - The other procedures take the handle. A change gives a new handle, and the first tree does not change.
  - The functions of the spec are sub-programs. For example, `monoid.combine` can call `rational.add`, so each summary is an exact fraction.
  - `splitAt` and `split` give a pair of trees, and `leaves` gives a generator. These three functions have no procedure.
  
  The generator of `@procedures/compiler` has a new rule: a record handle. A record is an interface or an object type that is not JSON, for example an object with a function.
  
  - A record is a handle when a function gives it at the top of its result and a function takes it. A pure factory that is not generic keeps its earlier form.
  - The kind of the handle is the package and the name of the type, for example `@mark1russell7/collections#SummaryTreeRecord`.
  - A parameter that takes a record or a list takes the two forms. The loader opens only a handle, so a list goes to the function as it is.
  
  The manifests of `@procedures/geo` and `@procedures/sqlite` are written again with the new rule. No procedure changes its input or its output:
  
  - In `@procedures/geo`, two definitions with the same schema change their names.
  - In `@procedures/sqlite`, `salvageEventLog` still has no procedure. Its reason is now the function in `options.parse`.
  
  The README of `@procedures/collections-graph` names the new package, and it lists the one function of the graph entry with no procedure.
  
  A patch for each package: the rule for 0.x gives a PATCH for a new feature and for a fix.
- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
  - @procedures/compiler@0.72.0
  - @procedures/client@0.72.0
