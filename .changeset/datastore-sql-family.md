---
"@procedures/datastore": patch
---

One SQL layer, with the adapters of SQLite, Postgres, MySQL and MariaDB on it.

- The new entry `@procedures/datastore/sql` has the layer: a dialect record of a store, the statements of each definition change, the writes, the query compiler, and the driver of a store with a server.
- The new entry `@procedures/datastore/postgres` keeps a catalog in one schema of Postgres 14 or later. Its feed has the writes of other programs.
- The new entry `@procedures/datastore/mysql` keeps a catalog in one database of MySQL 8.0 or MariaDB 10.5, or later. A definition change commits at once there, and the capability list tells it.
- The SQLite adapter operates on the layer. Its exports, its files and its capability list do not change.
- The counter `procedures.datastore.sql.retries` counts the transactions that start again after a conflict.
- The caller gives the pool of `pg` or `mysql2`. The package does not depend on them.

A patch: the rule for 0.x gives a PATCH for a new feature.
