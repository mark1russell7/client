---
"@procedures/rtc": patch
---

A call restarts ICE when a connection loses its path, for example at a change of the network. Before, the connection stayed in the state `failed`, and the call was silent until a new join. The connection, its tracks and its streams stay the same.

`onConnectionState()`, `restartDue()` and `onRemoteOffer()` are the decisions, as pure functions. `DISCONNECTED_WAIT`, `POLITE_RESTART_WAIT` and `RESTART_WAITS` are the waits. `ConnectionLike` has the new optional method `restartIce()`. A patch: each change of the API is an addition.
