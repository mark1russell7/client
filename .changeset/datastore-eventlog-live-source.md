---
"@procedures/datastore": patch
---

The entry `@procedures/datastore/eventlog`: `eventLogLiveSource` is a source of a live query over the durable log of `@procedures/eventlog`.

- The position of the query is the position of the log. After a restart of the host, a reader gets only the changes after its position, not a snapshot.
- A position before a prune, after the head or of another log gives a reset. A snapshot has the optional field `log`, and the reader gives it back with its position.
- Each read applies the access rule of the reader.
- `@procedures/eventlog` is an optional peer dependency. Only this entry needs it.

A correction of the live queries: a write that does not change the query now moves the position of each reader. Before, a reader opened a new session again and again after such a write.

A patch: the rule for 0.x gives a PATCH for a new feature and for a correction.
