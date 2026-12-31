# @procedures/collections-summary-tree

## 0.77.1

### Patch Changes

- fbcc6f5: New versions of the home packages give new procedures: the due, the first and the last fire time of a schedule (`algebra.cron.dueFire`, `firstFire`, `lastFire`), the cycles of a directed graph (`collections.graph.directedCycles`, `cycleThrough`), the unique keys of a list (`collections.uniqueKeys`), and the facts, the check and the copy of the databases of a folder (`sqlite.databaseFacts`, `checkDatabases`, `copyDatabases`, `databaseNames`). The four sqlite procedures are not tools of the MCP server yet. The charts of `@procedures/pages` accept the field kind `json` and the field role `content` of splay.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/compiler@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/compiler@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/compiler@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/compiler@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/compiler@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.
  
  - `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
  - `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
  - `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
  - `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/compiler@0.75.1

## 0.75.0

### Patch Changes

- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/compiler@0.74.1

## 0.74.0

### Patch Changes

- 20898a9: An HTTP call and a command of `mark` keep handles until their end.
  
  - The HTTP face gives each call a handle scope, also each call of a batch. A `client.chain` can open a database, use it and close it in one call. The end of the call closes each object that is still open, before the answer or at the end of the stream. Before, a procedure with handles got `NOT_ACCEPTABLE` over HTTP. The option `handles: false` of `procedureHandler` and `HttpServerTransport` keeps that behavior.
  - `localFace()` gives the same scope to each call, so the cold mode of `mark` has it. A program of `mark --json` has one scope.
  - `client.exec()` and `client.execStream()` have the option `handles`: the scope of each local call of the program.
  - `handleInCallScope()` is new: it handles one request with a handle scope of its own. `HandleScope` has the option `lifetime`, for the text of the error of a handle that is not open.
- 333fc00: A record handle takes two forms in an input: a handle or the inline object. The inline object is the record with a sub-program for each function field. Before, a record that no pure factory gives was a handle only, so the inline form was dropped, for example the record `Handler` of a package with effects that are not pure.
  
  - The input schema of such a record is `anyOf` a handle or the inline object. The handle stays the first member. An output stays a handle only.
  - The loader opens each form. A value with the one key `handle` comes from the handle scope of the caller. Any other object is the inline form, and its sub-programs become functions. An inline record with its own field `handle` is no longer read as a handle.
  - The generator gives no inline form in three cases: the input names more than one record, another member of the input has a sub-program, or the record is not JSON in an input.
  - The manifests of `@procedures/collections` and `@procedures/collections-summary-tree` are written again. Each procedure that takes a record accepts the inline form too, and no procedure changes its output. The manifests grow, because each use of a generic record has its own definition.
  
  PATCH for each package: before 1.0.0, a backward-compatible feature raises PATCH. Each input accepts more values than before, and no value that was accepted is refused.
- 20898a9: More functions of the libraries are procedures.
  
  - `@procedures/collections`: the functions of a lazy sequence (`map`, `filter`, `flatMap`, `take`, `skip`, `chunk`, `window`, `zip` and the others), `toMap`, `ttlCache`, `lruCache` and `hasCapability`. A sequence gives a list of at most 100,000 items.
  - `@procedures/collections-summary-tree`: `leaves`.
  - `@procedures/cue`: `resolveFeatures`.
  - `@procedures/optional`: `filter` and `tryCatch`. The error of `tryCatch` is a record with no stack.
  - `@procedures/service`: `quotaStep`.
  - `@procedures/sqlite`: `ensureProjection`, `listRecoveries` and `sqliteFault`. A host with a root refuses the first two.
  - `@procedures/text`: `text.lines.textLines`, `text.redact.findSecretShapes`, `text.redact.findSecretShapesInValue` and `text.redact.redactSecretShapes`.
  - `@procedures/bundle-mcp`: the list of the tools does not change. `mcpExclude` names the three new procedures of `@procedures/sqlite`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No export goes or changes its type.
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0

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
