---
"@procedures/datastore": patch
---

`readLiveSource` of `@procedures/datastore/contract` makes a live query from whole reads of the query.

It is for a store with no log of its changes. The host gives each read to `take`, and a reader gets only the rows that changed and the ids that left.
