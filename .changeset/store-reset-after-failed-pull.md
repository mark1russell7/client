---
"@procedures/store": patch
---

A reset of the push feed stays until a full read succeeds. Before, when the read after the reset failed, the next pull started from the old cursor. Then an item that the remote does not have any more stayed in the local copy of a `HybridStorage`.

- The storage drops its cursor at the reset. So each pull reads the remote in full until one succeeds, also after a restart with a `syncState`.
- The same rule applies to the full pull after a refused `clear`.

SemVer: PATCH. A bug fix with no change of the public API.
