# @procedures/collections-graph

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

- 333fc00: The exports generator merges equal schema definitions into one. A generic type gave one definition for each use, for example `Err_E` and `Err_E_2` to `Err_E_9` in `@procedures/optional` with the same schema. Each tool schema carries the definitions that it reaches, so each copy cost tokens of context.
  
  - Two definitions are equal when their schemas are equal after each reference points to its merged name. The merge repeats, so a definition that refers to two copies merges too. The first name by code unit stays.
  - Two recursive definitions of the same shape merge. A cycle of two or more definitions merges only when its members were merged before.
  - The manifests of seven wraps are made again. The manifest of `@procedures/optional` falls from 30 KB to 20 KB. The input and output of each procedure accept the same values as before. Only the names of the definitions change, and a name that stood for a copy is gone.
  
  PATCH: before 1.0.0, a backward-compatible change raises PATCH. No procedure changes its path, its input or its output.
- 333fc00: The exports generator has the codec `non-finite`. JSON has no number that is not finite, so `Infinity`, `-Infinity` and `NaN` are the strings `"Infinity"`, `"-Infinity"` and `"NaN"`, as in the JSON mapping of protobuf. The loader encodes such a number as its string in each output, and it decodes the string in an input. The field `nonFinite: true` of an overlay gives each number of the manifest the codec. With no field, the schema of a number does not change.
  
  `collections.graph.stopOrder` and `strategy.search.crowdingDistances` get a procedure. Their wraps set `nonFinite`. No manifest of another wrap changes.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new overlay field is optional, and its default keeps the old schemas. An output that holds a number that is not finite now gives its string, not the number. Before, the check of a number output refused such a value.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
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

- aa09607: A new package: `@procedures/collections-graph` gives 12 of the 13 functions of the entry `/graph` of `@mark1russell7/collections` 0.12.6 as procedures, in the namespace `collections.graph`.
  
  - The generator of `@procedures/compiler` writes each procedure from the types of the entry. Each procedure is pure: it reads nothing and writes nothing.
  - The procedures give shortest paths, alternative paths, critical paths and schedules of tasks. They also give strongly connected components, the minimum hitting set and the reliability of a network.
  - A function in an input is a sub-program. For example, the operations of the ring of `collections.graph.twoTerminalReliability` can call `rational.add` and `rational.mul`, so the reliability is an exact fraction.
  - `stopOrder` has no procedure. Its output can hold `Infinity`, and JSON has no form for a number that is not finite.
  
  The generator of `@procedures/compiler` has a new codec, `typed-array`. A typed array of numbers, for example an `Int32Array`, is a list of numbers in an input and in an output. The items of an integer type have the range of the type. The new keyword `x-procedures-typed-array` (the export `TYPED_ARRAY_KEYWORD`) names the type, so the loader makes the same type from an input. A `Uint8Array` holds bytes, so it stays unwrapped.
  
  The generator also has two new rules:
  
  - An `ArrayLike` is a list. Before, it was an object with a `length`.
  - A property of a type that can be undefined, for example a type parameter with no constraint or `unknown`, can be absent. JSON has no undefined, so before, such a property failed the check of the output when its value was undefined.
  
  The two rules fix four earlier wraps:
  
  - `@procedures/statistics`: `statistics.ridgeSolve` takes the lists `gram` and `moment`. Before, its schema wanted an object with a `length`, so no call passed the check of the input.
  - `@procedures/geo`: the field `values` of the definition `ValueGrid` is a list. Before, it was an object with a `length`.
  - `@procedures/optional` and `@procedures/optional-read`: the field `value` of `Some` and `Ok` can be absent, and the field `error` of `Err` too. Their type parameter can be undefined.
  
  A patch for each package: the rule for 0.x gives a PATCH for a new feature and for a fix.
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
