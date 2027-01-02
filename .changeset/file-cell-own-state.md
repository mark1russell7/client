---
"@procedures/datastore": patch
---

`datastore.file.read` gives the bytes of a file only when the file is complete for its own document. Before, a store with `proof: "bytes"` gave the bytes that another person sent. `NOT_COMPLETE` now tells only about the upload of the own document.

PATCH: a bug fix with no change of the API.
