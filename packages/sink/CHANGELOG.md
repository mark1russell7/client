# @procedures/sink

## 0.77.1

### Patch Changes

- 8820a26: A point in the answer of `sink.points` has the new optional field `resource`: the attributes of its resource, for example `host.name`.
  
  The sink sends this field, but the schema of the answer dropped it. With the field, a caller tells apart the points of two computers with the same service. The field is null for a point that an old sink stored. An older sink gives no such field.
- 5c41889: Each route of the sink now has a procedure or a written reason for none, and a failed request leaves a log record.
  
  - The new procedure `sink.flameSpans` gives the spans of one function of the flame graph. It reads `GET /api/flame/spans` of `@mark1russell7/otel-sink` 0.6.0. It is not an MCP tool of `@procedures/bundle-mcp`.
  - A failed request to the sink gives one log record of severity WARN, with the trace link of its span. The record has the method, the path template, the host, the port, the status and the error type. It holds no value of the input.
  - A test compares the routes of `@mark1russell7/otel-sink` with the procedures. It fails for a route with no procedure and no reason.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [68695ef]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/http@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/http@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/http@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/http@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/http@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/http@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/http@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/http@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/http@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/http@0.75.1

## 0.75.0

### Patch Changes

- 7dae95b: Two procedures write the silences of the alerts of the sink. `sink.addSilence` sends `POST /api/alerts/silences`, and `sink.endSilence` sends `DELETE /api/alerts/silences/{id}`. The host gives the headers of the request hook of the sink with the option `silenceHeaders`. A refusal gives a `SinkSilenceError` with a code. A sink older than otel-sink 0.6.0 gives `SINK_TOO_OLD`. The two procedures are not MCP tools.
  
  A correction: `SINK_ROUTE_SINCE` gave `0.5.1` for `/api/coverage/floors` and `/api/cardinality`. The sink has no release 0.5.1. The first release with these routes is `0.6.0`.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- 7dae95b: The procedure `sink.stitchedTrace` reads `GET /api/trace/stitched` of the sink: one trace with each trace that continues its work, and the junctions between them. It takes `id` and `hidden`. `hidden` is the access rule of the caller: the answer has no span and no log record of these services. It is not an MCP tool. A sink older than otel-sink 0.6.0 gives a `SinkTooOldError`.
  
  `sink.events` takes `order`, an attribute key. The events with the largest numbers of the key come first, each with its number in `rank`. An older sink gives no `rank`. The rows of `sink.services` have `lastMs` and `newestMs` when the sink gives them.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- a631fca: The new procedure `sink.traceShape` reads `GET /api/trace-shape` of the sink: the shape of the traces of each service in a window. It takes `since`, `until`, `limit` and `service`, as the other window routes. A sink older than otel-sink 0.4.14 gives `SINK_TOO_OLD`. The procedure reads only, and it is not an MCP tool of `@procedures/bundle-mcp` yet.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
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
  - @procedures/http@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/http@0.74.1

## 0.74.0

### Patch Changes

- 333fc00: New procedures for the events of the time charts of the OTLP sink (otel-sink 0.4.21 and later).
  
  - `sink.chartEvents` reads `GET /api/chart-events`: the event records of the logs and the notes of persons in a window, with the count of each kind. It takes `names`, `notes`, `tags` and `matchAny`.
  - `sink.addNote`, `sink.changeNote` and `sink.deleteNote` write a note through `POST /api/annotations`, `PATCH /api/annotations/{id}` and `DELETE /api/annotations/{id}`.
  - The new option `writeFetch` sends the note writes. Its default is `defaultSinkWriteFetch()`, with the loopback hosts of the sink. The new option `noteHeaders` gives the headers for the request hook of the sink.
  - A refused note write gives a `SinkNoteError` with a code. A sink with no note route gives `SINK_TOO_OLD`, with the version that the route needs.
  - Each request to the sink is now a client span `{method} {url.template}` and one value of `http.client.request.duration`. The request carries the trace context.
  - `@procedures/bundle-mcp` keeps the four new procedures out of the MCP tools.
  - `@opentelemetry/api` is now a dependency of `@procedures/sink`.
  
  A patch, as the rule for 0.x gives for a new feature.
- 6d09833: New procedures for the coverage of the context keys, the series, the exemplars and the retired services of the OTLP sink.
  
  - `sink.coverage` reads `GET /api/coverage`: how many records of each service and signal carry each attribute key. `sink.coverageFloors` reads `GET /api/coverage/floors`: the floors, the budgets of the series and the newest check.
  - `sink.cardinality` reads `GET /api/cardinality`: the count of the series and the points of each metric.
  - `sink.exemplars` reads `GET /api/exemplars`: the exemplars of the series that a PromQL query reads.
  - `sink.retiredServices` reads `GET /api/trace-shape/retired`, and `sink.retireService` adds a record with `POST` on the same path.
  - A fix: `SINK_ROUTE_SINCE` and `CHART_EVENTS_SINK_VERSION` gave `0.4.21` for the alerts, the service graph, the events of the charts and the notes. The release tags show that otel-sink `0.5.0` is the first version with these routes. Thus `SINK_TOO_OLD` now names a version that has the route.
  - A fix: a write that passes its time limit now gives "no answer in <limit> ms" and the error type `timeout`, as a read does. Before, it gave `request_failed`.
  - `@procedures/bundle-mcp` keeps the six new procedures out of the MCP tools.
  
  A patch, as the rule for 0.x gives for a new feature and a fix.
- 92e9dd3: Two new procedures read each record of a window, one page at a time: `sink.logsPage` (`GET /api/logs/page`) and `sink.tracesPage` (`GET /api/traces/page`).
  
  - Each answer has the records, `total` (the count of all the matches) and `next` (the cursor of the next page, or null).
  - The input is the input of `sink.logs` or `sink.traces`, and `cursor`. The request builder refuses a bad cursor before the request.
  - They need otel-sink 0.4.20. An older sink gives `SINK_TOO_OLD`.
  - The two procedures read only. They are in the registry, but they are not MCP tools of `@procedures/bundle-mcp`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: Three new procedures read the routes of otel-sink 0.4.21: `sink.alerts` (`GET /api/alerts`), `sink.serviceGraph` (`GET /api/service-graph`) and `sink.chartEvents` (`GET /api/chart-events`).
  
  - The request builder examines the rules of the sink before a request: a service graph window of at most 24 hours, at most 32 names and 16 tags, and no comma in a name or a tag.
  - A sink older than 0.4.21 answers with a `404`, and each procedure gives `SINK_TOO_OLD`.
  - The three procedures read only. They are in the registry, but they are not MCP tools of `@procedures/bundle-mcp` yet.
  - New tests: the telemetry of each procedure with `captureTelemetry`, property tests of the request builder with seeds from `rigor-generators`, and fault tests of the client with the plans of `rigor-chaos` through `rigor-proxy`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 4395c07: The procedure `sink.traceql` sends a TraceQL query to `GET /api/traceql` of the sink. It takes the window, `query`, `spans` and `hidden`. `hidden` is the access rule of the caller: the query does not see the spans of these services. A sink older than otel-sink 0.4.17 gives a `SinkTooOldError`. `sink.traceql` is not an MCP tool.
  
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
  - @procedures/http@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/http@0.73.0

## 0.72.0

### Patch Changes

- 1452934: A route of a sink that is too old gives a plain message with the version that it needs, not a raw `404`.
  
  - `SINK_ROUTE_SINCE` gives the first sink version of each query route, from the release tags of the sink. For example, `/api/profiles` and `/api/flame` need `0.4.12`.
  - On a `404` for a route that came after the first sink version, `readSinkAnswer` throws a `SinkTooOldError`. Its code is `SINK_TOO_OLD` on each face. It has the route, the path, the version that the route needs and the upgrade steps (`SINK_UPGRADE_STEPS`).
  - A `404` for a route of the first sink version tells that the server is not a sink.
  - `sinkErrorRecord(error)` gives the error record of `@mark1russell7/otel-ts/error`, with the trace, the procedure and the facts of the sink. `isSinkTooOld(error)` finds the code also in a copy of the error from another face.
  - `SinkTooOldError` is a subclass of `SinkAnswerError`, and its name stays `SinkAnswerError`. Thus a check of the class or of the name works as before.
  - Each error of the reader has its `route`.
  - The package has a new dependency: `@mark1russell7/otel-ts`.
  
  A patch, as the rule for 0.x gives for a new feature.
- dd5ca2e: A new procedure: `sink.traceShapeRatchet` reads the route `GET /api/trace-shape/ratchet` of the OTLP sink (otel-sink 0.4.16 and later).
  
  - The sink checks the shape of the traces each day. The procedure gives the count of the checks, the time of the newest check, the ratchet of each measure of each service, and the losses.
  - The reader also takes the silence fields of a newer sink: `silentRuns`, `longestGap` and `quiet`. A verdict of an older sink has no silence fields.
  - A sink older than 0.4.16 answers `404`, and the procedure throws `SINK_TOO_OLD` with the upgrade steps.
  - `@procedures/bundle-mcp` keeps `sink.traceShapeRatchet` out of the MCP tools, as `sink.flame`. A separate change can add it to the pins of the tool list.
  
  A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
  - @procedures/http@0.72.0

## 0.71.5

### Patch Changes

- 89e7385: The new procedures `sink.profiles` and `sink.flame` read the routes `GET /api/profiles` and `GET /api/flame` of the OTLP sink. `sink.profiles` gives the profiles of a window, the newest first. `sink.flame` gives the flame graph of their samples, for an optional `type` and `unit` of the values. `sinkRequest` refuses an empty or long type or unit before the request.
  
  The bundle `@procedures/bundle-mcp` keeps the two procedures out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.71.5
  - @procedures/http@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/http@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/http@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/http@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/http@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/http@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/http@0.70.11

## 0.70.10

### Patch Changes

- 6bd9498: The new procedure `sink.promql` reads the route `GET /api/promql` of the OTLP sink. It takes a window, a PromQL `query`, an optional `step` in milliseconds and an optional `time`. Without `time`, the answer has the series of a range query. With `time`, each series has one point at that time. `sinkRequest` refuses an empty or long query, a bad step and a bad time before the request.
  
  A `SinkQueryError` also has the `position` of a PromQL problem. The bundle `@procedures/bundle-mcp` keeps `sink.promql` out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.10
  - @procedures/http@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/http@0.70.9

## 0.70.8

### Patch Changes

- 4144f49: The new procedure `sink.logql` reads the route `GET /api/logql` of the OTLP sink. It takes a window, a LogQL `query` and an optional `step` in milliseconds. It gives the records of a log query, or the series of a metric query. `sinkRequest` refuses an empty or long query and a bad step before the request.
  
  A `SinkQueryError` also has the `position` of a LogQL problem. The MCP server of the dev tools gives `sink.logql` as a read-only tool. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.8
  - @procedures/http@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/http@0.70.7

## 0.70.6

### Patch Changes

- 7fe94aa: The procedures `sink.traces` and `sink.names` read the routes `GET /api/traces` and `GET /api/names` of the sink. The procedure `sink.logs` takes `text`: only the records whose body contains the text. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.6
  - @procedures/http@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/http@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/http@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/http@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/http@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/http@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/http@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/http@0.69.10

## 0.69.9

### Patch Changes

- 55a2a7e: Six new procedures read the other query routes of the sink: `sink.events`, `sink.points`, `sink.logs`, `sink.slo`, `sink.metrics` and `sink.links`. The window takes an optional `until`. A log record keeps its `eventName`. Thus the procedures cover each query route of the sink.
- @procedures/client@0.69.9
  - @procedures/http@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/http@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/http@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/http@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/http@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/http@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [2db33f1]
  - @procedures/http@0.69.3
  - @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/http@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/http@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/http@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/http@0.68.19

## 0.68.18

### Patch Changes

- 9323692: The new package @procedures/sink gives the HTTP queries of the OTLP sink as five procedures: sink.slowest, sink.errors, sink.services, sink.trace and sink.stats. Each one reads the network and changes nothing.
  
  bundle-mcp adds the namespace sink to the tools of the MCP server, and mcp-dev-tools records the five tools in its snapshots.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The change adds tools and removes nothing.
- @procedures/client@0.68.18
  - @procedures/http@0.68.18
