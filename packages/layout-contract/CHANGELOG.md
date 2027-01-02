# @procedures/layout-contract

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

- 75d75e7: The generator of a wrap keeps a member of a union that is an options object with an optional property that is not JSON. The member stays without that property, and `omitted` names it. Before, the generator dropped the full member. `service.failSpan` and `service.recoverSpan` thus keep their `Schedule` form with service 0.15.
  
  `@procedures/service` has four new procedures: `service.descriptionOf`, `service.edgesOf`, `service.graphOf` and `service.nodeId`. A patch: each change is an addition.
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

- a631fca: A new wrap made from the types of its home: `@procedures/layout-contract` has the functions of `@mark1russell7/layout-contract`. It has the geometry of points, boxes, polygons and paths, the checks of a layout input and a layout record, and the hashes of the two. The entry `./text` has its procedures too.
  
  One procedure is written by hand: `layout.text.layout` breaks a text into lines from the width of each character. The home takes a measurer, an object with methods.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package adds procedures and changes no procedure of another package.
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
