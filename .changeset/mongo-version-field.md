---
"@procedures/mongo": patch
---

`MongoDocumentStorage` gives the version of each item as a field, with the new option `versionField`.

- Each read gives the field, for example `_version`: the number of the last write as text, or `0` for a document without a write through the storage.
- The change log and the answer of `patch` have the field too. So an item and its version come from one read.
- The field is read only. A write leaves it out, and the stored document does not have it.
- With the option, `set`, `setBatch` and `delete` test an expected version against that number, in one step with the write.
- A storage without the option does not change.

A patch: an additive change of the server stack ships as a PATCH.
