# @procedures/electrical

## 0.77.7

### Patch Changes

- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7
  - @procedures/room-view@0.77.7

## 0.77.6

### Patch Changes

- Updated dependencies [e1c092a]
  - @procedures/client@0.77.6
  - @procedures/room-view@0.77.6

## 0.77.5

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.5
  - @procedures/room-view@0.77.5

## 0.77.4

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.4
  - @procedures/room-view@0.77.4

## 0.77.3

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.3
  - @procedures/room-view@0.77.3

## 0.77.2

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.2
  - @procedures/room-view@0.77.2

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
  - @procedures/room-view@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/room-view@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/room-view@0.76.6

## 0.76.5

### Patch Changes

- Updated dependencies [d00f877]
  - @procedures/client@0.76.5
  - @procedures/room-view@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/room-view@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/room-view@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/room-view@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/room-view@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/room-view@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/room-view@0.75.1

## 0.75.0

### Patch Changes

- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/room-view@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/room-view@0.74.1

## 0.74.0

### Patch Changes

- 20898a9: Two new packages give the room model as procedures, so a person or an agent makes and checks a room from the CLI or from MCP.
  
  - `@procedures/room-view` has `room.read`, `room.check` and `room.marks`. Each takes the JSON of a room file: a room, a scene, a survey or a level, in version 1 or 2. The package names no topic. A host gives its add-ons to `createRoomViewModule`, or the `./register` entry of an add-on package adds its layer.
  - `@procedures/electrical` is the first add-on. It has `electrical.circuits`: the known load of each circuit against its limit, with the feeds of unknown power.
  
  Each procedure has no effects. Each call has a span, a duration and a log record for a failure. `room.check` counts its findings. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/room-view@0.74.0
