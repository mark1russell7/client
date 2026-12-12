---
"@procedures/collections": patch
"@procedures/collections-testing": patch
---

`@procedures/collections` gives the functions of the root entry of `@mark1russell7/collections` 0.12.6 as procedures, in the namespace `collections`.

- The procedures come from the types of the home. The generator of `@procedures/compiler` writes the manifest, so no procedure can drift from its function.
- A class of the home is a handle kind. For example, `range` gives a handle of an `ArrayList`. `joining` gives a handle of a `Collector`, and `collect` takes it.
- The keys of an ordered list (`keyBetween`, `keysBetween`, `compareKeys`), the integer range sets (`normalizeRanges`, `missingRanges`, `planChunks` and the others), the hashes and the compare functions are procedures with JSON inputs.
- `summaryTree` has no procedure in this namespace: the entry `/summary-tree` and its package `@procedures/collections-summary-tree` cover it.
- The new entries `./module` and `./register` give the module and its registration. The root registers nothing, as before.
- The peer range of `@mark1russell7/rigor-testkit` is now `^0.1.4 || ^0.2.10`. The earlier range still works.

A new package: `@procedures/collections-testing` gives the checks of the entry `/testing` of `@mark1russell7/collections` as procedures, in the namespace `collections.testing`. `deepEqual` compares two JSON values, `show` gives the text of a value, and `same` and `holds` fail with the message of the check of the home.

The entry `/layers` has no package: its one function `compose` is the function `compose` of the root, with the same contract.

A patch for each package: the rule for 0.x gives a PATCH for a new feature.
