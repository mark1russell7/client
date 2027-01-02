---
"@procedures/store": minor
---

A fault of the remote, of a hook or of the push feed does not stop the sync of `HybridStorage` for good. MINOR: before 1.0.0, a change of behavior raises the MINOR.

What changes:

- The syncs, the writes, `setMode()` and `close()` do not wait for the hooks `onDropped` and `onRefused`. Before, a hook that wrote or synced could block the storage for good. `sync()`, `syncFromRemote()`, `syncToRemote()` and `flush()` still wait for the hooks of their own sync.
- A `write-through` write behind an older queued write that fails goes in the queue and throws `PendingWriteError`. Before, the error of the older write undid it.
- A failed first sync, a failed pull of the feed and a feed that ended run again with the backoff.
- The status has three new operations: `read`, `feed` and `version`. The error of a feed had the operation `pull`.
- `versionOf` that throws does not stop a pull. The status tells the ids with `ItemVersionError`.
- A `NOT_FOUND` of `getChangesSince()`, and a limit that `isTooLarge` lowered, do not stay until a restart.
- `close()` stops a pull that waits for the remote, and a switch to `local-only` stops each sync (`SyncStoppedError`).
- `ApiStorage` rejects at once when the server asks for a wait above `maxRetryAfter`, 1 minute by default.
- `ArtifactDbStorage` gives the code `FORBIDDEN` for a refused permission, and the code `VALIDATION_ERROR` for an id that is too long. The queue then goes on.

New: `dropPending(id)`, the options `firstSyncWait`, `maxRetryAfter` and `close({ grace })`.

Migration:

1. Does your code read `status.error.operation === "pull"` for the end of a feed? Read `"feed"`.
2. Does your code wait for a hook through a write or through `close()`? Wait for `flush()` or for your own promise.
3. Does your code read the code `PERMISSION_DENIED` of `ArtifactDbError`? Read `FORBIDDEN`, or `dbCode`.
4. Does a server ask for waits of more than 1 minute? Set `maxRetryAfter`.
