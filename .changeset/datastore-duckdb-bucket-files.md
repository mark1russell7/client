---
"@procedures/datastore": patch
"@procedures/fs": patch
---

A file of a file store answers a query of DuckDB with no import.

- `localFiles` of `@procedures/datastore/folder` copies files of a bucket to a folder, and gives the paths for a file table.
- `writeFileAtomic` of `@procedures/fs/files` takes a stream of chunks too.
- The capability lists take the words of a definition change with no rollback from the dialect.

A patch: a feature before 1.0.0.
