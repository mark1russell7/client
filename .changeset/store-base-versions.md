---
"@procedures/store": patch
---

The sync engine keeps each remote change that a local write did not see.

- A pull that skips an id reads the id again, also after a refused write and after a failed read.
- The base version of a write does not move over a remote change during a slow local write.
- A precondition of the caller goes with a write that waits in the queue.
- A queued write does not make the storage trust the cursor of an emptied local copy.
- The policy `merge` without `versionOf` sends the merged value, so a pull does not merge again.
- A switch from `remote-only` to `local-only` goes on when the remote is not available.
- `ApiStorage.query()` without a limit reads each page of the server. A patch with `$insert` or `$remove` has no retry.
- `ArtifactDbStorage` refuses a write over a document of another writer, with the code `FOREIGN_DOCUMENT`.
