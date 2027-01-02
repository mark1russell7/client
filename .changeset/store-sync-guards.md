---
"@procedures/store": patch
---

The sync engine and the leader tab keep more writes.

- A hook that starts a sync, switches the mode, closes the storage or reads during the first sync no longer waits for itself.
- A queued write that the remote refuses with `FOREIGN_DOCUMENT` leaves the queue, so the next writes go on.
- `HybridStorage.whenStored()` tells if the queue store holds each write before the call.
- The leader tab acknowledges a batch only when its queue store holds the batch.
- A batch with a repeated id is one write of that id. The storage takes a copy of the ids of `deleteBatch()`.
- A failed read after a write does not put an older remote value into the local copy.
