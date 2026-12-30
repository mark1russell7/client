# @procedures/collections-testing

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

### Minor Changes

- b111fc9: The procedure `collections.testing.deepEqual` is gone, because `@mark1russell7/collections` 0.13.0 removed its function. Call `collections.deepEq` of `@procedures/collections` with the inputs `a` and `b`.
  
  This is a MINOR before 1.0.0: a caller of the removed procedure must change its call.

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

- 36a8edf: `@procedures/collections` gives the functions of the root entry of `@mark1russell7/collections` 0.12.6 as procedures, in the namespace `collections`.
  
  - The procedures come from the types of the home. The generator of `@procedures/compiler` writes the manifest, so no procedure can drift from its function.
  - A class of the home is a handle kind. For example, `range` gives a handle of an `ArrayList`. `joining` gives a handle of a `Collector`, and `collect` takes it.
  - The keys of an ordered list (`keyBetween`, `keysBetween`, `compareKeys`), the integer range sets (`normalizeRanges`, `missingRanges`, `planChunks` and the others), the hashes and the compare functions are procedures with JSON inputs.
  - `summaryTree` has no procedure in this namespace: the entry `/summary-tree` and its package `@procedures/collections-summary-tree` cover it.
  - The new entries `./module` and `./register` give the module and its registration. The root registers nothing, as before.
  - The peer range of `@mark1russell7/rigor-testkit` is now `^0.1.4 || ^0.2.10`. The earlier range still works.
  
  A new package: `@procedures/collections-testing` gives the checks of the entry `/testing` of `@mark1russell7/collections` as procedures, in the namespace `collections.testing`. `deepEqual` compares two JSON values, `show` gives the text of a value, and `same` and `holds` fail with the message of the check of the home.
  
  The entry `/layers` has no package: its one function `compose` is the function `compose` of the root, with the same contract.
  
  A patch for each package: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
  - @procedures/compiler@0.72.0
  - @procedures/client@0.72.0
