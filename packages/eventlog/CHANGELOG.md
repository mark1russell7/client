# @procedures/eventlog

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
