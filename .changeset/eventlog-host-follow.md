---
"@procedures/eventlog": patch
---

A host of the event log rings its doorbell at each append, and a page follows the log through the host from a cursor.

- The new entry `@procedures/eventlog/host` has `openEventlogHost`. It opens the log with the ring of the doorbell as its `onAppend`. It gives the procedures `eventlog.*` as one module for a host of `@procedures/peer`. Each append that adds an event wakes each follow of the process at once, not at its read each 5 seconds. Each ring is one point of the counter `procedures.eventlog.doorbell.rings`.
- The new entry `@procedures/eventlog/follow-client` has `followLog`. It has no Node import, so a page can use it. It starts the stream `eventlog.follow` from a cursor, and keeps the cursor of the last item. After a cut, `UNAVAILABLE`, `TIMEOUT` or `SLOW_CONSUMER`, it starts a new call from that cursor after a backoff. Thus the page gets each event one time. A cursor that the log does not know gives one item `reset`.
- Each call of `followLog` is a span `eventlog.follow.client` and one point of the counter `procedures.eventlog.follow.client.calls`. A retry gives a log record of severity WARN, and a failure that ends the follow gives a record of severity ERROR. The host continues the trace of the page.
- The root entry exports the names of the new signals.

A patch: the rule for 0.x gives a PATCH for a new feature. No export changes, and an existing caller gets the same behaviour.
