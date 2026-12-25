---
"@procedures/datastore": patch
---

The MySQL and MariaDB adapters make a new table with its indexes and its foreign keys in one statement. Before, each index and each key was a statement of its own, and these servers commit each definition. A new store of 18 tables now needs 20 definitions and not 52, so the first open is faster. A dialect record can ask for the same with the new field `wholeTables`. The tables, the names and the keys are the same as before.
