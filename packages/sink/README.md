# @procedures/sink

[![npm](https://img.shields.io/npm/v/@procedures/sink?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/sink)

The HTTP queries of the OTLP sink `@mark1russell7/otel-sink` as procedures. The sink keeps spans, logs and metric points on one computer. It listens on `http://127.0.0.1:4328`. The query procedures read it, and they change nothing. Three note procedures write the notes of persons on the time charts. One procedure retires a service from the checks of the shape of the traces.

## Install

```bash
pnpm add @procedures/sink @procedures/client
```

A host registers the procedures with `createRegistry(sinkModule)`, or with `import "@procedures/sink/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

Each query procedure declares the effects `reads: ["network"]`, `writes: []` and `idempotent: true`.

| Procedure | Route | What it gives |
| --- | --- | --- |
| `sink.slowest` | `GET /api/slowest` | The slowest spans of a window, the slowest first. |
| `sink.errors` | `GET /api/errors` | The failed spans and the error logs of a window, the newest first. |
| `sink.services` | `GET /api/services` | The span count, the failed spans, the error rate and the slowest span of each service. |
| `sink.trace` | `GET /api/trace?id=` | The spans and the logs of one trace, in the order of their times. |
| `sink.stitchedTrace` | `GET /api/trace/stitched?id=` | One trace with each trace that continues its work, and the junctions between them. |
| `sink.events` | `GET /api/events` | The event records whose name matches `name`, the newest first. |
| `sink.points` | `GET /api/points` | The metric points whose name matches `name`, the newest first. The `resource` of a point names its computer in `host.name`. |
| `sink.stats` | `GET /api/stats` | The rows and bytes of each signal, the file size and the retention rules. |
| `sink.metrics` | `GET /api/metrics` | The readings of the metrics of the sink itself. |
| `sink.slo` | `GET /api/slo` | The error budget and the burn rates of each SLO of the sink. |
| `sink.logs` | `GET /api/logs` | The log records and the event records of a window, the newest first. |
| `sink.logsPage` | `GET /api/logs/page` | One page of the records of `sink.logs`, with the count of all the matches and the cursor of the next page. |
| `sink.links` | `GET /api/links` | The links between the signals, with the key, the precision and the state of each link. |
| `sink.traces` | `GET /api/traces` | The traces of a window with a span that matches each filter, the newest first. Each trace has its root span, its time, its counts and its services. |
| `sink.tracesPage` | `GET /api/traces/page` | One page of the traces of `sink.traces`, with the count of all the matches and the cursor of the next page. |
| `sink.names` | `GET /api/names` | The names of the metrics, the spans or the events of a window, with the count, the newest time and the services of each name. |
| `sink.logql` | `GET /api/logql` | The answer of a LogQL query on the log records of a window: the records of a log query, or the series of a metric query. |
| `sink.promql` | `GET /api/promql` | The series of a PromQL query on the metric points of a window, or one point for each series at a time. |
| `sink.traceql` | `GET /api/traceql` | The traces of a TraceQL query on the spans of a window, the newest first. Each trace has the first spans of its span set. |
| `sink.traceShape` | `GET /api/trace-shape` | The shape of the traces of each service of a window: how deep, how linked and how complete they are. |
| `sink.traceShapeRatchet` | `GET /api/trace-shape/ratchet` | The ratchet of each measure of the shape of the traces of each service, over the daily checks of the sink. It also gives the losses. |
| `sink.profiles` | `GET /api/profiles` | The profiles that start in a window, the newest first. Each profile has its service, its type of values, its counts and the sum of its samples. |
| `sink.flame` | `GET /api/flame` | The flame graph of the profiles of a window: their samples, merged by the path of functions from the root. |
| `sink.flameSpans` | `GET /api/flame/spans` | The spans of one function of the flame graph: the spans of its samples, or the spans that ran at the time of its profiles. |
| `sink.chartEvents` | `GET /api/chart-events` | The events of the time charts of a window, the newest first: the event records of the logs and the notes of persons, with the count of each kind. |
| `sink.alerts` | `GET /api/alerts` | The alert rules of the sink with the state of each instance, the silences, the contact points and the policy tree. |
| `sink.serviceGraph` | `GET /api/service-graph` | The services of a window, and the calls between two services. Each edge has its calls, rate, errors, p50 and p95. |
| `sink.coverage` | `GET /api/coverage` | The count and the share of the records with each attribute key, for each service and signal of a window. |
| `sink.coverageFloors` | `GET /api/coverage/floors` | The floors of the coverage, the budgets of the series and the newest check, with its breaks and overruns. |
| `sink.cardinality` | `GET /api/cardinality` | The count of the series and the points of each metric of a window, the most series first. |
| `sink.exemplars` | `GET /api/exemplars` | The exemplars of the series that a PromQL query reads. Each exemplar has its time, its value, its trace and its span. |
| `sink.retiredServices` | `GET /api/trace-shape/retired` | The services that a person retired from the checks of the shape of the traces. |

The window has four optional fields:

- `since`: the start, in milliseconds since the epoch. The default is one hour ago.
- `until`: the end, in milliseconds since the epoch, after `since`. The default is no end.
- `limit`: the most rows, from 1 to 1000. The default is 50.
- `service`: only the rows of this service.

The procedures `sink.events` and `sink.points` also take `name`: one name, or a prefix with a last `*`, for example `deploy.*`. With the attribute key `distinct`, `sink.events` gives only the newest event of each name and each value of the key.

With the attribute key `order`, `sink.events` gives the events with the largest numbers of the key first. Each event has its number in `rank`. A sink older than otel-sink 0.6.0 ignores `order` and gives no `rank`.

`sink.logs` also takes `severity`: only the records from this severity number of OTLP, from 1 to 24. It also takes `text`: only the records whose body contains the text, from 1 to 200 characters. The case of A to Z is ignored.

The procedure `sink.traces` also takes `name` (a span name, or a prefix with a last `*`), `minMs` (the least duration of the span) and `status` (0, 1 or 2). A trace matches when one of its spans matches each filter. The procedure `sink.names` also takes `of`: `metrics`, `spans` or `events`.

The procedures `sink.logsPage` and `sink.tracesPage` take the input of `sink.logs` and `sink.traces`, and `cursor`: the field `next` of the page before. With them, a caller reads each record of a window, 1000 at a time. A page starts after a record and not after a count, so a new record moves no page. Give each page the same `since`, `until` and filters. `next` is null on the last page. They need otel-sink 0.4.20.

The procedure `sink.logql` also takes `query`: a LogQL query of 1 to 4096 characters. It also takes `step`: the time between two points of a series, in milliseconds. A series has at most 1000 points. The default step gives approximately 100 points. The answer has the field `kind`:

- `logs`: a log query. `records` has the log records, the newest first.
- `series`: a metric query. `series` has the labels and the points of each series, and `stepMs` has the step. `truncated` is true when the query gave more series than `limit`.

The sink supports a subset of LogQL. A log query has stream selectors, line filters, the parsers `json` and `logfmt`, and label filters. A metric query adds `count_over_time`, `rate` or `bytes_over_time`, and `sum`, `avg` or `max` by labels. A query with a different function or stage gets a `400` with its position.

The procedure `sink.promql` also takes `query`: a PromQL query of 1 to 4096 characters. It also takes `step` and `time`:

- Without `time`, the query is a range query over the window. `step` is the time between two points of a series, in milliseconds. A series has at most 1000 points. The default step gives approximately 100 points.
- With `time`, the query is an instant query at that time, in milliseconds since the epoch. Each series has one point, and `stepMs` is 0. The sink ignores `since`, `until` and `step`.

The answer has the shape of a LogQL metric query: `kind` is `series`, with `stepMs`, `series` and `truncated`. The series are in the order of the text of their labels. Each series has the labels `__name__` and `service`, and a label for each attribute. A histogram gives the series `<name>_count`, `<name>_sum` and `<name>_bucket`.

The sink supports a subset of PromQL. It has selectors, `rate`, `irate`, `increase` and `histogram_quantile`. It also has the aggregations `sum`, `avg`, `min`, `max` and `count`, `offset`, and operators between a series and a number. A query with a different part gets a `400` with its position.

The procedure `sink.traceql` also takes `query`: a TraceQL query of 1 to 4096 characters. It also takes two optional fields:

- `spans`: the most spans of the span set of each trace in the answer, from 1 to 100. The default of the sink is 3.
- `hidden`: the services that the caller must not see, at most 100. The query does not see their spans. Each service has no comma.

The caller sets `hidden` from its access rule. The sink does not know the caller, so the procedure takes the rule as an input.

The answer has `traces`, the newest first. Each trace has the fields of a trace of `sink.traces`. It also has `matched` (the count of the span set), `spanSet` (its first spans) and `partial`. Each span of `spanSet` has `selected`: the value of each field of `select`. The answer also has `scannedSpans`, `scannedTraces` and `complete`. `complete` is false when a limit of the scan stopped the walk.

The sink supports a subset of TraceQL. A span set has conditions on `resource.service.name`, `name`, `status`, `statusMessage`, `kind`, `duration` and attributes. It has `&&`, `||` and `!` in a set, `&&`, `||` and the child operator `>` between sets, and `select`. A query with a different part gets a `400` with its position. A sink older than otel-sink 0.4.17 has no TraceQL, and its answer is a `404`.

`sink.traceql` is not an MCP tool of `@procedures/bundle-mcp`.

The procedure `sink.stitchedTrace` takes the trace `id`, no window, and `hidden`. A junction splits one piece of work into two traces: a stub in the trace of the caller, and a root in the next trace. The answer has four fields:

- `traces`: the trace of `id`, then the traces under it by their `depth`. Each trace has its `spans`, its `logs` and `truncated`.
- `junctions`: the junctions `from` a stub `to` a root. The `state` is `open`, `repeat`, `closed`, `missing` or `cut`.
- `callers`: the junctions into the trace of `id`.
- `truncated`: true when a limit of the sink stopped the read.

The caller sets `hidden` from its access rule, as for `sink.traceql`. The answer has no span and no log record of these services. A sink older than otel-sink 0.6.0 gives `SINK_TOO_OLD`. `sink.stitchedTrace` is not an MCP tool of `@procedures/bundle-mcp`.

The rows of `sink.services` also have `lastMs` and `newestMs` when the sink gives them. `lastMs` is the end of the newest span of the window. `newestMs` is the newest time of a span, a log record or a metric point.

The procedure `sink.flame` also takes `type` and `unit`: the type and the unit of the values, each of 1 to 100 characters. The defaults of the sink are `cpu` and `nanoseconds`, the values of the CPU profiles of otel-ts. The answer has `sampleType`, `sampleUnit`, the count of the `profiles` of the window, and the `root` node `(all)`. Each node has its function `name`, its `file`, its `self` and `total` values, and its `children`, the largest total first. A sink older than otel-sink 0.4.12 has no profiles, and its answer is a `404`.

The procedure `sink.flameSpans` takes the input of `sink.flame`, and the `name` of a function. `file` is its file. `trace` and `span` keep only the samples of one trace or of one span. The answer has these fields:

- `precision`: `exact` when a sample of the function has the id of its span. Each span of the list ran the function, and `total` has its value. A query with `trace` or `span` is always `exact`, and its list is empty when no sample fits.
- `precision` is `window` when no sample has a span id and the query has no `trace` and no `span`. The spans of the same service ran at the time of the profiles. `overlapMs` is the shared time, and `total` is null.
- `linked`: the part of the values with a span id, from 0 to 1. `profiles` is the count of the profiles with the function. `read` is the count that the list reads.

A sink older than otel-sink 0.6.0 gives `SINK_TOO_OLD`.

`sink.profiles`, `sink.flame` and `sink.flameSpans` are not MCP tools of `@procedures/bundle-mcp`.

The procedures `sink.stats`, `sink.metrics`, `sink.slo`, `sink.alerts`, `sink.links`, `sink.traceShapeRatchet`, `sink.coverageFloors` and `sink.retiredServices` take no window.

The procedure `sink.traceShape` tells if the traces of each service are real traces. The answer has `traces`, `crossService` and `services`, in the order of the names. `limit` is the most services. Each service has these fields:

- `spans` and `traces`: the counts of the window. `spansPerTrace` has the median `p50` and the quantile `p90` of the spans of each trace.
- `deep`: the traces with two or more spans. `crossService`: the traces with spans of two or more services.
- `orphans`: the spans that name a parent that is not in the store.
- `conventions`: the spans with an attribute of the semantic conventions for HTTP, RPC, databases or messaging.
- `secrets`: the count of the strings that have the shape of a token.
- `linked` and `danglingLinks`: the spans with a link to a cause, and the links to a span that is not in the store.

A measure of this list that is not a plain count has a `count` and a `share` from 0 to 1. A sink older than otel-sink 0.4.20 does not give `linked` and `danglingLinks`. A sink older than otel-sink 0.4.14 has no such route, and the procedure gives `SINK_TOO_OLD`.

The sink checks the shape of the traces each day, and keeps the readings of each check. `sink.traceShapeRatchet` gives `runs` (the count of the checks), `lastMs` (the time of the newest check, or null), `verdicts` and `losses`. Each verdict has a service, a measure, its unit, its direction of gain (`better`) and the `ratchet` of its readings. The ratchet has the newest `value`, the `level`, the `band`, the `limit` and the `state`: `gain`, `hold`, `loss` or `too-few`.

A newer sink also gives `silentRuns`, `longestGap` and `quiet`. A quiet verdict is a service that stopped its traces. The losses are the verdicts with the state `loss`, and each quiet verdict. A sink older than otel-sink 0.4.16 has no checks, and its answer is a `404`.

`sink.traceShape` and `sink.traceShapeRatchet` are not MCP tools of `@procedures/bundle-mcp`.

## The alerts and the service graph

The procedures `sink.alerts` and `sink.serviceGraph` read two routes that come with otel-sink 0.5.0. An older sink answers them with a `404`, and the procedure gives `SINK_TOO_OLD`.

- `sink.alerts` takes no window. Each rule has its query, its condition, the time of its last evaluation and its instances. Each instance has its `state`, its `value`, its labels, its silences (`silencedBy`) and its contact points. A sink with no alert rules gives empty lists and the policy `null`.
- `sink.serviceGraph` takes a window of at most 24 hours. The procedure refuses a longer window with `since` and `until` before the request. `limit` is the most edges, the most calls first. `truncated` is true when the window has more edges.

These two procedures read only. They are not MCP tools of `@procedures/bundle-mcp`.

## The silences of the alerts

A silence stops the notices of the alerts whose labels fit each of its matchers, from its start to its end. The alerts stay in the answer of `sink.alerts`. The sink has these writes from otel-sink `0.6.0`.

| Procedure | Route | What it does | Effects |
| --- | --- | --- | --- |
| `sink.addSilence` | `POST /api/alerts/silences` | It adds a silence with `matchers`, an optional `startsMs`, `endsMs` and an optional `comment`. It gives the silence with its `id` and its writer. | `writes: ["network"]`, `idempotent: false`, `destructive: false` |
| `sink.endSilence` | `DELETE /api/alerts/silences/{id}` | It ends the silence at the time of the sink. A second end changes nothing. A silence of the settings of the sink stays. | `writes: ["network"]`, `idempotent: true`, `destructive: true` |

Each matcher has a `label`, an `op` (`=`, `!=`, `=~` or `!~`) and a `value`. A silence has at most 32 matchers and 366 days.

The sink takes a silence write only through its request hook for silences. The hook reads the headers of the request to find the writer. The host gives these headers with the option `silenceHeaders`. The procedure input cannot give a header. The writes use `writeFetch`, as the note writes do.

```ts
import { createSinkModule } from "@procedures/sink/module";

const registry = createRegistry(createSinkModule({ silenceHeaders: () => ({ authorization: `Bearer ${token}` }) }));
const matchers = [{ label: "alertname", op: "=", value: "shop-errors" }];
const { id } = await client.exec(["sink", "addSilence"], { matchers, endsMs: Date.now() + 3_600_000, comment: "The deploy" });
await client.exec(["sink", "endSilence"], { id });
```

A refusal of a silence write gives a `SinkSilenceError` with one of these codes:

- `SINK_SILENCE_INVALID`: `400`. The sink found problems in the silence, and `problems` has them.
- `SINK_SILENCE_REFUSED`: `403`. The request hook refused the write, or the sink has no hook.
- `SINK_SILENCE_NOT_FOUND`: `404` with a JSON message. The sink has no silence of a person with the id.
- `SINK_SILENCE_CONFLICT`: `409`. The sink has no alert rule, or it has its most open silences.
- `SINK_SILENCE_FAILED`: another status. Only an end with a status from `500` is `retryable`: a second add makes a second silence.
- `SINK_TOO_OLD`: a `404` with no JSON message, or a `404` to an add. The error is a `SinkSilenceTooOldError` with `needs` and `steps`.

`sink.addSilence` and `sink.endSilence` are not MCP tools of `@procedures/bundle-mcp`.

## The events of the charts and the notes

A chart shows each event as a mark at its time, or as a region from its time to its end. An event is an event record of the logs (a deploy, a restart, a CI run or an alert) or a note of a person. The sink has these routes from otel-sink `0.5.0`.

`sink.chartEvents` takes the window and these optional fields:

- `names`: the patterns of the event names, at most 32. Each pattern is one name, or a prefix with a last `*`. The default is each event name.
- `notes`: `false` for no notes. The default is `true`.
- `tags`: only the events with each of these tags, at most 16.
- `matchAny`: `true` for the events with one of the tags or more.

The sink splits each list at a comma. Thus the procedure refuses a name or a tag with a comma. The answer has `annotations` (the events, the newest first), `kinds` (the count of each kind, also past the limit) and `truncated`. Each event has its `kind`, `timeMs`, `timeEndMs`, `text`, `tags`, `service`, `url`, trace, and the `login` of the author of a note.

The note procedures write the notes:

| Procedure | Route | What it does | Effects |
| --- | --- | --- | --- |
| `sink.addNote` | `POST /api/annotations` | It adds a note with `timeMs`, an optional `timeEndMs`, a `text` and `tags`, and gives its `id`. | `writes: ["network"]`, `idempotent: false`, `destructive: false` |
| `sink.changeNote` | `PATCH /api/annotations/{id}` | It changes the fields of the note that the input gives. The other fields and the author stay. | `writes: ["network"]`, `idempotent: true`, `destructive: true` |
| `sink.deleteNote` | `DELETE /api/annotations/{id}` | It deletes the note. An event record has no id, so it cannot delete an event record. | `writes: ["network"]`, `idempotent: true`, `destructive: true` |

The sink takes a note write only through its request hook for notes. The hook reads the headers of the request to find the person. The host gives these headers with the option `noteHeaders`. The procedure input cannot give a header. A sink with no hook refuses each write.

The note writes use `writeFetch`. The default is `defaultSinkWriteFetch()`: `httpRequest` of `@procedures/http`, with the same hosts as the default `fetch`. The read `fetch` of `createHostFetch()` sends no `PATCH` and no `DELETE`.

```ts
import { createSinkModule } from "@procedures/sink/module";

const registry = createRegistry(createSinkModule({ noteHeaders: () => ({ authorization: `Bearer ${token}` }) }));
const { id } = await client.exec(["sink", "addNote"], { timeMs: Date.now(), text: "The cache was cold", tags: ["cache"] });
```

A refusal of a note write gives a `SinkNoteError` with one of these codes:

- `SINK_NOTE_INVALID`: `400`. The sink found problems in the note, and `problems` has them.
- `SINK_NOTE_REFUSED`: `403`. The request hook refused the write, or the sink has no hook.
- `SINK_NOTE_NOT_FOUND`: `404` with a JSON message. The sink has no note with the id.
- `SINK_NOTES_FULL`: `409`. The sink has its most notes.
- `SINK_NOTE_FAILED`: another status. A status from `500` is `retryable`.
- `SINK_TOO_OLD`: a `404` with no JSON message, or a `404` to an add. The error is a `SinkNoteTooOldError` with `needs` and `steps`.

`sink.chartEvents` and the note procedures are not MCP tools of `@procedures/bundle-mcp`.

## The coverage, the series and the exemplars

- `sink.coverage` takes the window and `keys`: the attribute keys of the measure, at most 20. The key `trace_id` is the trace id of a record. The default is the common context keys and `trace_id`. `coverage` has one row for each service and signal. A row has the count of its `records`, and the `count` and the `share` of each key.
- `sink.coverageFloors` gives the gate of the sink. A floor is the least share of the records that must carry a key. `last` is the newest check, or null before the first check. A gate fails when `last.breaks` or `last.overruns` is not empty.
- `sink.cardinality` takes the window. `metrics` has the count of the `series` and the `points` of each metric of each service.
- `sink.exemplars` takes the input of `sink.promql`. An exemplar of a histogram is on the bucket series of its value. The `spanId` can be null.

The floors and the series need otel-sink 0.6.0. The exemplars need 0.5.0, and the coverage needs 0.4.11.

## The retire of a service

A service that a person stops on purpose gives no more traces, so the checks of the shape report a loss. `sink.retireService` tells the sink that the stop is good. It takes the `service` and a `reason` of at most 1000 characters. It sends `POST /api/trace-shape/retired` through `writeFetch`, and gives the record with the time of the sink. A later span brings the service back.

Its effects are `writes: ["network"]`, `idempotent: false` and `destructive: false`. A second call adds a second record. `sink.retiredServices` gives the records. A `404` gives `SINK_TOO_OLD`: these routes come with otel-sink 0.5.0.

The procedures of these two sections are not MCP tools of `@procedures/bundle-mcp`.

## Common fields

Each procedure also takes `baseUrl` (the default is `http://127.0.0.1:4328`) and `timeoutMs` (the default is 10000).

## Example

```ts
const { services } = await client.exec(["sink", "services"], { limit: 10 });
const { spans, logs } = await client.exec(["sink", "trace"], { id: "0af7651916cd43dd8448eb211c80319c" });
```

From the command line:

```bash
mark sink slowest --limit 5 --service web
mark sink trace 0af7651916cd43dd8448eb211c80319c
mark sink events 'alerts.uptime.*' --distinct alerts.window
```

## A pure builder and a pure reader

The HTTP call has two pure parts, and the fetch is a parameter:

- `sinkRequest(query, baseUrl)` gives the URL and the headers of a query. Before any call, it refuses a bad trace id, window, name, key, severity, text, duration, status, signal, query, step, time, coverage key or base URL. The error is a `SinkInputError`.
- `readSinkAnswer(route, status, text)` gives the typed body of an answer. A `400` with problems gives a `SinkQueryError`. Another status, a body that is not JSON, or a body of an unknown shape gives a `SinkAnswerError`.

```ts
import { readSinkAnswer, sinkRequest } from "@procedures/sink";

const request = sinkRequest({ route: "slowest", window: { limit: 5 } });
const answer = await fetch(request.url, { headers: request.headers });
const { spans } = readSinkAnswer("slowest", answer.status, await answer.text());
```

## The host policy

The request goes through `createHostFetch()` of `@procedures/http`. The default `fetch` lets a request go only to `127.0.0.1:4328`, `localhost:4328` and `[::1]:4328`, and to no public host. So a `baseUrl` cannot send a request to another server. The policy refuses it with the error `FORBIDDEN` and the reason `host-not-allowed`.

A host with a sink on another address gives its own `fetch`:

```ts
import { createHostFetch } from "@procedures/http";
import { createSinkModule } from "@procedures/sink/module";

const registry = createRegistry(createSinkModule({ fetch: createHostFetch({ allow: ["10.0.0.5:4328"], publicHosts: false, requestSpans: false }) }));
```

The procedures make the client span of each request. `requestSpans: false` stops the second span of `createHostFetch()`, so each request counts one time.

## Telemetry

Each request to the sink is one client span `{method} {url.template}`, for example `POST /api/annotations`. The span is a child of the span of the procedure. It has the attributes `http.request.method`, `url.template`, `server.address`, `server.port` and `http.response.status_code`. A status from `400` or a failed request sets `error.type` and the status `ERROR`.

Each request also gives one value of the histogram `http.client.request.duration`, in seconds, with the same attributes.

A failed request gives one log record of severity `WARN` with the body `A request to the sink failed`. It has the attributes of the span and the trace link of the span. A good request and a request that the caller cancels give no record. The record goes to the logger provider that the program registers.

The span, the metric and the log record hold no value of the input and no query string.

The request carries the trace context of the span. It also carries the context keys that `@mark1russell7/otel-ts` sends only to an internal service. Thus the spans of the sink join the trace of the caller.

## Errors

- A sink that does not answer gives an error that names the base URL and the time limit.
- The sink refuses a bad query with `400` and its problems. The procedure gives a `SinkQueryError` with `problems`. For a LogQL, PromQL or TraceQL query with an error, `position` is the index of the problem in the query, from 0.
- Each error of the reader has its `route`.

### A sink that is too old

`SINK_ROUTE_SINCE` gives the first sink version of each query route, from the release tags of the sink. For example, `/api/profiles` and `/api/flame` need `0.4.12`, and `/api/coverage` needs `0.4.11`.

- A `404` for a route that came after the first sink version gives a `SinkTooOldError`. It is a subclass of `SinkAnswerError`, and its name stays `SinkAnswerError`.
- Its code is `SINK_TOO_OLD` on each face of the procedure. It has the `route`, the `path`, the version that the route `needs` and the upgrade `steps`.
- Its message tells the version and the steps in plain words. A retry gives the same answer, so `retryable` is `false`.
- A `404` for a route of the first sink version gives a `SinkAnswerError`. Each sink has that route, so the server is not a sink.
- `isSinkTooOld(error)` finds the code also in a copy of the error from another face.

```text
The sink is older than version 0.4.12, the first version with the route GET /api/profiles. To upgrade the sink, run "npm install --global @mark1russell7/otel-sink", then "otel-sink service restart --env-file <the env file of the sink>".
```

### The error record

`sinkErrorRecord(error)` gives the error record of `@mark1russell7/otel-ts/error`. A view, a copy, a report and a log line use this one record.

- The record has the trace and the context keys of the active context, or of the option `from`.
- Its procedure is `sink.<route>` when the error has a route, and `sink.<write>` for a `SinkNoteError`.
- Its attributes are the facts of `sinkErrorAttributes(error)`: `sink.route`, `url.path`, `http.response.status_code`, and `sink.version.needed` for `SINK_TOO_OLD`.
- A `SinkNoteError` gives `sink.write`, `http.request.method`, `url.template`, `http.response.status_code` and `sink.error.code`.
- Another face of a procedure sends only the code and the message of an error. Thus make the record in the process of the procedure, or give the facts in `attributes`.

```ts
import { readSinkAnswer, sinkErrorRecord, sinkRequest } from "@procedures/sink";

const request = sinkRequest({ route: "profiles" });
const answer = await fetch(request.url, { headers: request.headers });
try {
  const { profiles } = readSinkAnswer("profiles", answer.status, await answer.text());
} catch (error) {
  showError(sinkErrorRecord(error));
}
```
