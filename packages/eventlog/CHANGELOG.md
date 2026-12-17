# @procedures/eventlog

## 0.73.0

No changes in this release.

## 0.72.0

### Patch Changes

- d817e12: The new function `openLog` opens a log of durable events in a table of a SQLite connection. It has the append, the read with a cursor, the ack of a consumer and the positions of the consumers. The append examines the envelope, the catalog entry, the producer, the JSON Schema of the data, an access rule and a daily byte budget of each producer. The log sets the time of the append and the actor. A patch, as the rule for 0.x gives for a new feature.
- 44a1878: The two packages move to `@mark1russell7/sqlite` 0.9.0. A connection with the trace of `@mark1russell7/sqlite/otel` gives a CLIENT span to each statement, under the active span.
  
  - `@procedures/ios-backup` opens each database with `sqliteTrace`. The name of the database in the spans is `Manifest.db` or `messages`. It is not the path of the file, because a path can hold the name of a person.
  - `@procedures/eventlog` prepares each statement when a function first uses it, not at the open. A statement that is prepared before the SDK starts gets no span at any time. Thus a log that opens before the SDK starts gives spans after the start. The event log of `@mark1russell7/sqlite` prepares its append statements at the open, so open the log after the SDK starts.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH. The public API does not change.

## 0.71.5

No changes in this release.

## 0.71.4

No changes in this release.

## 0.71.3

No changes in this release.

## 0.71.2

### Patch Changes

- e777db3: The new package `@procedures/eventlog` has durable events as data: the types and the checks, with no I/O and no clock read.
  
  - The envelope is one CloudEvents 1.0 event in the structured JSON form. Its extensions give the workspace, the partition key, the position, the trace context (W3C `traceparent` and `tracestate`), the causation id and the correlation id. `decodeEvent` gives the event, or the path of its first bad field. `eventDecoder({ appendTime })` also refuses a `time` of more than 5 minutes after the append time.
  - The catalog entry of an event type is data: the schema versions, the key fields, the owner, the producers with their `source` values, the scope rule and the retention rule. `decodeCatalogEntry` refuses an entry with no producer.
  - `buildEvent` makes the event of a fact from the catalog entry of its type. The id comes from the source, the type and the key fields, and `eventHash` gives the content hash. Two builds of one fact give one id and one hash.
  - The file `@procedures/eventlog/envelope.schema.json` is the JSON Schema of the envelope, of draft 2020-12. A test compares the schema and the decoder on good and bad samples.
  
  The log itself is not in this version: the append, the read and the positions of the consumers come later.
