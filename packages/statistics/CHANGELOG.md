# @procedures/statistics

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

- 473c168: The wraps follow the newest versions of their libraries, and each new function has a procedure or a reason. No older procedure changes.
  
  - `algebra.*` (28 procedures): the models of a network card, of netfilter, of routes and of a failover.
  - `algebra.clock.*` (22 procedures): calendar dates, recurrences, schedules with holidays, and the texts of an instant.
  - `algebra.cron.*`, `algebra.openingHours.*` and `algebra.availability.*` (7 procedures).
  - `statistics.*` (13 procedures): two modes, clusters, strata, linear histograms, the reliability of sets and the indices of a Saltelli design.
  - `quantity.*` (4 procedures): the product and the quotient of two units, and the factor between two units.
  - `coeval.query.*` (5 procedures): a query from and to Cypher.
  - `conventions.*` (3 procedures), `boundaries.*` (2), `generators.millsRatio` and `typeset.fonts.inspect.shapingBudget`.
- @procedures/client@0.76.2
  - @procedures/compiler@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1

## 0.76.0

### Patch Changes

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

- a631fca: The procedures come from `@mark1russell7/rigor-statistics` 0.2.44, not from 0.1.29. The package has 155 procedures, and it had 82.
  
  - The new procedures include `statistics.ratchet` and `statistics.robustScale`: the best level that a record of readings held, and the verdict on its newest readings.
  - Other new procedures are the scores and fits of survival, histograms, rooflines, two-level gamma rates and skills, and the value of an answer.
  - The options of the bootstrap procedures have `biasCorrected`, and the options of the rating fits have `start`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. Each old procedure stays, and its new input fields are optional.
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
- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
  - @procedures/compiler@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/compiler@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/compiler@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/compiler@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/compiler@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/compiler@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/compiler@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/compiler@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/compiler@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/compiler@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/compiler@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/compiler@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/compiler@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/compiler@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/compiler@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/compiler@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/compiler@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/compiler@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/compiler@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/compiler@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/compiler@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/compiler@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/compiler@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/compiler@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/compiler@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/compiler@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/compiler@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/compiler@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/compiler@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/compiler@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/compiler@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/compiler@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/compiler@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/compiler@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/compiler@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/compiler@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/compiler@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/compiler@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/compiler@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10
  - @procedures/compiler@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/compiler@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/compiler@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/compiler@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/compiler@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/compiler@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/compiler@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/compiler@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/compiler@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/compiler@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/compiler@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/compiler@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/compiler@0.66.0

## 0.65.0

### Patch Changes

- f1c599f: The generator of `@procedures/compiler` gives the members of a union a canonical sequence. Before, the sequence came from the type ids of TypeScript, and a new call of the checker changed it.
  
  - The `anyOf` and `enum` lists start with the primitive types. The number literals and the bigint literals follow by value. Then come the string literals by code unit. The other types come last, by the code units of their text.
  - The names of the definitions come from the same sequence. Thus a change in a different part of the generator does not rename a definition.
  - A manifest keeps only the definitions that its procedures reach through `$ref`. A function that the generator refused kept dead definitions before.
  
  The manifests of the wrap packages change only in the sequence of their lists, and lose definitions with no reference. Their schemas accept the same values.
- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
- Updated dependencies [420ebdc]
- Updated dependencies [f1c599f]
  - @procedures/compiler@0.65.0
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- c56a6cf: The README of each wrap tells that the release train starts the root script `release-train:update` after it updates a general package. When the check of the wraps fails, the script writes the manifests and the catalogs again.
- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/compiler@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/compiler@0.63.0

## 0.62.1

### Patch Changes

- 4ce6ac9: A `bigint`, a `Map`, a `Set` and an `Iterable` input can go into a procedure: each has a codec, a JSON form.
  
  - The generator of `@procedures/compiler` gives each of these types a schema with the new keyword `x-procedures-codec`. A `bigint` is a decimal string, a `Map` is a list of entries, and a `Set` or an `Iterable` input is a list.
  - The loader `exportsModule()` decodes the input with its schema before the call. In a union, the value goes to the first member whose schema accepts it. The codec of a constructed input is decoded before its factory makes the value.
  - `jsonValue()` gives the JSON form of a `bigint`, a `Map` and a `Set` at each depth. Before, a `Map` and a `Set` became `{}` in JSON, and a `bigint` failed.
  - A sub-program gets the JSON form of each argument, and the function of the package gets the decoded result.
  - An `Iterable` in an output stays exempt with the reason `output-not-json`, because an iterable can have no end. So a sub-program cannot take an `Iterable`.
  - The new exports `CODEC_KEYWORD` and `ExportsCodec` give the keyword and its values.
  - `@procedures/algebra` has 44 procedures (before 41), `@procedures/quantity` has 31 (before 27), and `@procedures/statistics` has 82 (before 81). The new procedures include `quantity.convertExact`, `quantity.parseUnit`, `algebra.parseExpr` and `statistics.runningOf`.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. A manifest with no codec loads as before.
- Updated dependencies [4ce6ac9]
- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/compiler@0.62.1
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- b3e65e7: A function parameter of a wrapped package is a sub-program. A sub-program is one call of a pure procedure, as data. It reads the parameters of the function as `{ "$ref": "<name>" }`. In a program, `"$when": "$never"` keeps it as data.
  
  - The generator gives the position a schema with the keyword `x-procedures-program` (`PROGRAM_KEYWORD`). The keyword gives the names and the schemas of the parameters, and the schema of the result (`ExportsProgram`).
  - The loader compiles the call into a function that gives its value at once. The function uses only operators: the pure procedures of exports manifests that give no promise.
  - The loader finds each operator in the registry of the caller and obeys its `expose` rule. It examines the input of each operator and the result with their schemas.
  - A function that a sub-program cannot give stays exempt with the reason `function-parameter`. A function in an output gives the reason `output-not-json`.
  - A trailing absent argument before a rest parameter stays in its position. Before, the rest moved into the absent parameters.
  - `@procedures/statistics` has 81 procedures, not 74. The statistic of `bootstrap`, `bootstrapClusters`, `bootstrapStrata`, `bootstrapTwo`, `pairedPermutation` and `twoSamplePermutation` is a sub-program. So are the cluster of `bootstrapClusters` and the option `information` of `choosePair`.
- 9efdd12: The new package `@procedures/generators` gives the functions of `@mark1russell7/rigor-generators` as procedures: seeds, hashes, canonical JSON, draws and designs. It is the second wrap package.
  
  - The package has 17 procedures in the namespace `generators`, for 17 of the 31 functions of `@mark1russell7/rigor-generators` 0.2.0. Each procedure has no effects. The README gives the reason for each of the other 14 functions.
  - The generator of `@procedures/compiler` puts a named union into `$defs` one time. Before, a recursive union, for example `DistributionSpec` of `rigor-generators`, overflowed the stack. For an output with an `undefined` member, the schema is the definition or `null`.
  - The generator fails closed on a schema deeper than 64 levels: the function gets an exemption.
  - The manifest of `@procedures/statistics` now has its named unions in `$defs`. The procedures and their inputs do not change.
  - A wrap with `"pure": true` in its `wrap.json` has the gate of kind 1. Its procedures have no effects, and `client.browser` lists its three entries.
  - The new file `wraps.programs.json` holds programs across the pure wraps. `node scripts/wraps.ts check` starts each program two times. The check fails when a result changes, when a program calls a procedure outside the pure wraps, or when no program uses a pure wrap.
  
  PATCH: before 1.0.0, a new package and a backward-compatible fix raise PATCH. No export changes in a way that breaks a caller.
- 870f429: Four new wraps of kind 1, made from the types of their homes, with no procedure written by hand:
  
  - `@procedures/predicates`: 13 of 13 functions of `@mark1russell7/predicates`.
  - `@procedures/quantity`: 27 of 32 functions of `@mark1russell7/quantity`. The other 5 hold a `bigint`.
  - `@procedures/algebra`: 41 of 46 functions of `@mark1russell7/algebra`.
  - `@procedures/optional`: 20 of 23 functions of `@mark1russell7/optional`. The other 3 are overloads.
  
  Each wrap is pure. `wraps.programs.json` has three new programs across the libraries: the netem time of a datagram (algebra and quantity), the side of the median point of a sample (predicates and statistics), and the text of a duration that can be absent (optional and quantity).
  
  Fixes of the generator of `@procedures/compiler`:
  
  - The type `{}` is each JSON value but `null`, as in TypeScript. So `NonNullable<T>` is the schema of `T` without `null`. Before, the schema was an object with no properties, so the output check of `optional.fromNullable` refused a number.
  - `ReadonlyMap` and `ReadonlySet` are not JSON, as `Map` and `Set`. The detail of an exemption now names the type.
  - The description of a parameter has no hyphen of TSDoc. This changes 15 descriptions of `@procedures/statistics` and `@procedures/generators`.
  
  PATCH: before 1.0.0, a backward-compatible feature and a fix raise PATCH. The new packages and procedures add to the API, and the fixed schemas take each value that the function takes.
- Updated dependencies [b7fbc8e]
- Updated dependencies [14f61a7]
- Updated dependencies [b3e65e7]
- Updated dependencies [9efdd12]
- Updated dependencies [870f429]
  - @procedures/compiler@0.62.0
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- 618f48a: The new package `@procedures/statistics` gives the functions of `@mark1russell7/rigor-statistics` as procedures. It is the first wrap package. Its procedures come from the types of the library, not from code written by hand.
  
  - The package has 74 procedures in the namespace `statistics`, for 74 of the 82 functions of `@mark1russell7/rigor-statistics` 0.1.29. Each procedure has no effects.
  - The manifest gives each of the other 8 functions with its reason: 7 have a function parameter, and 1 takes an `Iterable`.
  - The new check `node scripts/wraps.ts check` runs in CI. It fails when the manifest of a wrap package is not current, or when the share of the functions with a procedure falls below the ratchet in `wraps.coverage.json`.
  
  PATCH: before 1.0.0, a new package raises PATCH. No other package changes its exports.
- Updated dependencies [8506442]
- Updated dependencies [56cd2bc]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/compiler@0.61.0
