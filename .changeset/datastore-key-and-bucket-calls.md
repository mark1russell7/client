---
"@procedures/datastore": patch
"@procedures/access": patch
"@procedures/media": patch
---

Procedures for the keys and the files of a store, and queries over the files of a store that keeps no tables.

- `datastore.key.scan`, `datastore.key.set` and `datastore.key.add` list keys by their start, write a key with a time limit, and count.
- `datastore.bucket.read`, `put`, `versions`, `delete`, `restore` and `sweep` do the special operations of a bucket. The option `uploadsOf` lets a bucket take a complete upload of `@procedures/media`.
- A query over the files of a folder or of a store with the S3 interface filters, sorts, counts and links in the core. Before, the store refused it.
- The right `tables.read` of an app permits the reads of keys and buckets, and `tables.write` permits their writes.
- `decodeBase64` of `@procedures/media` takes a text of more than 4 MiB. Before, it ran out of stack.

A patch: new procedures and corrections, with no breaking change before 1.0.0.
