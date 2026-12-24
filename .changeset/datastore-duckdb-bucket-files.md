---
"@procedures/datastore": patch
"@procedures/fs": patch
---

A file of a file store answers a query of DuckDB with no import.

- `bucketFiles` of `@procedures/datastore/duckdb` copies files of a bucket to a folder, and gives the source of a file table.
- `writeFileAtomic` of `@procedures/fs/files` takes a stream of chunks too.
- The capability lists take the words of a definition change with no rollback from the dialect.

A patch: a feature before 1.0.0.
