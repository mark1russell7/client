---
"@procedures/client": patch
---

An error with its own code can tell that the caller made the mistake.

- The field `callerStatus` of an error of a handler gives the HTTP status of the reply, from 400 to 499. Without the field, the status is 500, as before.
- The server span of such a call has no error status, and the server writes no failure log for it.
- A code of the protocol keeps its status. The error policy of the server tells which errors go to the caller, as before.
- The new exports are `callerStatusOf(error)` and `CALLER_STATUS_METADATA_KEY`.

PATCH: a new optional field before 1.0.0.
