---
"@procedures/datastore": patch
"@procedures/access": patch
---

Read a stored catalog back, and refuse a table of a different program.

- `catalogOfRows` of `@procedures/datastore/catalog` is the inverse of `catalogRows`. The procedure `datastore.catalog.fromRows` gives it as a typed call, and the right `tables.read` of an app permits it.
- `readSqliteCatalog` of `@procedures/datastore/sqlite` gives the catalog that a datastore wrote in a SQLite file, and the names of the tables of others. It writes nothing, and it reads a file of an older version too.
- `sqliteAdapter` has the option `foreign: "refuse"`. It stops an open or a change that needs the name of a table of a different program. The refusal is `FOREIGN_TABLE`. The default keeps the old behavior.
- An adapter with `open: { readOnly: true }` makes no table. A file with old tables gives the refusal `OLD_DEFINITIONS`, and before, it gave a fault of SQLite.
