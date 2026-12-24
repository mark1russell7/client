---
"@procedures/datastore": patch
---

A query with `distinct`, `sets`, a `right` or `full` join, a `median` or a `percentile` gives the correct rows on each store.

Before, a store with its own query language got these parts of the newer `query/1`, left them out and gave wrong rows. Now the
core of the datastore does such a query, on 10,000 rows at most. The lines `full-join` and `sets` of the capability list have
the level `core` for each store that keeps tables. An adapter with the level `none` refuses the query. `CORE_SETS` gives the two lines to an adapter.
