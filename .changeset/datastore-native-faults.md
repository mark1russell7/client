---
"@procedures/datastore": patch
---

`datastore.native.read` and `datastore.native.write` give a fault of the connection as a `StoreFault`, with its code, its next step and `retryable`. Before, each such fault came back as the answer `STORE_ERROR`, so a caller could not tell a cut connection from a wrong text.
