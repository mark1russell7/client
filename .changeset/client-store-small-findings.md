---
"@procedures/store": patch
---

The storages and the procedures of the store give fewer wrong results, and they check more of what they get.

The program store:

- A file store refuses a program that JSON cannot keep, and a path that is a name of `Object.prototype` is a normal path.
- `procedure.store` takes `expectedVersion` and gives the `version` of the record. A wrong input gives `VALIDATION_ERROR`, with the name of the field.
- `programs.save` takes at most 1 MiB for each program. The option `maxProgramBytes` changes the limit. `programs.list` takes `limit` and `after`.

`procedure.register` and the synced registry:

- `procedure.register` checks its input. A path that has a procedure gives one answer, with `persist` and without it.
- A claim of the caller about a handler (`effects`, `calls`, `fsRoot`) does not count. Under a host root, the call is refused.
- A change during a slow push stays for the next push, a wrong option throws at the start, and the policy `error` applies no record.
- With `write-through`, a write or a delete that fails waits for the next flush. Before, the registry lost it.
- A pull does not bring back a procedure that the program removes while the pull runs.
- `close()` closes the storage also after a flush that failed. When both fail, the error is an `AggregateError`.

The IndexedDB stores:

- A version of `IndexedDbProgramStore` is a revision string, not a number. An old version does not come again after a delete.
- A store opens a new connection after the browser closed the old one. Before, each later operation failed until a reload of the page.
- The new option `durability` tells when a write is complete. `IndexedDbQueueStore` has the durability `strict`, because it has the only copy of a pending write.
- The entry `@procedures/store/browser` exports the types `ConflictResolution`, `SyncError`, `SyncStatus` and `WriteStrategy`.

`ApiStorage`:

- The retry of a write knows its own write after a lost answer. Then a `set` and a `setBatch` give no false conflict, and a `delete` gives `true`.
- A wrong answer of the server is an error, not `NaN` or `false`. `getBatch()` keeps the order of the ids.
- The errors of a time-out and of an abort have the codes `TIMEOUT` and `ABORTED`. `close()` ends the retries.
- The option `retry` refuses a number that is not an integer of 0 or more.
- After `NOT_FOUND` for `ids` or `find`, the storage asks again after one minute.

Other parts:

- `StorageKeyMap` has the optional function `owns`. With a prefix map, several partitions share one storage inside, and a clear removes only the items of its own partition.
- `ArtifactDbStorage` refuses an id with half of a surrogate pair, and it keeps a byte order mark in an id.
- The README has a table of the error codes of the procedures.

`HybridStorage`, new:

- `settleConflict(id, choice)` ends one conflict of the policy `error`. The choice keeps the local item, keeps the remote item or gives a value.
- The option `wallClock` gives the time of the queued writes and of `lastSync`. A `TabCoordinator` uses it for the time of a batch.
- An operation after `close()` rejects with `StorageClosedError` and the code `STORAGE_CLOSED`.
- `QueueStoreError` has the action `apply` for a loaded operation that the local copy refused.
- The statistic `hookErrors` counts the errors of the hooks.

`HybridStorage`, repaired:

- The comparison of two values ignores the order of the keys, and it accepts a `BigInt`.
- The network codes of Node.js tell that the remote is not available. The status after a push tells the true connection and the true error.
- `mergeFn` gets copies, so a change of its arguments does not change the stored items.
- A captured change goes in the queue one time. The base versions stay correct after a full pull.
- The memory of own writes has a limit of time, and at most 1,000 versions for each id.
- The constructor refuses a `maxOfflineOps` that is not a whole number with `RangeError`. It refuses an unknown conflict policy, and `merge` without `mergeFn`, with `TypeError`.
- An item can have the id `*`.
- In the mode `remote-only`, a timer sends a captured change again after a failed send.
- A refused batch with very many ids does not stop the queue.
- Reads of one id at the same time share one remote call. Lost deltas share one pull, and deferred ids share one read.
- A write with an expected version reads an item first that the local copy does not have.

The queue:

- The removal of an id from a queued batch also removes the base version and the base value of that id.
- `pushBatch.maxBytes` counts UTF-8 bytes.
- The load of a queue refuses a record of a wrong shape.
- `FileQueueStore` keeps each line whole after an append that failed.

The feed:

- `joinHints` gives the joined hint before a delta, in the order of the remote.
- `EventsChangeFeed` gives an error to the listener and to `onError`, also when one of them throws.

`TabCoordinator` and `TabGroup`, new:

- The option `rememberedWrites` sets the number of ids for which a tab remembers the last write. The default stays 10,000.

`TabCoordinator` and `TabGroup`, repaired:

- A follower shows the status of a leader in the mode `read-only`.
- When another page takes the lock, the old leader becomes a follower and asks for the lock again. Before, two tabs led.
- `close()` in a role listener does not release the lock before the end of the push.
- When two tabs write one id at the same time, the copies agree also after a failed read, and for `Map`, `Set` and `NaN` values.
- A value that does not clone stops only its own change. The other changes of the batch reach the remote, and `onError` gets the id.
- A batch that the channel refuses waits for the next leader.
- The batches that wait for a leader keep only the last write of each id.
