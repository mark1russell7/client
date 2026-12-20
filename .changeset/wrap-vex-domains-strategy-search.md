---
"@procedures/vex-domains": patch
"@procedures/vex-domains-quantity": patch
"@procedures/strategy-search": patch
---

Three new wraps of kind 1, made from the types of their homes, with no procedure written by hand:

- `@procedures/vex-domains`: 1 of 1 functions of the root entry of `@mark1russell7/vex-domains`. The procedure `vex.domains.schemaOf` gives the field paths, kinds and counts of a list of JSON documents.
- `@procedures/vex-domains-quantity`: 1 of 1 functions of the entry `./quantity`. The procedure `vex.domains.quantity.isQuantityValue` tells if a value is a quantity of the domain.
- `@procedures/strategy-search`: 10 of 11 functions of `@mark1russell7/strategy-search`. The evaluation of `sweep` and `evolve`, and the value of `greedy`, are sub-programs: one call of a pure procedure. `crowdingDistances` has no procedure, because it gives `Infinity`.

The three wraps are pure. `wraps.programs.json` has three new programs. One joins `quantity` and `vex-domains`, and one joins `statistics` and `strategy-search`.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new packages add procedures and change no procedure of another package.
