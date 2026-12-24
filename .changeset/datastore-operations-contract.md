---
"@procedures/datastore": patch
---

The contract suite of `@procedures/datastore/testing` has one more case for each shape. One program writes, patches, lists, streams and deletes the records of a table, of keys, of documents and of files. It reads no shape, so each adapter proves that its records have the same operations. A store that does not keep a shape skips the case, and the skip tells the capability line.

A patch: a feature before 1.0.0.
