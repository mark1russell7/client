# @procedures/generators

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

- a631fca: The exports generator keeps the name of a union that holds itself. TypeScript makes one flat union of `Expr | undefined` and of `Envelope | Expr`, so the name `Expr` was lost there. The generator then walked the type to its limit of 64 levels, and the function had no procedure or a schema with fewer members.
  
  - A named union that holds itself stays one member of a larger union, as a reference to its definition. Each other union gives the same schema as before.
  - An optional field that is only `undefined`, for example `weight?: undefined`, tells the members of a union apart. It holds no JSON value, so the schema leaves it out. Before, such a field gave the function no procedure.
  - The manifests of `@procedures/generators` and `@procedures/geo` are made again. A copy of the members of a recursive union is now a reference. The input and output of each procedure accept the same values.
  
  PATCH: before 1.0.0, a backward-compatible fix raises PATCH.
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

- 333fc00: The exports generator gives a JSON form to bytes (a `Uint8Array`): a list of integers from 0 to 255, the form of the other typed arrays. The loader makes a `Uint8Array` from the list of an input, and an output of bytes becomes a list. A value out of the range of a byte fails the check of the input.
  
  Bytes are a list, not base64 text. A list is approximately 3 times larger. But a base64 text is also a string, so in a union, for example `string | Uint8Array`, the procedure cannot know the member. A list is not a string, so the union keeps its two members.
  
  The change to each manifest:
  
  - `@procedures/generators`: `sha256Hex` takes a text or a list of bytes. The manifest is 284 bytes larger (0.4 %). The count of procedures stays at 36 of 40.
  - `@procedures/proxy`: `answerBytes`, `encodeWebSocketFrame`, `readWebSocketFrame` and `splitBytes` get a procedure, so 6 of 14 functions have one (before: 2). The manifest is 5261 bytes larger (68 %).
  - No manifest of another wrap changes.
  
  MINOR: before 1.0.0, a breaking change raises MINOR. The input `head` of `proxy.readHttpHead` and `bytes` of `proxy.webSocketFrameLength` was an HTTP response (`{ "answer": {...} }`), and the procedure made its bytes. At this time it is a list of bytes: the procedure `proxy.answerBytes` gives them. The packages are in one fixed group, so `@procedures/generators` gets the same version. Its own change is a new input form only.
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

### Minor Changes

- ee799cf: `@procedures/generators` takes `@mark1russell7/rigor-generators` 0.2.10. The package gives 36 of the 40 functions of the library as procedures, in the namespace `generators`.
  
  - New procedures: `productRows`, `matrixRows`, `breaksRule` and `coveringSubset` give the rows of a test design, with the forbidden combinations of the library. `logGamma`, `logBeta` and `betaShares` give the functions of a beta law. `oneAtATimePoints` gives the points of a one-at-a-time design.
  - `coveringRows` and `tupleCoverage` take the new option `forbid`.
  - The input of `generators.sha256Hex` is `{ "value": "abc" }`. Before, it was `{ "text": "abc" }`, because the library renamed the parameter. The procedure takes a text. A `Uint8Array` has no JSON form yet.
  - `createSha256` has no procedure. It gives an object with the methods `update` and `digest`.
  
  The generator of `@procedures/compiler` has a new rule. A parameter of a union type with some members that are not JSON takes the members that are JSON. An example is the string of `string | Uint8Array`. The procedure then takes a part of the inputs of the function, so each input is correct. The description of the parameter names the other members.
  
  A definition and an output do not get this rule. There, the value can be a member that is not JSON.
  
  In `@procedures/sqlite`, the rule changes the detail of three exemptions, but no procedure. `ensureProjection`, `openCheckedEventLog` and `openEventLog` stay exempt for a different part of their signature.
  
  `@procedures/generators` gets a MINOR: the rule for 0.x gives a MINOR for a breaking change. The input of `generators.sha256Hex` changes its property `text` to `value`. `@procedures/compiler` and `@procedures/sqlite` get a PATCH: the rule for 0.x gives a PATCH for a new feature and for a fix.

### Patch Changes

- 28cf8f0: The generator of `@procedures/compiler` wraps three more kinds of export:
  
  - A function that gives a function becomes one procedure with the inputs of the two calls. The procedure calls the first function, then the function that it gives, and gives the result. The new field `secondCall` of the procedure names the inputs of the second call. A rest parameter in the second call, or a second-call input with the name of a first-call input, stays unwrapped.
  - A type that is an indexed access, a conditional type or a substitution gets the schema of its constraint.
  - A function parameter that gives `T | Promise<T>` takes a sub-program that gives `T`. A function parameter that gives only a promise stays unwrapped.
  
  Thus `@procedures/generators` gives more functions of `@mark1russell7/rigor-generators` as procedures, for example `generators.mulberry32`, `generators.sampler`, `generators.familyMap`, `generators.coveringRows` and `generators.shrinkPointAsync`. The tests of the package include property tests and a check of the spans of each call.
  
  The same rule gives new procedures to three other wraps: `geo.pointLocator` and `geo.regionSimplifier`, `algebra.overValues`, and the five decoder makers of `optional.read` (`decodeArray`, `decodeFields`, `decodeOneOf`, `decodeOptional` and `decoderOf`). Thus each function of the entry `/read` of `@mark1russell7/optional` has a procedure.
  
  A patch, as the rule for 0.x gives for a new feature.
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

- Updated dependencies [4ce6ac9]
- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/compiler@0.62.1
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- b7fbc8e: A parameter that is not JSON can now get a constructed input: a pure function of the package makes its value from JSON before each call.
  
  - The generator of `@procedures/compiler` finds the factory of the type of a parameter. A factory is a pure export with one signature that gives an object. The schema of the parameter is the input of the factory, with the new keyword `x-procedures-construct`.
  - When more than one factory gives a type, the new field `constructors` of the overlay names one. Without it, the function stays exempt, and the detail names the factories.
  - The loader `exportsModule()` makes a new value with the factory before each call. It throws when the package does not export the factory.
  - The new exports `CONSTRUCT_KEYWORD` and `ExportsConstruct` give the keyword and its value.
  - Fix: a function parameter whose result is a function now gets the exemption `function-parameter`. Before, its sub-program gave JSON where the package expected a function.
  - `@procedures/generators` now has 23 procedures, for 23 of the 31 functions of `@mark1russell7/rigor-generators`. Six designs take a `Random` as the input of `random`, for example `{ "seed": 7 }`.
  - The new program `latin-hypercube-from-a-label` of `wraps.programs.json` uses a constructed input.
  
  PATCH: before 1.0.0, a backward-compatible feature and a fix raise PATCH. The new overlay field is optional, and the old manifests load without a change.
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
