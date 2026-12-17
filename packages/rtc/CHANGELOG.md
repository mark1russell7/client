# @procedures/rtc

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10

## 0.70.9

### Patch Changes

- d12eefa: The new package `@procedures/rtc` gives real-time calls on WebRTC. The root has the signal model, perfect negotiation and the room view as pure functions. The entry `./relay` has `RtcRelay` (rooms, a mailbox for each peer and a long poll) and the procedures `rtc.join`, `rtc.signal`, `rtc.wait` and `rtc.leave` under a room rule of the host. The entry `./browser` has `startCall()`, a mesh of `RTCPeerConnection`s that joins again after a lost relay. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [1818948]
  - @procedures/client@0.70.9
