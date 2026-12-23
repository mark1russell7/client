---
"@procedures/datastore": minor
"@procedures/access": patch
"@procedures/apps": patch
---

The special definitions of an SQL store, a text in its own language, and an adapter of DuckDB.

- The collection `features` of a catalog has the views, kept views, checks, generated columns, sequences, indexes, partitions, triggers and routines of an SQL store. `Datastore.features` reads them, and a change makes them.
- The adapters of SQLite, Postgres, MySQL and MariaDB keep the features. A different store gives the reason in its capability list.
- `Datastore.native` takes a text in the language of the store. A read has a session that the store holds to reads. A write needs the right of the host and a confirm text. The host gets a record of each run.
- The new entry `@procedures/datastore/duckdb` keeps tables in DuckDB, and reads Parquet, CSV and JSON files as tables. The caller installs `@duckdb/node-api`.
- The new procedures are `datastore.feature.list`, `datastore.native.read` and `datastore.native.write`. The right `tables.read` of an app permits the first one, and `tables.manage` permits the other two.
- A speed gate holds the extra time of a read, a write and a page on SQLite and MongoDB.

A minor: a breaking change before 1.0.0. The capability list has 13 new lines, so an adapter of a different package must add them.
