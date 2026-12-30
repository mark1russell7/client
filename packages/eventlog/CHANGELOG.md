# @procedures/eventlog

## 0.77.2

### Patch Changes

- 965ab80: A call to Kafka goes to the leader again when the partition has no leader or a new one, up to the time limit of the call. Before, a read or a write directly after the start of a topic could fail with "The Kafka partition was not ready". A server that is not the leader writes nothing, so the second try adds no second record.
- 965ab80: One setting now moves a live query from one event backend to another.
  
  - `eventBackendLiveSource` of `@procedures/datastore/eventlog` makes a live query over the log of `openEventBackend`: memory, a SQLite file, NATS, Redis or Kafka. The old `eventLogLiveSource` stays, for a log in the same process.
  - `liveQueryProcedures` also takes a source that answers with promises (`AsyncLiveSource`).
  - `followBackendStep` of `@procedures/eventlog` gives one step of a follow over each backend, with the same span and the same reset as `followStep`.
- Updated dependencies
  - @procedures/client@0.77.2

## 0.77.1

### Patch Changes

- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1

## 0.77.0

### Patch Changes

- d6b7ed1: The byte budget of a producer counts the bytes of an event with `utf8Size` of `@mark1russell7/text`. The package has no second copy of this count.
- a1333fb: The event log runs on Kafka 2.4 or later: the address `kafka://[user:password@]host[:9092]/<log>` of `openEventBackend`, and the new exports `connectKafka` and `KAFKA_PORT` of `@procedures/eventlog/brokers`.
- @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- 889ded1: Add `openLookup` and the procedure `eventlog.lookup`: the event of an id, the events of a trace and the last events of a type.
- Updated dependencies [d00f877]
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 4bf7336: The event type `telemetry.threshold.crossed`: a burn alert of an SLO that starts or stops becomes an event with its evidence.
  
  - The new entry `@procedures/eventlog/threshold` has the rule, the line of a crossing, the state of the alerts, the fact and the catalog entry. A page can use it.
  - `thresholdProcedures` gives the pure procedures `eventlog.threshold.check`, `lines`, `state` and `facts`. A host adds them to its module.
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- 4342007: The four packages take `@mark1russell7/sqlite` 0.10.8 or later in 0.10. `@procedures/datastore` and `@mark1russell7/service` asked for two ranges with no common version, so npm refused an install of both.
- @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1

## 0.76.0

### Minor Changes

- 75d75e7: Each package takes `@mark1russell7/service` `^0.15.1` in place of `^0.13.7`, and `@mark1russell7/otel-ts` `^0.16.9`.
  
  `@procedures/client`, `@procedures/copilot`, `@procedures/eventlog` and `@procedures/llm` take `@mark1russell7/quantity` `^0.6.0`, the version of service. Thus a browser bundle holds one copy of it.
  
  A minor, because the change breaks a host that has service 0.13. `@procedures/peer`, `@procedures/server`, `@procedures/copilot` and `@procedures/mcp-dev-tools` have service as a peer, and the new range does not hold 0.13 or 0.14. No export and no type of these packages changes.
  
  To move a host:
  
  1. Set `@mark1russell7/service` to `^0.15.1` in the host.
  2. If the host has `@mark1russell7/otel-ts`, set it to `>=0.16.9 <0.22.0`, the peer range of service 0.15.
  3. Install, and read the lockfile: one process must have one copy of service. Two copies do not share the state of a lifecycle.
  
  New for a host with a tracer provider: `run()` of service makes the spans of requests, workers and jobs without code. The listeners of `createProcedureHost()` keep their own call context, so a call has one server span as before. The HTTP server of `runDevToolsServer()` had no span. With service 0.15 it has one server span for each request.

### Patch Changes

- b111fc9: The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.
  
  - `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
  - `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
  - `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
  - `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The event log can be on a message broker, and one address picks the backend.
  
  - The new entry `@procedures/eventlog/brokers` has `openEventBackend`. Its address is `memory:`, `sqlite:<path>`, `nats://host/<log>` or `redis://host/<log>`. It gives a log and its doorbell, and no code of a producer or a consumer changes.
  - `Broker` is the contract of a broker: a conditional publish, the last record of a key, a read from a position, a removal and a ring. `openBrokerLog` makes a log on it. `connectNats`, `connectRedis` and `createMemoryBroker` give a broker.
  - Each call of a broker has a span and a point of `messaging.client.operation.duration`. A failure gives a log record.
  - The package has no new dependency. The connection has no TLS in this version.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No export goes away.
- a631fca: The new entry `@procedures/eventlog/thread` has `openLogThread` and `openEventlogThreadHost`: the log on one SQLite file, with its connection in a worker thread. An append of `openLog` holds the event loop until the disk has the commit, which is up to three syncs. With the log in a thread, the event loop turns while the disk writes, and the durability and the file stay the same. `archiveStep` and `sweepLoop` now also take a log whose functions give promises.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- d7bd75c: The follow of a live query, and the event type `db.document.changed`.
  
  - The new function `followStep` gives the events of a topic after the cursor of a live query. A resume after a restart of the host thus gives only the changes. A cursor that the log does not know gives a reset with the head. Each step applies the access rule of the reader.
  - Each step is a span `eventlog.follow` and a point of the histogram `procedures.eventlog.follow.duration`. `@opentelemetry/api` moves to the dependencies.
  - The new functions `documentChangedEntry`, `documentChangedFact` and `documentChangedData` give the catalog entry and the fact of one write of a document. The fact names the changed fields and holds no field value. The JSON Schema of the data refuses each other field.
  - The new function `changedRows` folds events into one change for each row.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 7fd9957: A host of the event log rings its doorbell at each append, and a page follows the log through the host from a cursor.
  
  - The new entry `@procedures/eventlog/host` has `openEventlogHost`. It opens the log with the ring of the doorbell as its `onAppend`. It gives the procedures `eventlog.*` as one module for a host of `@procedures/peer`. Each append that adds an event wakes each follow of the process at once, not at its read each 5 seconds. Each ring is one point of the counter `procedures.eventlog.doorbell.rings`.
  - The new entry `@procedures/eventlog/follow-client` has `followLog`. It has no Node import, so a page can use it. It starts the stream `eventlog.follow` from a cursor, and keeps the cursor of the last item. After a cut, `UNAVAILABLE`, `TIMEOUT` or `SLOW_CONSUMER`, it starts a new call from that cursor after a backoff. Thus the page gets each event one time. A cursor that the log does not know gives one item `reset`.
  - Each call of `followLog` is a span `eventlog.follow.client` and one point of the counter `procedures.eventlog.follow.client.calls`. A retry gives a log record of severity WARN, and a failure that ends the follow gives a record of severity ERROR. The host continues the trace of the page.
  - The root entry exports the names of the new signals.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No export changes, and an existing caller gets the same behaviour.
- 57eba32: The checks of an event and of a catalog entry use the decoders of `@mark1russell7/optional/read` 1.8.0: the pattern, the field that can be absent, the list with unique items and the JSON value with a depth limit. The package drops its own copies. Each check gives the same result and the same error.
- 7fd9957: Each event type has switches for its delivery, and the log can be on two hosts.
  
  - A catalog entry can have `options`: 14 switches, for example `delivery`, `order`, `durability`, `retention` and `retry`. A rule refuses a contradiction. `optionsId` gives one id for each set, and `promisesOf` tells what a set holds. An entry with no `options` keeps its behaviour.
  - `openSubscription` is a consumer that obeys the switches: credit, leases, retries, lanes, groups, delays, expiry and old versions. Each outcome is a point of the counter `procedures.eventlog.deliveries`.
  - `EventBackend` is the interface of a log. `openMemoryLog` is a log in memory. `openReplicatedLog` and `openReplica` are a primary and a replica, with epochs, so that an old primary can append no more after a failover.
  - `simulate` and `promiseBreaks` are the conformance suite for each backend.
  - `archiveStep` and `archiveLoop` move old events to a backup store.
  - The new entry `@procedures/eventlog/options` has no Node import, so a page can use it. `eventOptionsProcedures` and `replicaProcedures` are new procedures. A host of `openEventlogHost` also has `eventlog.options.*`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No export goes away. `eventlogProcedures` and `followEvents` accept each backend, and the log of `openLog` is one.
- 3850c2e: The second part of the log of durable events.
  
  - `log.sweep` and `sweepLoop` remove old events by the retention rule of their type, and `log.redact` removes the body of one event. The head does not go down. An append in a removed range is refused with `PRUNED_RANGE`.
  - `followEvents` follows a topic as a stream, with a doorbell (`createDoorbell`) and `SLOW_CONSUMER`.
  - `consumeStep`, `openProcessed`, `openOutbox` and `outboxLoop` give delivery at least once, and `log.deadLetters` keeps each failure as data.
  - The new entry `@procedures/eventlog/procedures` has the procedures `eventlog.*`.
  - Two answers have new values: an append can give `redacted`, and `followStep` can give a reset with `CURSOR_PRUNED`. A read can have the field `pruned`. A refused or conflicting event leaves a dead letter.
  - The package moves to `@mark1russell7/sqlite` 0.10.1. The open of a log adds its new columns and tables.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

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
