---
"@procedures/datastore": patch
---

The SQLite adapter obeys `maxRows` of a plan. It stops at one row more than `maxRows`, so a query with later steps in the core does not read a full large table into memory. The words of the capabilities `filter` and `totals` name the parts where SQLite differs from the core: the order of texts, the order of equal rows and the last digits of a sum.
