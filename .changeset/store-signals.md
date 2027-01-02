---
"@procedures/store": patch
---

The sync engine, the coordinator of the tabs and the IndexedDB stores give spans, metrics and log records, and a pull writes in batches.

- Each push, pull and apply has a span and a duration. Counters give the conflicts, the dropped writes and the overlaps. One series gives the depth of the queue.
- The coordinator counts the elections, the failed setups and the dropped late changes. It measures the time without a leader and the size of its outbox.
- Each transaction of an IndexedDB store has a span and a duration. A failed transaction and a closed connection give a log record.
- No signal holds the message of an error, an id, a value or the name of a collection.
- A pull reads and writes the local copy in batches of 1000 items at most. Before, it used one transaction for each item. An observer now gets one batch for many items.
- The memory of a `HybridStorage` has a limit. It removes the records of a write that is done, and it keeps the newest deletes: 1000 after a pull, and 2000 at most without one.
- An IndexedDB store opens its database again after the browser closed the connection.

PATCH: a feature and repairs with no break, before 1.0.0.
