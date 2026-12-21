---
"@procedures/datastore": patch
---

The live queries of the entry `@procedures/datastore/contract`: one message format, one apply rule and five transport strategies.

- The format `live-query/1` has the messages `snapshot`, `changes`, `caught-up`, `beat` and `reset`, with their schemas.
- `applyLiveMessage` applies a message by id and version. A message that comes two times or in a new order changes nothing.
- `liveQueryProcedures` makes the procedures `<path>.watch` (a stream) and `<path>.read` (a poll or a long poll) over a `LiveSource`. `memoryLiveSource` is a source in memory.
- `readLiveQuery` keeps the rows of a reader current over a strategy: `streamStrategy` (WebSocket, the HTTP stream or a call in process), `longPollStrategy` or `pollStrategy`.
- The sessions, the messages and the new sessions of a reader have spans, metrics and log records.

A patch: the rule for 0.x gives a PATCH for a new feature.
