---
"@procedures/datastore": patch
---

A live query can keep its rows in the browser. `liveQueryRemote` of `@procedures/datastore/contract` gives a live query as the remote and the feed of a `HybridStorage`. With the IndexedDB stores of `@procedures/store/browser`, a page opens offline with its last rows, and then gets only the changes after its position. The counter `procedures.datastore.live.openings` tells how often a copy read each row again.

A write that does not change the query now moves the position of each reader. Before, a reader opened a new session after such a write.
