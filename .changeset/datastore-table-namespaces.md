---
"@procedures/datastore": patch
---

A table can be in a namespace. `TableRecord` and `add-table` have the optional field `namespace`, and `move-record` moves a table. The Postgres adapter keeps each namespace in a schema of its own, so `define-namespace` and `define-move` have the level `store`. A move keeps the rows, the indexes, the links and the trigger of the table, and it changes no name of a store that is there already. The other adapters of SQL keep each table in one place, as before.
