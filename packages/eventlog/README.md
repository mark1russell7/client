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
| `values` | The names of the collections or fields whose values can go into `data`. The default is none. |
| `starts` | True when a workflow can start from an event of the type. The default is false. |
| `producers` | The producers that can append the type. Each producer has its id and its `source` values. |

An entry with no producer fails its check, and a producer with no source fails too. The lists `key`, `versions` and `producers` have no item two times. The decoder refuses each unknown field.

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
- **Telemetry.** Each step is a span `eventlog.follow` and a point of the histogram `procedures.eventlog.follow.duration`, with the outcome `events`, `reset` or `error`. A failed step also gives a log record of severity ERROR. No signal holds a workspace, a cursor, a subject or data.

## The event type `db.document.changed`

One event tells that a write changed one document of a table. The event has the names of the changed fields. It has no field value.

- `documentChangedEntry` gives the catalog entry for the producers of a host. Its retention is 90 days, because git also holds each change.
- `documentChangedFact` gives the fact of a write from the document before and after it. A field is changed when its canonical JSON is different. A new or a removed document changes each of its fields.
- The data has the table, the id, the changed field names, the flag `removed` and the canonical hash of the document after the write. The subject is `<table>/<id>`.
- The JSON Schema of the data refuses each other field. Thus an append refuses an event that holds a value.
- The key is the table, the id, the hash and the time. Two writes that give the same document at two times get two events.
- `changedRows` folds events into one change for each row: the union of the changed fields, the last flag `removed` and the last `sequence`.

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

## The procedures

The entry `@procedures/eventlog/procedures` has `eventlog.append`, `read`, `follow`, `ack`, `positions`, `deadLetters`, `retry`, `redact` and `sweep`.

```ts
import { createRegistry, defineModule } from "@procedures/client";
import { eventlogProcedures } from "@procedures/eventlog/procedures";

const procedures = eventlogProcedures({ log, doorbell, callerOf: (context) => rightsOf(context) });
const registry = createRegistry(defineModule("@procedures/eventlog", procedures));
```

- The host proves each caller. `callerOf` gives its workspaces, its producer, its consumers and the right of an administrator.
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

## The limits of this version

- A check gives the first bad field only.
- `checkEventOfType` does not examine `data` against the JSON Schema of its version. The append of the log does.
- The doorbell rings in one process. A follow in a different process reads each 5 seconds. A page follows through the host of the log.
- A follow with a slow reader ends when the reader takes its next item, not by a timer.
- `followStep` gives a reset for a cursor before a prune of an event of its topic.
- The number `-0` in `data` becomes `0` in the JSON text. The hash of the two values is equal.
