# @procedures/vex-domains-quantity

## 0.77.7

### Patch Changes

- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7

## 0.77.6

### Patch Changes

- Updated dependencies [e1c092a]
  - @procedures/client@0.77.6

## 0.77.5

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.5

## 0.77.4

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.4

## 0.77.3

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.3

## 0.77.2

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.2

## 0.77.1

### Patch Changes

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

- 3850c2e: Four new wraps of kind 1, made from the types of their homes, with no procedure written by hand:
  
  - `@procedures/vex-domains`: 1 of 1 functions of the root entry of `@mark1russell7/vex-domains`. The procedure `vex.domains.schemaOf` gives the field paths, kinds and counts of a list of JSON documents.
  - `@procedures/vex-domains-quantity`: 1 of 1 functions of the entry `./quantity`. The procedure `vex.domains.quantity.isQuantityValue` tells if a value is a quantity of the domain.
  - `@procedures/strategy-search`: 10 of 11 functions of `@mark1russell7/strategy-search`. The evaluation of `sweep` and `evolve`, and the value of `greedy`, are sub-programs: one call of a pure procedure. `crowdingDistances` has no procedure, because it gives `Infinity`.
  - `@procedures/strategy-space`: 37 of 38 functions of `@mark1russell7/strategy-space`: checks, counts, grids, seeded samples and config ids of a strategy space. `listOptions` has no procedure, because its output type maps itself with no end.
  
  The four wraps are pure. `wraps.programs.json` has four new programs. They join `quantity` and `vex-domains`, `statistics` and `strategy-search`, and `generators` and `strategy-space`.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new packages add procedures and change no procedure of another package.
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
