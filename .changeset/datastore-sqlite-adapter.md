---
"@procedures/datastore": patch
---

The entry `@procedures/datastore/sqlite`: an adapter that keeps the tables of a catalog in one SQLite file, through `@mark1russell7/sqlite`.

- Each table is a STRICT table with typed columns. A live `ref` column is a foreign key with the delete rule of its link.
- A link from one to one and a join table have a unique index.
- `compileSqlite` of `@mark1russell7/coeval/query` writes the SQL text of each query.
- A rename writes only the catalog. A new table or column changes the live file, and a different foreign key copies the table in one transaction.
- The feed tells the rows that a delete rule changes.
- The contract tests pass on it, and a property test gives the same rows on SQLite and on the memory adapter.
- `@mark1russell7/sqlite` 0.9.0 is an optional peer dependency. Only the entry `./sqlite` needs it.

A patch: the rule for 0.x gives a PATCH for a new feature.
