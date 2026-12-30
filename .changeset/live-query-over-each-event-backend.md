---
"@procedures/datastore": patch
"@procedures/eventlog": patch
---

One setting now moves a live query from one event backend to another.

- `eventBackendLiveSource` of `@procedures/datastore/eventlog` makes a live query over the log of `openEventBackend`: memory, a SQLite file, NATS, Redis or Kafka. The old `eventLogLiveSource` stays, for a log in the same process.
- `liveQueryProcedures` also takes a source that answers with promises (`AsyncLiveSource`).
- `followBackendStep` of `@procedures/eventlog` gives one step of a follow over each backend, with the same span and the same reset as `followStep`.
