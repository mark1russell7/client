---
"@procedures/datastore": patch
---

A migration plan counts more of the data that a step loses, and it knows the locks of each SQL store.

- `planMigration` counts the values of a dropped field of documents, nodes, edges and files. Before, the count was `null`.
- `STORE_LOCKS` has the locks of Postgres, MySQL, MariaDB and DuckDB.

A patch: a feature before 1.0.0.
