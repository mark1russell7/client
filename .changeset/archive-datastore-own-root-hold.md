---
"@procedures/archive": minor
"@procedures/datastore": minor
---

A call holds only its own root folder. Calls of two different roots do not wait for each other.

- **Breaking:** the wait of a call for its root has a limit of 60,000 milliseconds. At the limit, the call gives `TIMEOUT`. Before, it waited with no limit.
- The wait of an archive procedure also ends at the abort of the signal of its call.

Migration: an archive call waits before its work, so a client can start it again after `TIMEOUT`. A call of a store in a folder can wait for each of its steps. Read the state of the store before you start such a write again.
