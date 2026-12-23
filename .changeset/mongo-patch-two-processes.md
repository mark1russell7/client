---
"@procedures/mongo": patch
---

`MongoDocumentStorage.patch()` keeps each field when two processes patch one item at the same time.

- Before, the patch read the item, merged the fields and wrote the item with no check. A write of another process between the two was lost.
- On a replica set, the patch reads the item in the transaction of its write. On a single server, the write names the `_seq` that the patch read. When another write came first, the patch reads the item again and merges into it.
- A patch of an item that another process deletes at the same time gives `undefined`. Before, the patch brought the item back.

A patch: it is a bug fix. The contract of `CollectionStorage.patch()` was already that two patches keep each field.
