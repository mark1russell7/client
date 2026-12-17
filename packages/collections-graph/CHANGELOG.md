# @procedures/collections-graph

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
  - `stopOrder` has no procedure. Its output can hold `Infinity`, and JSON has no form for a number that is not finite (item d40-number-codec).
  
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
