---
"@procedures/datastore": patch
---

The adapters on the SQL layer (SQLite, Postgres, MySQL and MariaDB) obey `maxRows` of a plan. A store stops at one row more than `maxRows`, so a query with later steps in the core does not read a full large table into memory. The words of the capabilities `filter` and `totals` name the parts where a store differs from the core: the order of texts, the order of equal rows and the last digits of a sum.
