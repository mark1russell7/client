---
"@procedures/store": minor
---

The tabs of a browser lose no write when a leader, a queue store, a local copy or a database stops. MINOR: before 1.0.0, a change of behavior raises the MINOR.

What changes in `TabCoordinator` and `TabGroup`:

- The leader acknowledges a batch only when its queue store holds it. Before, a store that refused the queue also gave an acknowledgement.
- A tab sends its batch to the other tabs before it tells its own observers. Thus an observer that throws or closes the tab stops no batch.
- A follower without an acknowledgement for `ackTimeout` tells `LEADER_SILENT`, and it sends its batches again.
- `pendingChanges` of a follower also counts its changes that no leader acknowledged.
- A load of the queue that takes more than `setupTimeout` releases the lock.
- A group leads with its first collection, so a collection that hangs does not stop the others.
- In the single mode, the role is `follower` until the queue loaded.
- A tab writes a batch again that its local copy refused, and it asks again for a snapshot that did not come.
- With `copy: "tab"`, a new leader uses the stored cursor only when its copy is complete. Else its first pull reads all the items.

What changes in the stores of IndexedDB: an open that takes more than `openTimeoutMs` (20 seconds) fails, and a store opens its database again after the browser closed the connection.

New: the options `ackTimeout`, `setupTimeout`, `durableCopy` and `openTimeoutMs`, `close({ grace })` of the coordinator and of the group, and `HybridStorage.whenStored()`.

Migration:

1. Does your code read `role` or `syncStorage` directly after the constructor in the single mode? Wait for `onRole()`.
2. Do you use `copy: "tab"` with a durable copy and a `syncState`? Give `durableCopy: true` to keep the pull of only the changes.
3. Does your code show `pendingChanges` of a follower as the count of the leader? It now has the own writes of the tab too.
