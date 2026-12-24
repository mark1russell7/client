# @procedures/rtc

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- 464140f: A call restarts ICE when a connection loses its path, for example at a change of the network. Before, the connection stayed in the state `failed`, and the call was silent until a new join. The connection, its tracks and its streams stay the same.
  
  `onConnectionState()`, `restartDue()` and `onRemoteOffer()` are the decisions, as pure functions. `DISCONNECTED_WAIT`, `POLITE_RESTART_WAIT` and `RESTART_WAITS` are the waits. `ConnectionLike` has the new optional method `restartIce()`. A patch: each change of the API is an addition.
- 1cdf71b: A join of a call starts with one offer, from the impolite side. Before, the two sides made an offer at the same time, and the polite side rolled back its own offer. In the first connection of a page, Chromium can lose its ICE gathering in a rollback. Then the two connections stayed in the state `new`, with no error. The polite side makes the first offer when none comes for `OFFER_WAIT`, a new export of `@procedures/rtc/browser`.
  
  A call also sends a signal again when its relay call fails, for example on a cut connection. Before, the call dropped the signal, and a lost offer or answer stopped the connection. The waits are the new export `SIGNAL_WAITS`. A refused signal does not go again. A second copy of an offer or an answer, from a sender that lost the reply, does nothing.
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

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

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
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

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
