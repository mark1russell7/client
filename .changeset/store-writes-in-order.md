---
"@procedures/store": minor
---

The newest write of an id wins in `HybridStorage`: in the remote, in the queue, in the queue store and in the local copy. MINOR: before 1.0.0, a change of behavior raises the MINOR.

What changes:

- In the modes `write-through` and `remote-only`, the direct writes of one id go to the remote one after the other. Before, the older of two writes could win.
- A write that fails after a newer write of the same id does not go in the queue. Its promise resolves. Before, the queue could later send the older value.
- The undo of a refused write gives back the last value that the remote or the queue took. A batch with one id two times is undone too, and it does not stop the pulls of that id.
- An old answer of `get()`, of a pull or of the read after a refusal does not replace a newer value. The sync reads such an id again.
- A queued `deleteBatch` with known base versions goes as single deletes. Thus a newer item of another writer is a conflict, as for `delete()`.
- `deleteBatch()` copies the ids of its caller.
- `close()` before the end of the load keeps the captured changes.
- The queue store does not keep a write that the remote took during a write of the store. A write that the store refused does not come back in the queue.
- A throw of `mergeFn` is a conflict of that id. The sync goes on with the other ids and then throws `ConflictError`, with the error as its `cause`.

Migration:

1. Does your code catch the error of `mergeFn` from a sync? Catch `ConflictError`, and read its `cause`.
2. Does your remote count the calls of a `deleteBatch`, or permit only `deleteBatch`? Set `sendBaseVersions: false`, or permit `delete`.
3. Does your code start two writes of one id and expect two parallel calls? The second call now waits for the first one.
