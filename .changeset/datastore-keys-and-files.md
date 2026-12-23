---
"@procedures/datastore": minor
"@procedures/apps": patch
---

Keys and files in real stores, and one set of operations for the records of each shape.

- `Datastore.data` gives `get`, `list`, `write`, `patch`, `delete`, `writeMany` and `stream` for a table, a container of keys and a container of files.
- `Datastore.transact` does many writes at a level: `one-record`, `one-container`, `commit`, `snapshot` or `serial`. A store without the level refuses the call before the first write, with the reason.
- The new adapters are `./redis` (Redis and Valkey), `./etcd`, `./folder` and `./s3`. The SQLite adapter keeps keys too.
- The named groups of a key pattern are columns of a query over keys.
- A key space and a bucket have a feed. A bucket has a stream, versions for a write, a grace time for a delete, and a sweep. `fileFromMedia` of the new entry `./blob` puts an upload in a bucket.
- `S3_PROVIDERS` has the differences of the S3 providers as data.
- The procedures `datastore.data.get`, `list`, `write`, `patch`, `delete` and `transact` open only the containers that the host gives with the new option `dataOf`. The rights `tables.read` and `tables.write` of an app permit them.

A minor: a breaking change before 1.0.0.

- The capability list has the new lines `key-feed`, `file-swap`, `file-grace` and `file-feed`. An adapter of a different package must add them.
- The SQLite adapter waits 5 seconds for a lock by default. Before, a second process got an error at once.
