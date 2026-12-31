# @procedures/testkit

## 0.77.1

### Patch Changes

- 76bc920: The release workflow publishes the package from this version. The version before it was the first one on npm.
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

- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 694fe81: `@procedures/service` and `@procedures/testkit` wrap the other entries of their libraries, not only the root entry.
  
  `@procedures/service` has 164 procedures in place of 56. The new ones cover 23 entries, for example `service.host.serviceStatus` and `service.schedule.cronProblems`. `serviceEntryManifests` gives the manifest of each entry.
  
  `@procedures/testkit` has 73 procedures in place of 2. The new ones cover 11 entries, for example `testkit.testPlan.planTests`. `testkitEntryManifests` gives the manifest of each entry.
  
  Each entry with no procedure has a decision with its cause, and the README lists it. Each earlier procedure keeps its name, its input and its output.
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

- b111fc9: `@procedures/testkit` wraps `@mark1russell7/rigor-testkit` 0.3.1. The optional peer range of `@procedures/collections`, `@procedures/datastore` and `@procedures/notify` accepts `^0.3.0` too.
  
  This is a PATCH before 1.0.0: the ranges are wider, and no name or call changes.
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

- 3850c2e: Seven new packages give the functions of seven libraries as generated procedures: `files`, `rigor-chaos`, `package-id`, `market`, `rigor-proxy`, `rigor-testkit` and `service`.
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
