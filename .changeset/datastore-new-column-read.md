---
"@procedures/datastore": patch
---

The SQLite adapter reads the cells of a new column at once on Node.js 22. After a change that added a column, the adapter
used its statements from before the change. On Node.js 22, such a statement gave the rows without the new column.
