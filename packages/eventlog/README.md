# @procedures/eventlog

[![npm](https://img.shields.io/npm/v/@procedures/eventlog?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/eventlog)

Durable events as data: the envelope of an event, the catalog entry of an event type, their checks, and the log.

The log is a table of a SQLite connection that you give. You give the clock, the catalog and the access rule. An import of the package registers nothing.

## Install

```sh
pnpm add @procedures/eventlog
```

## The envelope

An event is one [CloudEvents 1.0](https://github.com/cloudevents/spec/blob/v1.0.2/cloudevents/spec.md) event in the structured JSON form, with extension attributes.

| Field | Necessary | Value |
|---|---|---|
| `specversion` | yes | Always `1.0`. |
| `id` | yes | `e1-` and 32 lowercase hex digits. `eventId` makes it from the source, the type and the key fields. |
| `source` | yes | A path of lowercase segments that names the producer, for example `/example/site`. |
| `type` | yes | The name of the event type in the catalog, for example `document.changed`. |
| `schemaversion` | yes | The version of the schema of `data`: a whole number from 1. |
| `time` | yes | The time of the fact, for example `2026-01-02T03:04:05.678Z`. It is not the time of the send. |
| `subject` | no | The thing that the event is about. |
| `datacontenttype` | yes | Always `application/json`. |
| `data` | no | The payload: a JSON value that is not `null`, of 64 KiB or less. |
| `dataref` | no | The name of the blob that holds a larger payload. |
| `workspace` | yes | The workspace of the fact. |
| `partitionkey` | yes | The partition of the log. In this version it is equal to `workspace`. |
| `traceparent` | no | The [W3C trace context](https://www.w3.org/TR/trace-context/) of the span of the producer, version 00. |
| `tracestate` | no | The W3C trace state. It needs `traceparent`. |
| `causationid` | no | The id of the event that caused this event. |
| `correlationid` | yes | The id of the first event of the chain of work. |
| `authtype` | no | The kind of the actor. The host of the log sets it. |
| `authid` | no | The id of the actor. It needs `authtype`. |
| `sequence` | no | The position of the event in its partition: 16 decimal digits. The log sets it. |
| `recordedtime` | no | The time of the append, in the form of `time`. The log sets it. |

A text field follows the String rule of CloudEvents. The text is not empty, and it has no space at its ends. It has no control character, no noncharacter and no lone surrogate.

## The check of an event

Each check gives a `Result` of [`@mark1russell7/optional`](https://www.npmjs.com/package/@mark1russell7/optional): the value, or an error with the path of the first bad field.

```ts
import { decodeEvent, eventDecoder } from "@procedures/eventlog";

const result = decodeEvent(input);
if (result.tag === "err") console.error(result.error);
// { path: ["time"], expected: "a time in UTC with milliseconds, for example 2026-01-02T03:04:05.678Z", found: "string" }

const atAppend = eventDecoder({ appendTime: Date.parse("2026-01-02T03:04:05.678Z") });
atAppend(input);
```

- The decoder examines the fields in the order of `ENVELOPE_FIELDS`, then the rules between the fields.
- The decoder does not change a value. It refuses each unknown field, and it refuses `null` for each field.
- The append time is an input. The decoder refuses a `time` of more than 5 minutes after it.
- A stored event keeps this rule: `time` is 5 minutes or less after `recordedtime`.
- An old `time` is good. A fact can be much older than its append.

## The catalog entry of an event type

The catalog names each event type as data. `decodeCatalogEntry` examines one entry, and gives the path of the first bad field.

```ts
import { decodeCatalogEntry } from "@procedures/eventlog";

const entry = decodeCatalogEntry({
  type: "document.changed",
  title: "A document changed",
  description: "A person or a program changed the text of a document.",
  owner: "documents",
  key: ["data.id", "data.version"],
  versions: [{ version: 1, started: "2026-01-02", schema: { type: "object", required: ["id", "version"] } }],
  scope: { rule: "workspace" },
  retention: { maxAgeDays: 400 },
  producers: [{ id: "site", sources: ["/example/site"] }],
});
```

| Field | Value |
|---|---|
| `type` | The name of the type: two or more lowercase names with a `.` between them. |
| `title`, `description` | The texts that a page shows. |
| `owner` | The id of the owner of the type. |
| `key` | The key fields of one occurrence, as paths in the envelope. A path starts with a name of `KEY_ROOTS`. |
| `versions` | The versions of the schema of `data`. Each version has its number, its start day and its JSON Schema of draft 2020-12. |
| `scope` | The scope rule: `workspace`, `role`, `owner` or `public`, and an optional row rule. The host of the log evaluates it. |
| `retention` | `keep`, or the most days of age. The default is `keep`. |
| `options` | The switches of the type. Refer to "The switches of an event type". The default is none. |
| `values` | The names of the collections or fields whose values can go into `data`. The default is none. |
| `starts` | True when a workflow can start from an event of the type. The default is false. |
| `producers` | The producers that can append the type. Each producer has its id and its `source` values. |

An entry with no producer fails its check, and a producer with no source fails too. The lists `key`, `versions` and `producers` have no item two times. The decoder refuses each unknown field.

## The switches of an event type

An entry can set 14 switches. Each switch has a default, and the defaults are the log and the consumer that the other sections describe.

```ts
decodeCatalogEntry({ ...entry, options: { delivery: "effectively-once", order: "key", retry: { option: "backoff", params: { tries: 8 } } } });
```

| Switch | Values (the first one is the default) |
|---|---|
| `delivery` | `at-least-once`, `at-most-once`, `effectively-once` |
| `order` | `workspace`, `none`, `key` (the subject), `total` |
| `durability` | `sync`, `memory`, `file`, `replica` |
| `receive` | `doorbell`, `poll`, `long-poll`, `stream` |
| `backpressure` | `credit`, `drop-oldest`, `drop-newest`, `spill` |
| `retention` | `keep`, `age`, `count`, `latest`, `archive` |
| `fanout` | `broadcast`, `queue` |
| `retry` | `backoff`, `none` |
| `failure` | `dead-letter`, `stop`, `skip` |
| `delay`, `expiry` | `none`, `after` |
| `priority` | `single`, `lane` |
| `batch` | `single`, `group` |
| `versions` | `accepts`, `upcast` |

- **One space.** The switches are the strategy space `OPTIONS_SPACE` of [`@mark1russell7/strategy-space`](https://www.npmjs.com/package/@mark1russell7/strategy-space). `optionsId` gives one id for each set, so two types with the same switches have the same id.
- **Contradictions.** A rule refuses a pair of values that cannot be true together, for example `at-least-once` with `skip`. The error names the switch and the reason.
- **Promises.** `promisesOf` tells what a set holds: the causes that can lose an event, the duplicates, the order and the times. `previewOptions` gives them as sentences for an editor.
- The entry `@procedures/eventlog/options` has no Node import. The [page of the switches](https://mark1russell7.github.io/client/events/) uses it.

## The id and the hash

A producer gives a fact, not an id. `buildEvent` makes the event of a fact from the catalog entry of its type.

```ts
import { buildEvent, checkEventOfType, encodeEvent, eventHash, parseEvent } from "@procedures/eventlog";

const event = buildEvent(entry.value, {
  source: "/example/site",
  schemaversion: 1,
  time: "2026-01-02T03:04:05.678Z",
  workspace: "example",
  subject: "document/42",
  data: { id: "42", version: 7 },
});

const text = encodeEvent(event.value); // The canonical JSON text: one event has one text.
const read = parseEvent(text); // The same event, or the path of the first bad field.
checkEventOfType(read.value, entry.value, { producer: "site" });
eventHash(read.value); // 64 hex digits.
```

- The id is `e1-` and the first 32 hex digits of the SHA-256 hash of the canonical JSON of `[source, type, key]`.
- The key is the list of the values of the key fields of the type. A key field with no value is an error.
- The hash is the content hash of the envelope without `sequence`, `recordedtime`, `traceparent` and `tracestate`.
- Two builds of one fact give one id and one hash. Thus a log tells a duplicate from a conflict.
- `checkEventOfType` examines the type, the version, the source of the producer and the id. It refuses a retired version.
- An absent `correlationid` gives the id of the event: the event is the first of its chain.

The canonical JSON (RFC 8785) and the SHA-256 hash come from [`@mark1russell7/rigor-generators`](https://www.npmjs.com/package/@mark1russell7/rigor-generators).

## The JSON Schema of the envelope

The file `@procedures/eventlog/envelope.schema.json` is the JSON Schema of the envelope, of draft 2020-12. A tool in a different language can use it.

```ts
import schema from "@procedures/eventlog/envelope.schema.json" with { type: "json" };
```

The schema and the decoder use the same text patterns: `ENVELOPE_PATTERNS`. A test compares their answers on good and bad samples. JSON Schema cannot state these rules, thus only the decoder has them:

- `partitionkey` is equal to `workspace`.
- `time` and `recordedtime` are real times: the month has the day, and the hour is 23 or less.
- `time` is 5 minutes or less after `recordedtime` and after the append time.
- The JSON text of `data` has 65,536 bytes of UTF-8 or less.
- `data` has 64 levels or less of lists and records.
- A text or a key in `data` has no lone surrogate.

## The log

`openLog` opens the log in a table of a SQLite connection. The connection can be `node:sqlite` or each other connection of `@mark1russell7/sqlite`. The first open makes the tables and a random id of the log.

```ts
import { DatabaseSync } from "node:sqlite";
import { openLog } from "@procedures/eventlog";

const log = openLog({ db: new DatabaseSync("events.db"), catalog: [entry], now: Date.now });
const [result] = log.append([event], { producer: "site", authtype: "service", authid: "site" });
const page = log.read({ topic: { types: ["document.*"] }, readable: "all" });
```

- **Append.** An append takes 500 events or fewer, in one transaction. Each event gets one result: `added`, `duplicate`, `conflict` or `refused`. A written event has its partition and its `sequence`. A refused event has a code and the path of the bad field.
- **The checks of an append.** The log examines the envelope, the catalog entry of the type, and the producer and its source. Then it examines the JSON Schema of `data`, the access rule `canWrite` and the daily byte budget of the producer.
- **The fields of the log.** The log sets `recordedtime`, `authtype` and `authid`. It refuses an event that has one of them, or `sequence`. A read sets `sequence` from the position.
- **Duplicates.** An event with an id that the log has is a `duplicate` when its hash is equal, else a `conflict`. Nothing changes.
- **Read.** A read takes a topic (types, prefixes, for example `document.*`, workspaces and a start of the subject), a cursor and a limit of 1,000 or less. It gives the events in the order of the log, the cursor of the next read and the cursor of the head.
- **Cursors.** A cursor is an opaque text. A cursor of another log gives `CURSOR_UNKNOWN`.
- **Consumers.** `ack` keeps the highest cursor of a consumer. `positions` gives the position of each consumer and the count of events after it. With `nested: "savepoint"`, an ack in the transaction of the consumer rolls back with it. Thus delivery is at least once.

## The follow of a live query

The cursor of a live query is a position of the log. The log is in a file, so a cursor stays good after a restart of the host. `followStep` gives one step of a follow.

```ts
import { changedRows, followStep } from "@procedures/eventlog";

const step = followStep(log, { topic: { types: ["db.document.changed"] }, cursor, readable: ["alpha"] });
if (step.kind === "reset") {
  // The log does not know the cursor. Take a new snapshot.
} else {
  for (const row of changedRows(step.events, "asks")) {
    // Read the row again, or remove it when `row.removed` is true.
  }
  cursor = step.cursor;
}
```

- **Events.** A step gives the events after the cursor and the cursor of the next step. A resume after a restart thus gives only the changes, not a snapshot.
- **Caught up.** When `caughtUp` is false, read the next step at once. When it is true, wait for the doorbell of the host or for a timer.
- **Reset.** A cursor of another log, a cursor after the head and a bad text give a reset with the head. The reader then takes a new snapshot.
- **Scope.** Each step applies the access rule of the reader (`readable`). A reader gets no event of a workspace that it cannot read, also when its topic names that workspace.
- **Each backend.** `followBackendStep` gives the same step over the log of `openEventBackend`. It is a promise, because a broker answers over the network.
- **Telemetry.** Each step is a span `eventlog.follow` and a point of the histogram `procedures.eventlog.follow.duration`, with the outcome `events`, `reset` or `error`. A failed step also gives a log record of severity ERROR. No signal holds a workspace, a cursor, a subject or data.

## The event type `db.document.changed`

One event tells that a write changed one document of a table. The event has the names of the changed fields. It has no field value.

- `documentChangedEntry` gives the catalog entry for the producers of a host. Its retention is 90 days, because git also holds each change.
- `documentChangedFact` gives the fact of a write from the document before and after it. A field is changed when its canonical JSON is different. A new or a removed document changes each of its fields.
- The data has the table, the id, the changed field names, the flag `removed` and the canonical hash of the document after the write. The subject is `<table>/<id>`.
- The JSON Schema of the data refuses each other field. Thus an append refuses an event that holds a value.
- The key is the table, the id, the hash and the time. Two writes that give the same document at two times get two events.
- `changedRows` folds events into one change for each row: the union of the changed fields, the last flag `removed` and the last `sequence`.

## The event type `telemetry.threshold.crossed`

Telemetry is not copied into the log. Only a crossing of a threshold becomes an event: a burn alert of an SLO that starts (`firing`) or stops (`resolved`). The entry `@procedures/eventlog/threshold` has the parts, with no input or output and no Node import.

```ts
import { alertState, crossingLine, parseThresholdRule, thresholdCrossedFact } from "@procedures/eventlog/threshold";

const { value: rule, problems } = parseThresholdRule(document); // { enabled, procedure: "sink.slo", hysteresis, workspace, workspaces }
const { state } = alertState(text); // the alerts that are on, from the lines of the last passes
const lines = crossings.map((crossing) => crossingLine(crossing, rule, traceparent));
const facts = lines.map((line) => thresholdCrossedFact(line, { source: "/example/site" }));
```

- `sloCrossings` of `@mark1russell7/otel-sink` gives the crossings. This package has no dependency on the sink.
- A line holds its evidence: the query, the two windows with their burn rates, the value, the threshold and the budget. The event keeps its meaning after a prune of the telemetry.
- The lines are also the state of the alerts. Append them to a file before the next pass.
- The trace context of the pass goes to the envelope, so the event links to that trace. A context with a wrong form gives an event with no trace.
- `thresholdCrossedEntry` gives the catalog entry for the producers of a host.
- `thresholdProcedures` of the entry `/procedures` has `eventlog.threshold.check`, `lines`, `state` and `facts`. A host adds them to its module.

## Retention and redaction

The log uses the prune and the redaction of `@mark1russell7/sqlite`. A prune keeps the event at the head. Thus the head does not go down, and no position comes two times.

```ts
import { sweepLoop } from "@procedures/eventlog";

sweepLoop(log).start(); // Each day. A type with the retention `keep` stays.
log.redact(event.id, "a record of a person"); // The id and the position stay. No read gives the event.
```

- **Sweep.** `log.sweep` removes the events that are older than the `maxAgeDays` of their type, in small steps.
- **Pruned range.** An append of an event with a `time` in a removed range is refused with `PRUNED_RANGE`. A second scan of a source thus adds no old event.
- **Read.** A read from before a prune gives `pruned`: each type and the end of its range.
- **Redaction.** An append of a redacted id gives `redacted`.

## The follow as a stream

`followEvents` gives the stored events after a cursor, one item `caught-up`, then each new event. A doorbell in the process starts the next read.

```ts
import { createDoorbell, followEvents, openLog } from "@procedures/eventlog";

const doorbell = createDoorbell();
const log = openLog({ db, catalog, now: Date.now, onAppend: doorbell.ring });
for await (const item of followEvents({ log, doorbell, topic: { types: ["document.*"] }, readable: () => "all", signal })) {
  if (item.kind === "events") show(item.events);
}
```

- The follow reads only when the reader takes an item. It keeps no queue and no cache.
- The rings of 100 ms join. A read each 5 seconds is the backstop for a lost ring.
- A reader that leaves an item for 10 minutes gets the retryable error `SLOW_CONSUMER` with its next item.

## Consumers, the outbox and dead letters

| Function | What it does |
| --- | --- |
| `consumeStep` | It does the events after the position of a consumer, and acks each one. After 5 failures, the event becomes a dead letter. |
| `openProcessed` | `once` does the work of one event and keeps its id, in one transaction. |
| `openOutbox` | A producer with no source record keeps its events here. `flush` sends them, and a second send is a duplicate. |
| `outboxLoop` | It sends the outbox on a schedule of `@mark1russell7/service`. |
| `log.deadLetters` | The events that a consumer did not do, and the events that the log refused. A dead letter has no body. |

- A version that a consumer does not accept is a dead letter, or a stop before the event.
- A consumer with an effect outside its database uses `from: "head"`.

## A subscription

`openSubscription` is a consumer that obeys the switches of each type. It keeps its cursor and its waiting events in a SQLite connection of its own.

```ts
import { openSubscription } from "@procedures/eventlog";

const subscription = openSubscription(db, {
  log,
  catalog,
  consumer: "indexer",
  topic: { types: ["document.*"] },
  readable: "all",
  now: Date.now,
  handle: (events) => index(events),
});
await subscription.run({ signal, doorbell });
```

- `step` does one event or one group. `drain` does steps until no event can go. `run` also waits for new events, for the next try and for a delay.
- With `effectively-once`, the work writes in `db` and does not await. The work, its record and the removal of the event are one transaction.
- With `queue`, each worker has its own `worker` id and the same file. A lease gives an event to one worker. A lease that ends gives the event to another worker.
- With `stop`, a failed event stops the consumer. `resume("retry")` or `resume("skip")` lets it go on.
- With `upcast`, `upcasters` has a function for each old version. A version with no function is a dead letter.
- A request of `log.deadLetters.requestRetry` gives a dead letter one more try.
- Each outcome of an event is a point of the counter `procedures.eventlog.deliveries`. Each call of the work is a span with links to the producers.

## The backends

`EventBackend` is the interface of a log. The subscription, the follow and the procedures use only this interface.

| Backend | Durability | Use |
|---|---|---|
| `openMemoryLog` | `memory` | Tests, and events that can go with the process. |
| `openLog` | up to `sync` | One SQLite file. This is the default. |
| `openLogThread` | up to `sync` | The same file with its connection in a thread. Use it in a server. |
| `openReplicatedLog` | up to `replica` | A primary with its file, and a replica on a second host. |
| `openBrokerLog` on `connectNats` | up to `file` | NATS JetStream, for apps on many hosts. |
| `openBrokerLog` on `connectRedis` | up to `sync` | Redis Streams, for apps that already have Redis. |
| `openBrokerLog` on `connectKafka` | up to `file` | Kafka, for apps that already have Kafka. |

A backend refuses a catalog with a switch that it does not hold. `backendProblems` gives the reasons.

```ts
import { openReplica, openReplicatedLog } from "@procedures/eventlog";
import { replicaPort, replicaProcedures } from "@procedures/eventlog/procedures";

// On the second host
const replica = openReplica({ db, catalog, now: Date.now }, logId);
const procedures = replicaProcedures({ replica, callerOf });

// On the primary
const log = openReplicatedLog({ db, catalog, now: Date.now, replica: replicaPort(client) });
```

- An append of a type with `replica` has its answer only when the replica has the event. After the error `REPLICA_UNAVAILABLE`, send the same events again. The second send is a duplicate, not a second event.
- A reader sees only the events that the replica has. Thus a failover takes no event away from a consumer.
- **Failover.** Use `eventlog.replica.promote` on the replica, then open its file with `openReplicatedLog`. The old primary gets `FENCED` at its next append of a type with `replica`.
- An old primary learns of the failover only from an answer of the replica. Until then, it can accept an event of a type with a lower durability, and the new primary does not have that event.
- No part of the package starts a failover by itself. A person or a watch decides it.
- The dead letters, the redactions and the positions of the consumers go to the replica. The daily budgets do not.
- `replicaLoop` sends the rows again after a cut. `archiveLoop` moves the events of `archive` to a store that you give.

### The switch of the backend

One address picks the backend. The producers, the subscriptions, the follows and the procedures do not change.

```ts
import { openEventBackend } from "@procedures/eventlog/brokers";

const { log, doorbell, close } = await openEventBackend({ address, catalog, now: Date.now });
```

| Address | Backend |
|---|---|
| `memory:` | `openMemoryLog` |
| `sqlite:<path>` | `openLog` |
| `nats://[user:password@]host[:4222]/<log>` | `openBrokerLog` on NATS 2.11 or later, with JetStream |
| `redis://[user:password@]host[:6379]/<log>` | `openBrokerLog` on Redis 6 or later |
| `kafka://[user:password@]host[:9092]/<log>` | `openBrokerLog` on Kafka 2.4 or later |

- The address can hold a password. Get it from the environment, and do not write it to a log record.
- With a broker, the doorbell rings for the appends of each process. Thus a live follow in a second process does not wait for its next read.
- The default durability of an event type is `sync`. NATS and Kafka do not hold it, and Redis holds it only with `appendonly yes` and `appendfsync always`. Set `durability` in the switches of the type, or use `allowWeaker` when the loss of the last events is acceptable.
- **A send again is safe.** The id of an event is its key in the broker, and the broker refuses a second record of a key. After a `BrokerError`, send the same events again.
- **Ack after the work.** A position moves only forward, and a consumer that stops continues from its last ack.
- A log on a broker has the retention modes `keep` and `age`. The modes `count` and `latest` need a query that a broker does not have.
- A move to a different address starts an empty log with a new id. A cursor of the old log gives `CURSOR_UNKNOWN`.

Each call of a broker is a span, for example `publish events`, and a point of the histogram `messaging.client.operation.duration`. A failure also gives a log record of severity WARN. No signal holds a key, a body or the address.

**Kafka** has no conditional publish and no removal of one record, so the adapter makes the two:

- Each process writes its record with the position that it expects, and then reads the topic. The first record that fits counts, and each process gives the same verdict.
- A removal writes a tombstone. A read gives the event no more from that moment. The compaction takes the body off the disk approximately one day later, at a later append. In a log with no new append, the body stays on the disk.
- A log is four topics with one partition. The adapter makes them with their settings, and it refuses a topic with other settings.
- A process reads the topics one time when it opens the log, and it keeps a small entry for each record in its memory. It keeps no body of an event. Thus the open of a large log is slow.
- The mark of a removed event stays for ten minutes or more. The next removals of the same process then remove it, so a process that lives for less than ten minutes removes no mark.
- The address has one server, and the open needs that server. After that, each server of the cluster can answer.
- When the topic is shorter than at the last read, the adapter writes a log record of severity WARN and reads the topic again. A topic that a person made again, and that is longer than before, shows no such difference.

### A new broker

`Broker` is the contract of a broker. It has a conditional publish, the last record of a key, a read from a position, a removal and a ring. `createMemoryBroker` is the reference. Give your broker to `openBrokerLog`, and add it to `test/broker-targets.ts`. The same tests then examine it, with faults in its connection.

MQTT does not hold this contract. An MQTT server keeps only the last message of a topic, so a client cannot read from a position.

### The log in a thread

`openLog` waits for the disk on the event loop. An append has one sync of the disk, and an append with a checkpoint has three. A smaller group of events does not make a sync shorter. Thus a slow disk stops each request of a server.

`openLogThread` of the entry `@procedures/eventlog/thread` keeps the connection in a worker thread, so the event loop only sends a call and gets its answer.

```ts
import { openLogThread } from "@procedures/eventlog/thread";

const log = await openLogThread({ path: "/var/lib/site/events.db", catalog, now: Date.now });
await log.append(events, producer);
await log.close();
```

- The file, its format, the checks and the syncs are the ones of `openLog`. The answer of an append comes after its sync.
- The thread does the calls in order. A read after an append gives the events of that append.
- The access rule, the budgets, the clock and `onAppend` stay functions of the caller. The log reads them before it sends a call.
- A failure of the thread ends each waiting call and each later call. Open the log again.
- The operations have their spans, points and log records in the trace of the caller. The SQLite statements have no span.
- The calls wait in memory while the disk is slow.
- A bundler does not find the file of the thread by itself. Give the place of your copy of `dist/log-worker.js` in `worker`.

### A new backend

`simulate` starts one plan with faults on an adapter: failures of the work, stops, restarts and the loss of a host. `promiseBreaks` compares the history with the promises. An empty list is a pass.

```ts
import { promiseBreaks, simulate } from "@procedures/eventlog";

const history = await simulate({ adapter, options, plan, database: () => openDatabase(":memory:"), faults });
promiseBreaks(history); // [] or, for example, ["loss: consumer-0 did not get e1-..."]
```

## The procedures

The entry `@procedures/eventlog/procedures` has `eventlog.append`, `read`, `lookup`, `follow`, `ack`, `positions`, `deadLetters`, `retry`, `redact` and `sweep`. `eventOptionsProcedures` has `eventlog.options.switches`, `types` and `preview`. `thresholdProcedures` has `eventlog.threshold.check`, `lines`, `state` and `facts`. `replicaProcedures` has `eventlog.replica.apply`, `position` and `promote`.

```ts
import { createRegistry, defineModule } from "@procedures/client";
import { eventlogProcedures } from "@procedures/eventlog/procedures";

const procedures = eventlogProcedures({ log, doorbell, callerOf: (context) => rightsOf(context) });
const registry = createRegistry(defineModule("@procedures/eventlog", procedures));
```

- The host proves each caller. `callerOf` gives its workspaces, its producer, its consumers and the right of an administrator.
- `lookup` takes one of `event`, `trace` and `type`. It gives the event of an id, the events of a trace or the last events of a type. The newest event is first, and an answer has 50 events at most.
- The first `lookup` of a trace or a type reads the full log into an index of ids and cursors. The host needs the right to read each workspace. `openLookup` is the same function with no procedure.
- The answers of `read` and `follow` have cursors and positions of the log. Do not serve them to a guest.

## The host of a log

`openEventlogHost` of the entry `@procedures/eventlog/host` opens the log with its doorbell, and gives the procedures as one module.

```ts
import { createRegistry } from "@procedures/client";
import { openEventlogHost } from "@procedures/eventlog/host";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "@procedures/peer";

const eventlog = openEventlogHost({ db, catalog, now: Date.now, callerOf: (context) => rightsOf(context) });
const host = createProcedureHost({ registry: createRegistry(eventlog.module), listen: [{ port: 3000, knobs: LOCAL_LISTENER_KNOBS }] });
eventlog.log.append(events, producer); // This append also wakes each follow.
```

- Each append that adds an event rings the doorbell. Thus a follow gets a new event at once, not at its read each 5 seconds.
- An append of `eventlog.append` rings, and an append of a producer in the process rings too.
- The host serves `eventlog.follow` as a stream on each face: HTTP with NDJSON, and WebSocket.
- Each ring is one point of the counter `procedures.eventlog.doorbell.rings`.
- For a server, use `openEventlogThreadHost` of the entry `@procedures/eventlog/thread`. It takes a `path` in place of `db`, and a slow disk does not stop its event loop. Close `log` at the end.

## The follow of a page

`followLog` of the entry `@procedures/eventlog/follow-client` follows a topic through a host. The entry has no Node import, so a page can use it.

```ts
import { Client } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { followLog } from "@procedures/eventlog/follow-client";

const client = new Client({ transport: new HttpTransport({ baseUrl: "/api" }) });
for await (const item of followLog({ client, topic: { types: ["document.*"] }, cursor: saved, signal })) {
  if (item.kind === "events") show(item.events);
  if (item.kind === "reset") takeSnapshot();
}
```

- The client keeps the cursor of the last item. After a cut, it starts a new call from that cursor, so the page gets each event one time.
- A cut connection, `UNAVAILABLE`, `TIMEOUT` and `SLOW_CONSUMER` start a new call after a backoff: from 250 ms up to 30 s.
- A cursor that the log does not know gives one item `reset`, and the follow ends.
- Each other error ends the follow with a `FollowClientError`. Ten failures in sequence with no item also end it.
- **Telemetry.** Each call is a span `eventlog.follow.client` and one point of the counter `procedures.eventlog.follow.client.calls`, with the outcome.
- A new call after a failure gives a log record of severity WARN. A failure that ends the follow gives a record of severity ERROR.
- The span is the parent of the call, so the host continues the trace of the page. No signal holds a cursor, a workspace or data.

## Gates

CI starts the fault suite with the tests (`src/faults.test.ts`). It uses the plans of `@mark1russell7/rigor-chaos` through `@mark1russell7/rigor-proxy`. The workflow `eventlog-gates.yml` has the speed gate and the lag gate.

- `src/conformance.test.ts` draws switches, plans and faults with fast-check, for each backend. `CONFORMANCE_RUNS=1500` makes the search longer.
- `src/matrix.test.ts` has each pair of values that the rules permit, with the fault plans of rigor-chaos, on each backend.
- `bench/gates.ts` holds each block of the event loop to 250 ms of wall-clock time while the log in a thread appends, in nine reads. The first read of `openLog` has the same rule. No block of `openLog` can have more than 250 ms of CPU time in a read. The output also has each other read of `openLog` and of bare SQLite as evidence.
- `bench/matrix.ts` is the speed gate of each cell: the cost of an event does not grow with the count of events that wait.
- `src/broker-log.test.ts` compares each broker with the log on SQLite for random lists of calls. It also cuts the connections of a producer.
- `test/delivery-contract.ts` is the one contract of a delivery for each backend: no loss, the order of the log, and a position at the head. Seeded fault plans cut, delay and split the connection of each broker. A second test does the ack before the work, and each backend must then lose an event. `src/broker-log.test.ts` starts these tests.
- `bench/backends.ts` measures the rate of appends, the CPU time of an event, and the delay from an append to a live follow, for each backend.
- The workflow `event-brokers.yml` starts these tests and this bench on real servers of NATS and Redis. The tests and the bench also use a Kafka server when `EVENTLOG_KAFKA_PORT` has its port. The workflow does not start one yet.

## The limits of this version

- A check gives the first bad field only.
- `checkEventOfType` does not examine `data` against the JSON Schema of its version. The append of the log does.
- With SQLite, the doorbell rings in one process. A follow in a different process reads each 5 seconds. A page follows through the host of the log.
- A follow with a slow reader ends when the reader takes its next item, not by a timer.
- `followStep` gives a reset for a cursor before a prune of an event of its topic.
- One log has one primary and one replica. An append with one event is one sync of the disk, so send events in groups for a high rate.
- A primary that pruned events before the replica got them needs a new replica from a copy of its file.
- The connection to a broker has no TLS, so use it in a private network. A NATS stream has one replica. The login to Kafka is SASL PLAIN.
- The tests of Kafka use a server in the test process. A run on a real Kafka server is the next step.
- On a broker, `lag` counts positions and not events. A redaction also uses a position, so `lag` can be higher than the count of events.
- On a broker, two appends of one moment can together pass the daily budget of a producer by the size of one append.
- The sweep of a broker reads the log from its start. The stub of a redacted event stays for the age of its type, counted from the redaction.
- The number `-0` in `data` becomes `0` in the JSON text. The hash of the two values is equal.
