---
"@procedures/datastore": patch
"@procedures/access": patch
---

The checked save and the checked delete of entries are procedures, and a SQLite file with the tables of a different program opens in more cases.

- `datastore.entries.save` and `datastore.entries.delete` give the results and the refusals of `saveEntries` and `deleteEntries` to a caller over HTTP, WebSocket or MCP. The host gives the store, the container and the rights with its new option `entriesOf`. In `@procedures/access`, the right `tables.write` permits the two procedures.
- With `foreign: "use"`, the SQLite adapter opens a file whose table has no row and no column of the catalog. Before, the open stopped with a syntax error.
- With `foreign: "use"`, two names that differ only in the case of their letters are one name, as in SQLite. Before, the values of such a column were lost, and a table with such a name stopped the open.
- A table that has rows and no column `_id` gives the refusal `FOREIGN_TABLE`, and its rows stay.
