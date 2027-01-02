---
"@procedures/collections": patch
---

The undo log undoes each action whole, and no call of a collections procedure stops the host.

- `collections.reportListenerError` is no longer a procedure. One call of it threw an error in a later task, and no host can catch that error, so the process stopped. The function stays an export of the package.
- The cap of an `UndoLog` does not cut a group in two. It removes a group whole, and a newest group that is larger than the cap stays.
- An undo that failed after some of its writes ends at the next call. Before, each next call was an `UndoConflictError`.
- The new method `discard()` removes the newest change and its group, so that an older change can undo after a conflict.
- The calls of one log run one after the other. Before, two calls of `undo()` at the same time gave the same change.
- The order of the entries comes from their number, not from the clock. The numbers continue in a new log object over the same storage.
- A change outside a group that lies between two changes of the group no longer stops the log.
- The new option `versionOf` gives each write its expected version, so a write of another person is a conflict. Without it, an undo of one patch uses `patch` of the storage and keeps a parallel change of another field.
- Each new entry has the new field `before`: the fingerprint of the item that its undo gives.

PATCH: repairs, a new method and new optional fields, before 1.0.0.
