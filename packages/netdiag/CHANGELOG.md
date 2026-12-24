# @procedures/netdiag

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
  - @procedures/client@0.75.1
  - @procedures/compiler@0.75.1

## 0.75.0

### Patch Changes

- a631fca: A new wrap made from the types of its home: `@procedures/netdiag` has the functions of `@mark1russell7/netdiag`. They read the facts of a network, find the cause of a fault, and give the next probe and the next step.
  
  Three procedures are written by hand. `netdiag.visitTarget` starts the standard probes of one target, and it sends packets only to the hosts in the grants of the caller. `netdiag.tools.availability` tells which outside tools start on this computer. `netdiag.standard` gives the standard catalog, its actions and its policy as JSON. `createNetdiagModule({ tools, clock, probes })` takes the settings of a host.
  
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
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0
  - @procedures/shell@0.75.0
