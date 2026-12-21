---
"@procedures/datastore": patch
"@procedures/media": patch
"@procedures/browser": patch
"@procedures/apps": patch
---

A table column of the type `file`: a cell holds media documents.

- A cell of the type `file` is a list of names of media documents. The datastore refuses each other value.
- The procedures `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes. The rights of a file are the rights of its row. The host gives them with the new option `files` of `createDatastoreModule`.
- The new entry `@procedures/datastore/file-cell` is the client part: the upload after a drop, the value of the cell, the read of a file, and the types that a page can open.
- The store of `@procedures/media/store` has the method `open`. It gives the status of a document to a host with no owner token.
- `@procedures/browser` exports `CdpConnection`, for a test that drops a file or clicks.
- The right `tables.read` of an app permits the two new procedures.

A patch: the rule for 0.x gives a PATCH for a new feature.
