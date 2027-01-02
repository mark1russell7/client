# @procedures/bundle-mcp

## 0.77.2

### Patch Changes

- 7ba2059: `@procedures/json` repairs small faults in paths, patches, merges, YAML and CSV, and has the new procedure `json.mergeThreeWay`.
  
  New:
  
  - The procedure `json.mergeThreeWay` joins two changes of one value and gives each conflict as data. `@procedures/bundle-mcp` keeps it out of the MCP tools.
  - `json.query` has the option `matchValues`. With `false`, each match has only its pointer.
  - `parsePointer` and `parsePath` have the option `prototypeKeys: "read"`. `json.query` uses it, so it accepts each pointer that it gives.
  - The parameters of the functions have the read-only type `JsonInput`, so a caller needs no cast.
  
  Changes of behavior:
  
  - `diffJson`, `mergePatch`, `applyPatch` and `stringifyYaml` refuse a value that is not JSON, with the code `NOT_JSON`.
  - `assertJson` accepts an object that is at two places of a value. It refuses an object that is in itself, and a value whose shared parts have more than 1,000,000 values in a copy.
  - `json.diff` gives the shortest list of changes of an array, up to a limit of work.
  - The work of `json.diff`, `json.merge` and `mergeThreeWay` no longer grows with the square of the depth.
  - `mergeThreeWay` keeps the order of the keys of `ours`. The new keys of `theirs` come after them.
  - In a path, the `$` of `$ref` or `$defs.a` is a part of the name. A quoted key has the escapes of RFC 9535, and another escape is an error.
  - The matches of `..` have each location one time.
  - `parseYaml` with `all: true` gives no null for an end marker with no document before it, and a text with one document and such a marker is not an error. The error of a second document names the option `all`.
  - `stringifyYaml` refuses a bad `indent` or `lineWidth` with the code `INVALID_YAML`.
  - `stringifyCsv` refuses the rows that `parseCsv` does not give again. These are a row with no field, a row with more fields than names, and an equal name two times.
  - `formulaSafe` also guards a formula after a separator in the text, and the full-width forms of the signs.
  
  The documents name RFC 7396 for the JSON merge patch. It replaces RFC 7386. In `@procedures/client`, `@procedures/collections` and `@procedures/mcp-dev-tools`, only this text and the description of an input change.
  
  MINOR of `@procedures/json`: before 1.0.0, a breaking change raises MINOR, and some functions refuse an input that they accepted before. PATCH of the others: no export changes.
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [7ba2059]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/cue@0.77.4
  - @procedures/lib@0.77.5
  - @procedures/procedure@0.77.1
  - @procedures/json@0.78.0
  - @procedures/client@0.77.7
  - @procedures/mongo@0.77.2
  - @procedures/docker@0.77.2
  - @procedures/pnpm@0.77.3
  - @procedures/vitest@0.77.3

## 0.77.1

### Patch Changes

- 5f589d1: `@procedures/sqlite` has the worker of checkpoints of `@mark1russell7/sqlite` as procedures.
  
  - `sqlite.startCheckpointWorker` starts a thread that copies the WAL files of databases into their files, and gives its handle. `handle.close` and the end of the handle scope stop the thread.
  - `sqlite.checkpointWorker.pause`, `.resume`, `.round` and `.startLog` take the handle. A round gives the outcome of each file.
  - Each pause, each round and each log start gives a span below the span of the call, a duration metric and a log record. Each file of a round has a span below the span of the round, with the times of the thread.
  - A file that is behind, a slow checkpoint, a fault and a thread that ends with no stop give log records. The signals have the name of a file, with no folder.
  - The start and each resume give a span, a duration metric and an ERROR record for a failure.
  - The MCP server of `@procedures/bundle-mcp` does not show the five procedures as tools, because an agent has no use for a thread of checkpoints.
- fbcc6f5: New versions of the home packages give new procedures: the due, the first and the last fire time of a schedule (`algebra.cron.dueFire`, `firstFire`, `lastFire`), the cycles of a directed graph (`collections.graph.directedCycles`, `cycleThrough`), the unique keys of a list (`collections.uniqueKeys`), and the facts, the check and the copy of the databases of a folder (`sqlite.databaseFacts`, `checkDatabases`, `copyDatabases`, `databaseNames`). The four sqlite procedures are not tools of the MCP server yet. The charts of `@procedures/pages` accept the field kind `json` and the field role `content` of splay.
- 5c41889: Each route of the sink now has a procedure or a written reason for none, and a failed request leaves a log record.
  
  - The new procedure `sink.flameSpans` gives the spans of one function of the flame graph. It reads `GET /api/flame/spans` of `@mark1russell7/otel-sink` 0.6.0. It is not an MCP tool of `@procedures/bundle-mcp`.
  - A failed request to the sink gives one log record of severity WARN, with the trace link of its span. The record has the method, the path template, the host, the port, the status and the error type. It holds no value of the input.
  - A test compares the routes of `@mark1russell7/otel-sink` with the procedures. It fails for a route with no procedure and no reason.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies [2bae9b2]
- Updated dependencies [5f589d1]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [fbcc6f5]
- Updated dependencies [739d537]
- Updated dependencies [7137c36]
- Updated dependencies [8820a26]
- Updated dependencies [8820a26]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
- Updated dependencies [5c41889]
- Updated dependencies [0626009]
  - @procedures/client@0.77.1
  - @procedures/sqlite@0.77.1
  - @procedures/dag@0.77.1
  - @procedures/lib@0.77.1
  - @procedures/sink@0.77.1
  - @procedures/vitest@0.77.1
  - @procedures/pnpm@0.77.1
  - @procedures/mongo@0.77.1
  - @procedures/workflow@0.77.1

## 0.77.0

### Patch Changes

- @procedures/cue@0.77.0
  - @procedures/docker@0.77.0
  - @procedures/lib@0.77.0
  - @procedures/pnpm@0.77.0
  - @procedures/vitest@0.77.0
  - @procedures/client@0.77.0
  - @procedures/dag@0.77.0
  - @procedures/mongo@0.77.0
  - @procedures/procedure@0.77.0
  - @procedures/sqlite@0.77.0
  - @procedures/compiler@0.77.0
  - @procedures/json@0.77.0
  - @procedures/sink@0.77.0
  - @procedures/workflow@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/cue@0.76.6
  - @procedures/dag@0.76.6
  - @procedures/docker@0.76.6
  - @procedures/lib@0.76.6
  - @procedures/mongo@0.76.6
  - @procedures/pnpm@0.76.6
  - @procedures/procedure@0.76.6
  - @procedures/sqlite@0.76.6
  - @procedures/vitest@0.76.6
  - @procedures/compiler@0.76.6
  - @procedures/json@0.76.6
  - @procedures/sink@0.76.6
  - @procedures/workflow@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/cue@0.76.5
  - @procedures/dag@0.76.5
  - @procedures/docker@0.76.5
  - @procedures/json@0.76.5
  - @procedures/lib@0.76.5
  - @procedures/mongo@0.76.5
  - @procedures/pnpm@0.76.5
  - @procedures/procedure@0.76.5
  - @procedures/sink@0.76.5
  - @procedures/sqlite@0.76.5
  - @procedures/vitest@0.76.5
  - @procedures/workflow@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/cue@0.76.4
  - @procedures/docker@0.76.4
  - @procedures/lib@0.76.4
  - @procedures/pnpm@0.76.4
  - @procedures/vitest@0.76.4
  - @procedures/dag@0.76.4
  - @procedures/mongo@0.76.4
  - @procedures/procedure@0.76.4
  - @procedures/sqlite@0.76.4
  - @procedures/compiler@0.76.4
  - @procedures/json@0.76.4
  - @procedures/sink@0.76.4
  - @procedures/workflow@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/cue@0.76.3
  - @procedures/dag@0.76.3
  - @procedures/docker@0.76.3
  - @procedures/lib@0.76.3
  - @procedures/mongo@0.76.3
  - @procedures/pnpm@0.76.3
  - @procedures/procedure@0.76.3
  - @procedures/sqlite@0.76.3
  - @procedures/vitest@0.76.3
  - @procedures/compiler@0.76.3
  - @procedures/json@0.76.3
  - @procedures/sink@0.76.3
  - @procedures/workflow@0.76.3

## 0.76.2

### Patch Changes

- 473c168: The dev-tools server gives 14 more `cue` procedures as tools, 154 tools in total. The newer cue library describes each field of these functions, and the rule of the bundle makes such a procedure a tool. The new tools write nothing. No older tool changes.
- 473c168: More wraps have procedures for more entries of their libraries. No older procedure changes.
  
  - `geo.shapefile.*` (8 procedures): read the records of a `.shp` file and the attributes of a `.dbf` file from their bytes.
  - `files.archive.*` (4 procedures): list, read and write a ZIP archive in memory, and the CRC-32 of bytes.
  - `conventions.permissions.*` and `conventions.workspace.*` (8 procedures): the permissions that a caller workflow does not grant, and the folders with a report of their API.
  - `quantity.schema.*` (3 procedures): the JSON Schema of a unit, of an amount and of an amount with no limit.
  - `bench.*` (27 procedures): the entries `/bandwidth`, `/code-stamp`, `/compute`, `/fresh` and `/stamp-gate`. They load at their first call.
  - `sitePages.*` (40 procedures): the entries `/chrome`, `/config`, `/explorer`, `/offline`, `/react` and `/vite`. They load at their first call.
  - `sqlite.tableSpecs.*` (6 procedures): the checks, the text and the SQL of tables as data. They are not tools of the MCP server.
  - `sqlite.warning.isSqliteWarning`: the test of the experimental warning of `node:sqlite`. It is not a tool of the MCP server.
- Updated dependencies [473c168]
- Updated dependencies [473c168]
  - @procedures/cue@0.76.2
  - @procedures/sqlite@0.76.2
  - @procedures/client@0.76.2
  - @procedures/dag@0.76.2
  - @procedures/docker@0.76.2
  - @procedures/lib@0.76.2
  - @procedures/mongo@0.76.2
  - @procedures/pnpm@0.76.2
  - @procedures/procedure@0.76.2
  - @procedures/vitest@0.76.2
  - @procedures/compiler@0.76.2
  - @procedures/json@0.76.2
  - @procedures/sink@0.76.2
  - @procedures/workflow@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/cue@0.76.1
  - @procedures/dag@0.76.1
  - @procedures/docker@0.76.1
  - @procedures/lib@0.76.1
  - @procedures/mongo@0.76.1
  - @procedures/pnpm@0.76.1
  - @procedures/procedure@0.76.1
  - @procedures/sqlite@0.76.1
  - @procedures/vitest@0.76.1
  - @procedures/compiler@0.76.1
  - @procedures/json@0.76.1
  - @procedures/sink@0.76.1
  - @procedures/workflow@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
- Updated dependencies [410ed5c]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0
  - @procedures/dag@0.76.0
  - @procedures/lib@0.76.0
  - @procedures/mongo@0.76.0
  - @procedures/procedure@0.76.0
  - @procedures/sqlite@0.76.0
  - @procedures/cue@0.76.0
  - @procedures/docker@0.76.0
  - @procedures/pnpm@0.76.0
  - @procedures/vitest@0.76.0
  - @procedures/json@0.76.0
  - @procedures/sink@0.76.0
  - @procedures/workflow@0.76.0

## 0.75.1

### Patch Changes

- @procedures/cue@0.75.1
  - @procedures/docker@0.75.1
  - @procedures/lib@0.75.1
  - @procedures/pnpm@0.75.1
  - @procedures/procedure@0.75.1
  - @procedures/sqlite@0.75.1
  - @procedures/client@0.75.1
  - @procedures/dag@0.75.1
  - @procedures/mongo@0.75.1
  - @procedures/vitest@0.75.1
  - @procedures/compiler@0.75.1
  - @procedures/json@0.75.1
  - @procedures/sink@0.75.1
  - @procedures/workflow@0.75.1

## 0.75.0

### Patch Changes

- a631fca: `MongoDocumentStorage` has `moveToPartitionSequence()`, and the package has the procedure `mongo.collections.moveSequence`. With all processes stopped, they move a live collection from one counter to a counter for each partition. A reader from before the move gets a full result, and a process that still uses one counter gets a clear error.
- 7dae95b: Two procedures write the silences of the alerts of the sink. `sink.addSilence` sends `POST /api/alerts/silences`, and `sink.endSilence` sends `DELETE /api/alerts/silences/{id}`. The host gives the headers of the request hook of the sink with the option `silenceHeaders`. A refusal gives a `SinkSilenceError` with a code. A sink older than otel-sink 0.6.0 gives `SINK_TOO_OLD`. The two procedures are not MCP tools.
  
  A correction: `SINK_ROUTE_SINCE` gave `0.5.1` for `/api/coverage/floors` and `/api/cardinality`. The sink has no release 0.5.1. The first release with these routes is `0.6.0`.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- 7dae95b: The procedure `sink.stitchedTrace` reads `GET /api/trace/stitched` of the sink: one trace with each trace that continues its work, and the junctions between them. It takes `id` and `hidden`. `hidden` is the access rule of the caller: the answer has no span and no log record of these services. It is not an MCP tool. A sink older than otel-sink 0.6.0 gives a `SinkTooOldError`.
  
  `sink.events` takes `order`, an attribute key. The events with the largest numbers of the key come first, each with its number in `rank`. An older sink gives no `rank`. The rows of `sink.services` have `lastMs` and `newestMs` when the sink gives them.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- a631fca: The new procedure `sink.traceShape` reads `GET /api/trace-shape` of the sink: the shape of the traces of each service in a window. It takes `since`, `until`, `limit` and `service`, as the other window routes. A sink older than otel-sink 0.4.14 gives `SINK_TOO_OLD`. The procedure reads only, and it is not an MCP tool of `@procedures/bundle-mcp` yet.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- a631fca: The SQLite procedures and `SqliteStorage` use `@mark1russell7/sqlite` 0.10.1, and each statement has a span.
  
  - Each database opens with the trace of `@mark1russell7/sqlite/otel`. Each statement and each transaction has a CLIENT span under the active span. The span has the file name as `db.namespace`, or `memory`. It has no folder, no SQL text and no value.
  - The new procedures are `sqlite.checkIntegrityInBackground`, `sqlite.hasNoopCheckpoint`, `sqlite.setAutocheckpoint` and `sqlite.statementFacts`. They are not MCP tools of `@procedures/bundle-mcp` yet.
  - `sqlite.checkIntegrityInBackground` reads a file only in the root of a host with a root.
  - `sqlite.checkpoint` takes the mode `NOOP`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No released export goes or changes its type.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [f9aa608]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0
  - @procedures/mongo@0.75.0
  - @procedures/lib@0.75.0
  - @procedures/sink@0.75.0
  - @procedures/sqlite@0.75.0
  - @procedures/json@0.75.0
  - @procedures/cue@0.75.0
  - @procedures/dag@0.75.0
  - @procedures/docker@0.75.0
  - @procedures/pnpm@0.75.0
  - @procedures/procedure@0.75.0
  - @procedures/vitest@0.75.0
  - @procedures/workflow@0.75.0

## 0.74.1

### Patch Changes

- @procedures/cue@0.74.1
  - @procedures/docker@0.74.1
  - @procedures/lib@0.74.1
  - @procedures/pnpm@0.74.1
  - @procedures/vitest@0.74.1
  - @procedures/client@0.74.1
  - @procedures/dag@0.74.1
  - @procedures/mongo@0.74.1
  - @procedures/procedure@0.74.1
  - @procedures/sqlite@0.74.1
  - @procedures/compiler@0.74.1
  - @procedures/json@0.74.1
  - @procedures/sink@0.74.1
  - @procedures/workflow@0.74.1

## 0.74.0

### Patch Changes

- 333fc00: A generated procedure becomes an MCP tool when each field of its input, and each field of an object output, has a description. The model reads these descriptions to call a tool.
  
  - `@procedures/compiler` has two new functions. `fieldsWithoutText(manifest, procedure)` gives the fields of a procedure of an exports manifest with no description. `proceduresWithoutText(manifest)` gives the keys of the procedures with such a field.
  - `@procedures/bundle-assistant` gives 28 generated procedures of `geo` as new tools: the procedures with a description for each field, for example `geo.areaSquareMeters`, `geo.sunPosition` and `geo.viewshed`. Each one is pure. The other generated procedures of `geo` stay out of the tools until the home gives the text of their fields. `geo.distanceKm` stays a tool.
  - `@procedures/bundle-mcp` keeps the generated procedures of `@mark1russell7/cue` out of the tools by the same rule. The tools do not change, because the home gives no text for the fields yet.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The compiler has two new exports, and the assistant bundle has new tools. No tool goes away, and no schema changes.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- 333fc00: The dev-tools server refuses a global pnpm change, and a new bundle serves only the pnpm tools.
  
  - `mcp-dev-tools` refuses each call of a `pnpm` procedure with `global: true`, for example `pnpm.add` and `pnpm.remove`. The error has the code `FORBIDDEN`, and the command does not start. The refusal holds inside a program of `client.chain` too. A call with no `global` option works as before.
  - `bundle-mcp` has the new entry `@procedures/bundle-mcp/pnpm`. Its `mcpNamespaces` is `["pnpm"]`, and its `mcpExclude` is the `pnpm.*` list of the full bundle. Set `MCP_BUNDLES=@procedures/bundle-mcp/pnpm` to serve only the six pnpm tools. At start, the host holds approximately 114 MB of resident memory, against approximately 205 MB for the full bundle.
  - The exclusions of `pnpm.*` are in `pnpm-exclude.ts`, shared by the two bundles.
  
  A patch: the rule of decision D13 gives a PATCH to an additive change, and the new entry and the refusal do not change a tool of the full bundle.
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
- 0050a3b: The MCP server of the dev tools gives `sink.promql` as a read-only tool. It queries the metric points of the OTLP sink with PromQL. A patch, as the rule for 0.x gives for a new feature.
- 333fc00: Three new procedures read the routes of otel-sink 0.4.21: `sink.alerts` (`GET /api/alerts`), `sink.serviceGraph` (`GET /api/service-graph`) and `sink.chartEvents` (`GET /api/chart-events`).
  
  - The request builder examines the rules of the sink before a request: a service graph window of at most 24 hours, at most 32 names and 16 tags, and no comma in a name or a tag.
  - A sink older than 0.4.21 answers with a `404`, and each procedure gives `SINK_TOO_OLD`.
  - The three procedures read only. They are in the registry, but they are not MCP tools of `@procedures/bundle-mcp` yet.
  - New tests: the telemetry of each procedure with `captureTelemetry`, property tests of the request builder with seeds from `rigor-generators`, and fault tests of the client with the plans of `rigor-chaos` through `rigor-proxy`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 4395c07: The procedure `sink.traceql` sends a TraceQL query to `GET /api/traceql` of the sink. It takes the window, `query`, `spans` and `hidden`. `hidden` is the access rule of the caller: the query does not see the spans of these services. A sink older than otel-sink 0.4.17 gives a `SinkTooOldError`. `sink.traceql` is not an MCP tool.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- f6887c1: The operations of the workflow builder are tools of the dev-tools MCP server.
  
  - `bundle-mcp` adds the module of `@procedures/workflow`, and `workflow` joins `mcpNamespaces`. The server gets these tools: `workflow.create`, one tool for each operation of the table `OPERATIONS`, and `workflow.check`.
  - Each workflow tool is read only: it gives a new document and stores nothing. Its catalog is the tool list of the call.
  - `@procedures/workflow` gives each input field a description. The new export `FIELD_DESCRIPTIONS` holds the texts for the fields of the core table.
  - The new parity test of `mcp-dev-tools` fails when an operation of the builder has no procedure, no tool or no pin in the snapshots.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 20898a9: More functions of the libraries are procedures.
  
  - `@procedures/collections`: the functions of a lazy sequence (`map`, `filter`, `flatMap`, `take`, `skip`, `chunk`, `window`, `zip` and the others), `toMap`, `ttlCache`, `lruCache` and `hasCapability`. A sequence gives a list of at most 100,000 items.
  - `@procedures/collections-summary-tree`: `leaves`.
  - `@procedures/cue`: `resolveFeatures`.
  - `@procedures/optional`: `filter` and `tryCatch`. The error of `tryCatch` is a record with no stack.
  - `@procedures/service`: `quotaStep`.
  - `@procedures/sqlite`: `ensureProjection`, `listRecoveries` and `sqliteFault`. A host with a root refuses the first two.
  - `@procedures/text`: `text.lines.textLines`, `text.redact.findSecretShapes`, `text.redact.findSecretShapesInValue` and `text.redact.redactSecretShapes`.
  - `@procedures/bundle-mcp`: the list of the tools does not change. `mcpExclude` names the three new procedures of `@procedures/sqlite`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No export goes or changes its type.
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [dc9420c]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [6d09833]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [333fc00]
- Updated dependencies [6d09833]
- Updated dependencies [92e9dd3]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [f6887c1]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0
  - @procedures/sqlite@0.74.0
  - @procedures/json@0.74.0
  - @procedures/mongo@0.74.0
  - @procedures/dag@0.74.0
  - @procedures/pnpm@0.74.0
  - @procedures/vitest@0.74.0
  - @procedures/docker@0.74.0
  - @procedures/lib@0.74.0
  - @procedures/workflow@0.74.0
  - @procedures/procedure@0.74.0
  - @procedures/sink@0.74.0
  - @procedures/cue@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/cue@0.73.0
  - @procedures/dag@0.73.0
  - @procedures/docker@0.73.0
  - @procedures/lib@0.73.0
  - @procedures/mongo@0.73.0
  - @procedures/pnpm@0.73.0
  - @procedures/procedure@0.73.0
  - @procedures/sqlite@0.73.0
  - @procedures/vitest@0.73.0
  - @procedures/compiler@0.73.0
  - @procedures/json@0.73.0
  - @procedures/sink@0.73.0

## 0.72.0

### Patch Changes

- 5f7729d: The tools of the dev-tools MCP server do not change. The generated procedures of `@procedures/cue` are in `mcpExclude`, from `cueManifest`. The five hand-written cue procedures stay the cue tools, and a new function of `@mark1russell7/cue` is not a tool.
- dd5ca2e: A new procedure: `sink.traceShapeRatchet` reads the route `GET /api/trace-shape/ratchet` of the OTLP sink (otel-sink 0.4.16 and later).
  
  - The sink checks the shape of the traces each day. The procedure gives the count of the checks, the time of the newest check, the ratchet of each measure of each service, and the losses.
  - The reader also takes the silence fields of a newer sink: `silentRuns`, `longestGap` and `quiet`. A verdict of an older sink has no silence fields.
  - A sink older than 0.4.16 answers `404`, and the procedure throws `SINK_TOO_OLD` with the upgrade steps.
  - `@procedures/bundle-mcp` keeps `sink.traceShapeRatchet` out of the MCP tools, as `sink.flame`. A separate change can add it to the pins of the tool list.
  
  A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [6ec35b3]
- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [5f7729d]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
- Updated dependencies [1452934]
- Updated dependencies [dd5ca2e]
  - @procedures/pnpm@0.72.0
  - @procedures/compiler@0.72.0
  - @procedures/sqlite@0.72.0
  - @procedures/cue@0.72.0
  - @procedures/client@0.72.0
  - @procedures/sink@0.72.0
  - @procedures/docker@0.72.0
  - @procedures/lib@0.72.0
  - @procedures/vitest@0.72.0
  - @procedures/dag@0.72.0
  - @procedures/json@0.72.0
  - @procedures/mongo@0.72.0
  - @procedures/procedure@0.72.0

## 0.71.5

### Patch Changes

- 89e7385: The new procedures `sink.profiles` and `sink.flame` read the routes `GET /api/profiles` and `GET /api/flame` of the OTLP sink. `sink.profiles` gives the profiles of a window, the newest first. `sink.flame` gives the flame graph of their samples, for an optional `type` and `unit` of the values. `sinkRequest` refuses an empty or long type or unit before the request.
  
  The bundle `@procedures/bundle-mcp` keeps the two procedures out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [89e7385]
  - @procedures/sink@0.71.5
  - @procedures/client@0.71.5
  - @procedures/cue@0.71.5
  - @procedures/dag@0.71.5
  - @procedures/docker@0.71.5
  - @procedures/lib@0.71.5
  - @procedures/mongo@0.71.5
  - @procedures/pnpm@0.71.5
  - @procedures/procedure@0.71.5
  - @procedures/sqlite@0.71.5
  - @procedures/vitest@0.71.5
  - @procedures/compiler@0.71.5
  - @procedures/json@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/cue@0.71.4
  - @procedures/dag@0.71.4
  - @procedures/docker@0.71.4
  - @procedures/lib@0.71.4
  - @procedures/mongo@0.71.4
  - @procedures/pnpm@0.71.4
  - @procedures/procedure@0.71.4
  - @procedures/sqlite@0.71.4
  - @procedures/vitest@0.71.4
  - @procedures/compiler@0.71.4
  - @procedures/json@0.71.4
  - @procedures/sink@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/cue@0.71.3
  - @procedures/dag@0.71.3
  - @procedures/docker@0.71.3
  - @procedures/lib@0.71.3
  - @procedures/mongo@0.71.3
  - @procedures/pnpm@0.71.3
  - @procedures/procedure@0.71.3
  - @procedures/sqlite@0.71.3
  - @procedures/vitest@0.71.3
  - @procedures/compiler@0.71.3
  - @procedures/json@0.71.3
  - @procedures/sink@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/cue@0.71.2
  - @procedures/dag@0.71.2
  - @procedures/docker@0.71.2
  - @procedures/lib@0.71.2
  - @procedures/mongo@0.71.2
  - @procedures/pnpm@0.71.2
  - @procedures/procedure@0.71.2
  - @procedures/sqlite@0.71.2
  - @procedures/vitest@0.71.2
  - @procedures/compiler@0.71.2
  - @procedures/json@0.71.2
  - @procedures/sink@0.71.2

## 0.71.1

### Patch Changes

- f3917a4: Six pnpm procedures are tools of the dev-tools MCP server, and a host can run each install under a lease.
  
  - `createPnpmModule({ lease })` of `@procedures/pnpm/module` gives the module of a host with a lease.
  - A lease is a program that starts pnpm, for example after a wait for free memory.
  - The lease is a list of words: the program, then its first arguments. Each word is one argument, and no shell reads them.
  - The lease runs `pnpm.install`, `pnpm.add`, `pnpm.remove` and `pnpm.update`. With the lease `["lease", "run", "--"]`, `pnpm.install` starts `lease run -- <pnpm> install`.
  - Without a lease, `createPnpmModule()` gives `pnpmModule`, and each command runs as before.
  - `pnpmInstall`, `pnpmAdd`, `pnpmRemove` and `pnpmUpdate` take the lease as an optional third parameter.
  - `@procedures/bundle-mcp` has `pnpmModule`, and `pnpm` is in `mcpNamespaces`.
  - The new tools are `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.list`, `pnpm.why` and `pnpm.outdated`.
  - `mcpExclude` keeps six pnpm procedures out of the tools: `pnpm.run`, `pnpm.exec`, `pnpm.link`, `pnpm.pack`, `pnpm.update` and `pnpm.store.path`.
  - Each pnpm tool declares the effects `writes: ["fs", "process"]`. Thus a read-only host has none of them. A host with a root of the files refuses each one.
  - `@procedures/mcp-dev-tools` reads the lease from the variable `MCP_PNPM_LEASE`: a JSON array of the program and its first arguments.
  - A value that is not such an array stops the server at the start. Thus a mistake does not start an install with no lease.
  - `McpServerConfig` and `DevToolsHost` have the field `pnpmLease`.
  - The descriptions of the six tools name the dependencies of a project, so the tool search finds them.
  - The server has 123 tools. `tools.snapshot.txt` and the pins of the effects, the schemas, the reach and the search record the six new tools.
  
  This change is a patch, as the rule for 0.x gives for a new feature. It adds tools and removes nothing.
  
  To use the lease, set `MCP_PNPM_LEASE` in the environment of the server. On Windows, give an `.exe` file, or `node` and the script of the lease.
- Updated dependencies [f3917a4]
  - @procedures/pnpm@0.71.1
  - @procedures/lib@0.71.1
  - @procedures/client@0.71.1
  - @procedures/cue@0.71.1
  - @procedures/dag@0.71.1
  - @procedures/docker@0.71.1
  - @procedures/mongo@0.71.1
  - @procedures/procedure@0.71.1
  - @procedures/sqlite@0.71.1
  - @procedures/vitest@0.71.1
  - @procedures/compiler@0.71.1
  - @procedures/json@0.71.1
  - @procedures/sink@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/cue@0.71.0
  - @procedures/dag@0.71.0
  - @procedures/docker@0.71.0
  - @procedures/lib@0.71.0
  - @procedures/mongo@0.71.0
  - @procedures/procedure@0.71.0
  - @procedures/sqlite@0.71.0
  - @procedures/vitest@0.71.0
  - @procedures/compiler@0.71.0
  - @procedures/json@0.71.0
  - @procedures/sink@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/cue@0.70.11
  - @procedures/dag@0.70.11
  - @procedures/docker@0.70.11
  - @procedures/lib@0.70.11
  - @procedures/mongo@0.70.11
  - @procedures/procedure@0.70.11
  - @procedures/sqlite@0.70.11
  - @procedures/vitest@0.70.11
  - @procedures/compiler@0.70.11
  - @procedures/json@0.70.11
  - @procedures/sink@0.70.11

## 0.70.10

### Patch Changes

- 6bd9498: The new procedure `sink.promql` reads the route `GET /api/promql` of the OTLP sink. It takes a window, a PromQL `query`, an optional `step` in milliseconds and an optional `time`. Without `time`, the answer has the series of a range query. With `time`, each series has one point at that time. `sinkRequest` refuses an empty or long query, a bad step and a bad time before the request.
  
  A `SinkQueryError` also has the `position` of a PromQL problem. The bundle `@procedures/bundle-mcp` keeps `sink.promql` out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [87cffa2]
- Updated dependencies [6bd9498]
  - @procedures/lib@0.70.10
  - @procedures/sink@0.70.10
  - @procedures/client@0.70.10
  - @procedures/cue@0.70.10
  - @procedures/dag@0.70.10
  - @procedures/docker@0.70.10
  - @procedures/mongo@0.70.10
  - @procedures/procedure@0.70.10
  - @procedures/sqlite@0.70.10
  - @procedures/vitest@0.70.10
  - @procedures/compiler@0.70.10
  - @procedures/json@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/cue@0.70.9
  - @procedures/dag@0.70.9
  - @procedures/docker@0.70.9
  - @procedures/lib@0.70.9
  - @procedures/mongo@0.70.9
  - @procedures/procedure@0.70.9
  - @procedures/sqlite@0.70.9
  - @procedures/vitest@0.70.9
  - @procedures/compiler@0.70.9
  - @procedures/json@0.70.9
  - @procedures/sink@0.70.9

## 0.70.8

### Patch Changes

- Updated dependencies [4144f49]
  - @procedures/sink@0.70.8
  - @procedures/client@0.70.8
  - @procedures/cue@0.70.8
  - @procedures/dag@0.70.8
  - @procedures/docker@0.70.8
  - @procedures/lib@0.70.8
  - @procedures/mongo@0.70.8
  - @procedures/procedure@0.70.8
  - @procedures/sqlite@0.70.8
  - @procedures/vitest@0.70.8
  - @procedures/compiler@0.70.8
  - @procedures/json@0.70.8

## 0.70.7

### Patch Changes

- @procedures/lib@0.70.7
  - @procedures/client@0.70.7
  - @procedures/cue@0.70.7
  - @procedures/dag@0.70.7
  - @procedures/docker@0.70.7
  - @procedures/mongo@0.70.7
  - @procedures/procedure@0.70.7
  - @procedures/sqlite@0.70.7
  - @procedures/vitest@0.70.7
  - @procedures/compiler@0.70.7
  - @procedures/json@0.70.7
  - @procedures/sink@0.70.7

## 0.70.6

### Patch Changes

- Updated dependencies [7fe94aa]
  - @procedures/sink@0.70.6
  - @procedures/client@0.70.6
  - @procedures/cue@0.70.6
  - @procedures/dag@0.70.6
  - @procedures/docker@0.70.6
  - @procedures/lib@0.70.6
  - @procedures/mongo@0.70.6
  - @procedures/procedure@0.70.6
  - @procedures/sqlite@0.70.6
  - @procedures/vitest@0.70.6
  - @procedures/compiler@0.70.6
  - @procedures/json@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/cue@0.70.5
  - @procedures/dag@0.70.5
  - @procedures/docker@0.70.5
  - @procedures/lib@0.70.5
  - @procedures/mongo@0.70.5
  - @procedures/procedure@0.70.5
  - @procedures/sqlite@0.70.5
  - @procedures/vitest@0.70.5
  - @procedures/compiler@0.70.5
  - @procedures/json@0.70.5
  - @procedures/sink@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/cue@0.70.4
  - @procedures/dag@0.70.4
  - @procedures/docker@0.70.4
  - @procedures/lib@0.70.4
  - @procedures/mongo@0.70.4
  - @procedures/procedure@0.70.4
  - @procedures/sqlite@0.70.4
  - @procedures/vitest@0.70.4
  - @procedures/compiler@0.70.4
  - @procedures/json@0.70.4
  - @procedures/sink@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/cue@0.70.3
  - @procedures/dag@0.70.3
  - @procedures/docker@0.70.3
  - @procedures/lib@0.70.3
  - @procedures/mongo@0.70.3
  - @procedures/procedure@0.70.3
  - @procedures/sqlite@0.70.3
  - @procedures/vitest@0.70.3
  - @procedures/compiler@0.70.3
  - @procedures/json@0.70.3
  - @procedures/sink@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/cue@0.70.2
  - @procedures/dag@0.70.2
  - @procedures/docker@0.70.2
  - @procedures/lib@0.70.2
  - @procedures/mongo@0.70.2
  - @procedures/procedure@0.70.2
  - @procedures/sqlite@0.70.2
  - @procedures/vitest@0.70.2
  - @procedures/compiler@0.70.2
  - @procedures/json@0.70.2
  - @procedures/sink@0.70.2

## 0.70.1

### Patch Changes

- @procedures/cue@0.70.1
  - @procedures/docker@0.70.1
  - @procedures/lib@0.70.1
  - @procedures/vitest@0.70.1
  - @procedures/client@0.70.1
  - @procedures/dag@0.70.1
  - @procedures/mongo@0.70.1
  - @procedures/procedure@0.70.1
  - @procedures/sqlite@0.70.1
  - @procedures/compiler@0.70.1
  - @procedures/json@0.70.1
  - @procedures/sink@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/mongo@0.70.0
  - @procedures/cue@0.70.0
  - @procedures/dag@0.70.0
  - @procedures/docker@0.70.0
  - @procedures/lib@0.70.0
  - @procedures/procedure@0.70.0
  - @procedures/sqlite@0.70.0
  - @procedures/vitest@0.70.0
  - @procedures/compiler@0.70.0
  - @procedures/json@0.70.0
  - @procedures/sink@0.70.0

## 0.69.10

### Patch Changes

- @procedures/cue@0.69.10
  - @procedures/docker@0.69.10
  - @procedures/lib@0.69.10
  - @procedures/vitest@0.69.10
  - @procedures/client@0.69.10
  - @procedures/dag@0.69.10
  - @procedures/mongo@0.69.10
  - @procedures/procedure@0.69.10
  - @procedures/sqlite@0.69.10
  - @procedures/compiler@0.69.10
  - @procedures/json@0.69.10
  - @procedures/sink@0.69.10

## 0.69.9

### Patch Changes

- Updated dependencies [55a2a7e]
  - @procedures/sink@0.69.9
  - @procedures/client@0.69.9
  - @procedures/cue@0.69.9
  - @procedures/dag@0.69.9
  - @procedures/docker@0.69.9
  - @procedures/lib@0.69.9
  - @procedures/mongo@0.69.9
  - @procedures/procedure@0.69.9
  - @procedures/sqlite@0.69.9
  - @procedures/vitest@0.69.9
  - @procedures/compiler@0.69.9
  - @procedures/json@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/cue@0.69.8
  - @procedures/dag@0.69.8
  - @procedures/docker@0.69.8
  - @procedures/lib@0.69.8
  - @procedures/mongo@0.69.8
  - @procedures/procedure@0.69.8
  - @procedures/sqlite@0.69.8
  - @procedures/vitest@0.69.8
  - @procedures/compiler@0.69.8
  - @procedures/json@0.69.8
  - @procedures/sink@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/cue@0.69.7
  - @procedures/dag@0.69.7
  - @procedures/docker@0.69.7
  - @procedures/lib@0.69.7
  - @procedures/mongo@0.69.7
  - @procedures/procedure@0.69.7
  - @procedures/sqlite@0.69.7
  - @procedures/vitest@0.69.7
  - @procedures/compiler@0.69.7
  - @procedures/json@0.69.7
  - @procedures/sink@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/cue@0.69.6
  - @procedures/dag@0.69.6
  - @procedures/docker@0.69.6
  - @procedures/lib@0.69.6
  - @procedures/mongo@0.69.6
  - @procedures/procedure@0.69.6
  - @procedures/sqlite@0.69.6
  - @procedures/vitest@0.69.6
  - @procedures/compiler@0.69.6
  - @procedures/json@0.69.6
  - @procedures/sink@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/cue@0.69.5
  - @procedures/dag@0.69.5
  - @procedures/docker@0.69.5
  - @procedures/lib@0.69.5
  - @procedures/mongo@0.69.5
  - @procedures/procedure@0.69.5
  - @procedures/sqlite@0.69.5
  - @procedures/vitest@0.69.5
  - @procedures/compiler@0.69.5
  - @procedures/json@0.69.5
  - @procedures/sink@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/cue@0.69.4
  - @procedures/dag@0.69.4
  - @procedures/docker@0.69.4
  - @procedures/lib@0.69.4
  - @procedures/mongo@0.69.4
  - @procedures/procedure@0.69.4
  - @procedures/sqlite@0.69.4
  - @procedures/vitest@0.69.4
  - @procedures/compiler@0.69.4
  - @procedures/json@0.69.4
  - @procedures/sink@0.69.4

## 0.69.3

### Patch Changes

- @procedures/sink@0.69.3
  - @procedures/client@0.69.3
  - @procedures/cue@0.69.3
  - @procedures/dag@0.69.3
  - @procedures/docker@0.69.3
  - @procedures/lib@0.69.3
  - @procedures/mongo@0.69.3
  - @procedures/procedure@0.69.3
  - @procedures/sqlite@0.69.3
  - @procedures/vitest@0.69.3
  - @procedures/compiler@0.69.3
  - @procedures/json@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/cue@0.69.2
  - @procedures/dag@0.69.2
  - @procedures/docker@0.69.2
  - @procedures/lib@0.69.2
  - @procedures/mongo@0.69.2
  - @procedures/procedure@0.69.2
  - @procedures/sqlite@0.69.2
  - @procedures/vitest@0.69.2
  - @procedures/compiler@0.69.2
  - @procedures/json@0.69.2
  - @procedures/sink@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/cue@0.69.1
  - @procedures/dag@0.69.1
  - @procedures/docker@0.69.1
  - @procedures/lib@0.69.1
  - @procedures/mongo@0.69.1
  - @procedures/procedure@0.69.1
  - @procedures/sqlite@0.69.1
  - @procedures/vitest@0.69.1
  - @procedures/compiler@0.69.1
  - @procedures/json@0.69.1
  - @procedures/sink@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/cue@0.69.0
  - @procedures/dag@0.69.0
  - @procedures/docker@0.69.0
  - @procedures/lib@0.69.0
  - @procedures/mongo@0.69.0
  - @procedures/procedure@0.69.0
  - @procedures/sqlite@0.69.0
  - @procedures/vitest@0.69.0
  - @procedures/compiler@0.69.0
  - @procedures/json@0.69.0
  - @procedures/sink@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/cue@0.68.19
  - @procedures/dag@0.68.19
  - @procedures/docker@0.68.19
  - @procedures/lib@0.68.19
  - @procedures/mongo@0.68.19
  - @procedures/procedure@0.68.19
  - @procedures/sqlite@0.68.19
  - @procedures/vitest@0.68.19
  - @procedures/compiler@0.68.19
  - @procedures/json@0.68.19
  - @procedures/sink@0.68.19

## 0.68.18

### Patch Changes

- 9323692: The new package @procedures/sink gives the HTTP queries of the OTLP sink as five procedures: sink.slowest, sink.errors, sink.services, sink.trace and sink.stats. Each one reads the network and changes nothing.
  
  bundle-mcp adds the namespace sink to the tools of the MCP server, and mcp-dev-tools records the five tools in its snapshots.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The change adds tools and removes nothing.
- Updated dependencies [9323692]
  - @procedures/sink@0.68.18
  - @procedures/client@0.68.18
  - @procedures/cue@0.68.18
  - @procedures/dag@0.68.18
  - @procedures/docker@0.68.18
  - @procedures/lib@0.68.18
  - @procedures/mongo@0.68.18
  - @procedures/procedure@0.68.18
  - @procedures/sqlite@0.68.18
  - @procedures/vitest@0.68.18
  - @procedures/compiler@0.68.18
  - @procedures/json@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/cue@0.68.17
  - @procedures/dag@0.68.17
  - @procedures/docker@0.68.17
  - @procedures/lib@0.68.17
  - @procedures/mongo@0.68.17
  - @procedures/procedure@0.68.17
  - @procedures/sqlite@0.68.17
  - @procedures/vitest@0.68.17
  - @procedures/compiler@0.68.17
  - @procedures/json@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/cue@0.68.16
  - @procedures/dag@0.68.16
  - @procedures/docker@0.68.16
  - @procedures/lib@0.68.16
  - @procedures/mongo@0.68.16
  - @procedures/procedure@0.68.16
  - @procedures/sqlite@0.68.16
  - @procedures/vitest@0.68.16
  - @procedures/compiler@0.68.16
  - @procedures/json@0.68.16

## 0.68.15

### Patch Changes

- @procedures/mongo@0.68.15
  - @procedures/client@0.68.15
  - @procedures/cue@0.68.15
  - @procedures/dag@0.68.15
  - @procedures/docker@0.68.15
  - @procedures/lib@0.68.15
  - @procedures/procedure@0.68.15
  - @procedures/sqlite@0.68.15
  - @procedures/vitest@0.68.15
  - @procedures/compiler@0.68.15
  - @procedures/json@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/cue@0.68.14
  - @procedures/dag@0.68.14
  - @procedures/docker@0.68.14
  - @procedures/lib@0.68.14
  - @procedures/mongo@0.68.14
  - @procedures/procedure@0.68.14
  - @procedures/sqlite@0.68.14
  - @procedures/vitest@0.68.14
  - @procedures/compiler@0.68.14
  - @procedures/json@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/cue@0.68.13
  - @procedures/dag@0.68.13
  - @procedures/docker@0.68.13
  - @procedures/lib@0.68.13
  - @procedures/mongo@0.68.13
  - @procedures/procedure@0.68.13
  - @procedures/sqlite@0.68.13
  - @procedures/vitest@0.68.13
  - @procedures/compiler@0.68.13
  - @procedures/json@0.68.13

## 0.68.12

### Patch Changes

- @procedures/cue@0.68.12
  - @procedures/docker@0.68.12
  - @procedures/lib@0.68.12
  - @procedures/vitest@0.68.12
  - @procedures/client@0.68.12
  - @procedures/dag@0.68.12
  - @procedures/mongo@0.68.12
  - @procedures/procedure@0.68.12
  - @procedures/sqlite@0.68.12
  - @procedures/compiler@0.68.12
  - @procedures/json@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/cue@0.68.11
  - @procedures/dag@0.68.11
  - @procedures/docker@0.68.11
  - @procedures/lib@0.68.11
  - @procedures/mongo@0.68.11
  - @procedures/procedure@0.68.11
  - @procedures/sqlite@0.68.11
  - @procedures/vitest@0.68.11
  - @procedures/compiler@0.68.11
  - @procedures/json@0.68.11

## 0.68.10

### Patch Changes

- @procedures/cue@0.68.10
  - @procedures/docker@0.68.10
  - @procedures/lib@0.68.10
  - @procedures/vitest@0.68.10
  - @procedures/client@0.68.10
  - @procedures/dag@0.68.10
  - @procedures/mongo@0.68.10
  - @procedures/procedure@0.68.10
  - @procedures/sqlite@0.68.10
  - @procedures/compiler@0.68.10
  - @procedures/json@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/cue@0.68.9
  - @procedures/dag@0.68.9
  - @procedures/docker@0.68.9
  - @procedures/lib@0.68.9
  - @procedures/mongo@0.68.9
  - @procedures/procedure@0.68.9
  - @procedures/sqlite@0.68.9
  - @procedures/vitest@0.68.9
  - @procedures/compiler@0.68.9
  - @procedures/json@0.68.9

## 0.68.8

### Patch Changes

- @procedures/mongo@0.68.8
  - @procedures/sqlite@0.68.8
  - @procedures/client@0.68.8
  - @procedures/cue@0.68.8
  - @procedures/dag@0.68.8
  - @procedures/docker@0.68.8
  - @procedures/lib@0.68.8
  - @procedures/procedure@0.68.8
  - @procedures/vitest@0.68.8
  - @procedures/compiler@0.68.8
  - @procedures/json@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/cue@0.68.7
  - @procedures/dag@0.68.7
  - @procedures/docker@0.68.7
  - @procedures/lib@0.68.7
  - @procedures/mongo@0.68.7
  - @procedures/procedure@0.68.7
  - @procedures/sqlite@0.68.7
  - @procedures/vitest@0.68.7
  - @procedures/compiler@0.68.7
  - @procedures/json@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/cue@0.68.6
  - @procedures/dag@0.68.6
  - @procedures/docker@0.68.6
  - @procedures/lib@0.68.6
  - @procedures/mongo@0.68.6
  - @procedures/procedure@0.68.6
  - @procedures/sqlite@0.68.6
  - @procedures/vitest@0.68.6
  - @procedures/compiler@0.68.6
  - @procedures/json@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/cue@0.68.5
  - @procedures/dag@0.68.5
  - @procedures/docker@0.68.5
  - @procedures/lib@0.68.5
  - @procedures/mongo@0.68.5
  - @procedures/procedure@0.68.5
  - @procedures/sqlite@0.68.5
  - @procedures/vitest@0.68.5
  - @procedures/compiler@0.68.5
  - @procedures/json@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/cue@0.68.4
  - @procedures/dag@0.68.4
  - @procedures/docker@0.68.4
  - @procedures/lib@0.68.4
  - @procedures/mongo@0.68.4
  - @procedures/procedure@0.68.4
  - @procedures/sqlite@0.68.4
  - @procedures/vitest@0.68.4
  - @procedures/compiler@0.68.4
  - @procedures/json@0.68.4

## 0.68.3

### Patch Changes

- Updated dependencies [5d65da9]
  - @procedures/json@0.68.3
  - @procedures/client@0.68.3
  - @procedures/cue@0.68.3
  - @procedures/dag@0.68.3
  - @procedures/docker@0.68.3
  - @procedures/lib@0.68.3
  - @procedures/mongo@0.68.3
  - @procedures/procedure@0.68.3
  - @procedures/sqlite@0.68.3
  - @procedures/vitest@0.68.3
  - @procedures/compiler@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/cue@0.68.2
  - @procedures/dag@0.68.2
  - @procedures/docker@0.68.2
  - @procedures/lib@0.68.2
  - @procedures/mongo@0.68.2
  - @procedures/procedure@0.68.2
  - @procedures/sqlite@0.68.2
  - @procedures/vitest@0.68.2
  - @procedures/compiler@0.68.2
  - @procedures/json@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/cue@0.68.1
  - @procedures/dag@0.68.1
  - @procedures/docker@0.68.1
  - @procedures/lib@0.68.1
  - @procedures/mongo@0.68.1
  - @procedures/procedure@0.68.1
  - @procedures/sqlite@0.68.1
  - @procedures/vitest@0.68.1
  - @procedures/compiler@0.68.1
  - @procedures/json@0.68.1

## 0.68.0

### Patch Changes

- 500a6cf: The MCP server shows nine more tools. `handle.list` and `handle.close` are tools, and seven generated procedures of `@procedures/sqlite` are tools: `sqlite.openDatabase`, `sqlite.userVersion`, `sqlite.schemaVersion`, `sqlite.tableColumns`, `sqlite.addMissingColumns`, `sqlite.checkIntegrity` and `sqlite.checkpoint`. `sqlite.openDatabase` gives a handle, and the other six take it. Each MCP session has its own handles, and the end of the session closes them. `sqlite.clearDatabase` and `sqlite.snapshot` are not tools, because they destroy data.
  
  Each output field of `handle.list` and `handle.close` has a description, and the `handle` field of each handle has a description. The MCP structured output of these tools then describes each field.
  
  `@procedures/sqlite` takes `@mark1russell7/sqlite` `^0.3.11`. The doc comments of the library give a description to each output field of `sqlite.checkIntegrity` and `sqlite.snapshot`.
- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/sqlite@0.68.0
  - @procedures/lib@0.68.0
  - @procedures/cue@0.68.0
  - @procedures/dag@0.68.0
  - @procedures/docker@0.68.0
  - @procedures/mongo@0.68.0
  - @procedures/procedure@0.68.0
  - @procedures/vitest@0.68.0
  - @procedures/compiler@0.68.0
  - @procedures/json@0.68.0

## 0.67.0

### Patch Changes

- @procedures/lib@0.67.0
  - @procedures/client@0.67.0
  - @procedures/cue@0.67.0
  - @procedures/dag@0.67.0
  - @procedures/docker@0.67.0
  - @procedures/mongo@0.67.0
  - @procedures/procedure@0.67.0
  - @procedures/sqlite@0.67.0
  - @procedures/vitest@0.67.0
  - @procedures/compiler@0.67.0
  - @procedures/json@0.67.0

## 0.66.0

### Patch Changes

- @procedures/mongo@0.66.0
  - @procedures/client@0.66.0
  - @procedures/cue@0.66.0
  - @procedures/dag@0.66.0
  - @procedures/docker@0.66.0
  - @procedures/lib@0.66.0
  - @procedures/procedure@0.66.0
  - @procedures/sqlite@0.66.0
  - @procedures/vitest@0.66.0
  - @procedures/compiler@0.66.0
  - @procedures/json@0.66.0

## 0.65.0

### Patch Changes

- 420ebdc: `@procedures/sqlite` has generated procedures for 9 functions of `@mark1russell7/sqlite`. `sqlite.openDatabase` gives a database handle in the scope of the caller. The other 8 procedures take the handle, for example `sqlite.tableColumns` and `sqlite.checkIntegrity`. The register entry also registers `handle.list` and `handle.close`.
  
  `exportsModule()` of `@procedures/compiler` also takes a loader in place of the functions. The first call loads the package one time. A failed load does not stay. The overlay of a wrap can give the rules under a root of a host (`fsRoot`). The loader gives them to each procedure as `metadata.fsRoot`.
  
  The MCP tools do not change: `@procedures/bundle-mcp` keeps the new procedures out of the tools.
- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
- Updated dependencies [420ebdc]
- Updated dependencies [f1c599f]
  - @procedures/compiler@0.65.0
  - @procedures/client@0.65.0
  - @procedures/sqlite@0.65.0
  - @procedures/dag@0.65.0
  - @procedures/json@0.65.0
  - @procedures/cue@0.65.0
  - @procedures/docker@0.65.0
  - @procedures/lib@0.65.0
  - @procedures/mongo@0.65.0
  - @procedures/procedure@0.65.0
  - @procedures/vitest@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [083b43b]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/dag@0.64.0
  - @procedures/mongo@0.64.0
  - @procedures/cue@0.64.0
  - @procedures/docker@0.64.0
  - @procedures/lib@0.64.0
  - @procedures/procedure@0.64.0
  - @procedures/sqlite@0.64.0
  - @procedures/vitest@0.64.0
  - @procedures/compiler@0.64.0
  - @procedures/json@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/cue@0.63.0
  - @procedures/dag@0.63.0
  - @procedures/docker@0.63.0
  - @procedures/lib@0.63.0
  - @procedures/mongo@0.63.0
  - @procedures/procedure@0.63.0
  - @procedures/sqlite@0.63.0
  - @procedures/vitest@0.63.0
  - @procedures/compiler@0.63.0
  - @procedures/json@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [4ce6ac9]
- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/compiler@0.62.1
  - @procedures/client@0.62.1
  - @procedures/json@0.62.1
  - @procedures/cue@0.62.1
  - @procedures/dag@0.62.1
  - @procedures/docker@0.62.1
  - @procedures/lib@0.62.1
  - @procedures/mongo@0.62.1
  - @procedures/procedure@0.62.1
  - @procedures/sqlite@0.62.1
  - @procedures/vitest@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [b7fbc8e]
- Updated dependencies [14f61a7]
- Updated dependencies [b3e65e7]
- Updated dependencies [fdb89bc]
- Updated dependencies [9efdd12]
- Updated dependencies [870f429]
- Updated dependencies [2b6a9bd]
  - @procedures/compiler@0.62.0
  - @procedures/client@0.62.0
  - @procedures/lib@0.62.0
  - @procedures/json@0.62.0
  - @procedures/cue@0.62.0
  - @procedures/dag@0.62.0
  - @procedures/docker@0.62.0
  - @procedures/mongo@0.62.0
  - @procedures/procedure@0.62.0
  - @procedures/sqlite@0.62.0
  - @procedures/vitest@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [9593125]
- Updated dependencies [56cd2bc]
- Updated dependencies [9f19bb5]
- Updated dependencies [f9a78f9]
- Updated dependencies [8506442]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/cue@0.61.0
  - @procedures/compiler@0.61.0
  - @procedures/sqlite@0.61.0
  - @procedures/mongo@0.61.0
  - @procedures/dag@0.61.0
  - @procedures/docker@0.61.0
  - @procedures/lib@0.61.0
  - @procedures/procedure@0.61.0
  - @procedures/vitest@0.61.0
  - @procedures/json@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [f2d045b]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [487d144]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/sqlite@0.60.1
  - @procedures/mongo@0.60.1
  - @procedures/cue@0.60.1
  - @procedures/dag@0.60.1
  - @procedures/docker@0.60.1
  - @procedures/lib@0.60.1
  - @procedures/procedure@0.60.1
  - @procedures/vitest@0.60.1
  - @procedures/compiler@0.60.1
  - @procedures/json@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/cue@0.60.0
  - @procedures/docker@0.60.0
  - @procedures/lib@0.60.0
  - @procedures/vitest@0.60.0
  - @procedures/dag@0.60.0
  - @procedures/mongo@0.60.0
  - @procedures/procedure@0.60.0
  - @procedures/sqlite@0.60.0
  - @procedures/compiler@0.60.0
  - @procedures/json@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [2419e31]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/sqlite@0.59.1
  - @procedures/cue@0.59.1
  - @procedures/dag@0.59.1
  - @procedures/docker@0.59.1
  - @procedures/lib@0.59.1
  - @procedures/mongo@0.59.1
  - @procedures/procedure@0.59.1
  - @procedures/vitest@0.59.1
  - @procedures/compiler@0.59.1
  - @procedures/json@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/lib@0.59.0
  - @procedures/cue@0.59.0
  - @procedures/dag@0.59.0
  - @procedures/docker@0.59.0
  - @procedures/mongo@0.59.0
  - @procedures/procedure@0.59.0
  - @procedures/sqlite@0.59.0
  - @procedures/vitest@0.59.0
  - @procedures/compiler@0.59.0
  - @procedures/json@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/cue@0.58.2
  - @procedures/dag@0.58.2
  - @procedures/docker@0.58.2
  - @procedures/lib@0.58.2
  - @procedures/mongo@0.58.2
  - @procedures/procedure@0.58.2
  - @procedures/sqlite@0.58.2
  - @procedures/vitest@0.58.2
  - @procedures/compiler@0.58.2
  - @procedures/json@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/cue@0.58.1
  - @procedures/dag@0.58.1
  - @procedures/docker@0.58.1
  - @procedures/lib@0.58.1
  - @procedures/mongo@0.58.1
  - @procedures/procedure@0.58.1
  - @procedures/sqlite@0.58.1
  - @procedures/vitest@0.58.1
  - @procedures/compiler@0.58.1
  - @procedures/json@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
- Updated dependencies [f03c27a]
- Updated dependencies [9f5b1a4]
  - @procedures/client@0.58.0
  - @procedures/mongo@0.58.0
  - @procedures/procedure@0.58.0
  - @procedures/cue@0.58.0
  - @procedures/dag@0.58.0
  - @procedures/docker@0.58.0
  - @procedures/lib@0.58.0
  - @procedures/sqlite@0.58.0
  - @procedures/vitest@0.58.0
  - @procedures/compiler@0.58.0
  - @procedures/json@0.58.0

## 0.57.0

### Patch Changes

- @procedures/mongo@0.57.0
  - @procedures/sqlite@0.57.0
  - @procedures/client@0.57.0
  - @procedures/cue@0.57.0
  - @procedures/dag@0.57.0
  - @procedures/docker@0.57.0
  - @procedures/lib@0.57.0
  - @procedures/procedure@0.57.0
  - @procedures/vitest@0.57.0
  - @procedures/compiler@0.57.0
  - @procedures/json@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/cue@0.56.0
  - @procedures/dag@0.56.0
  - @procedures/docker@0.56.0
  - @procedures/json@0.56.0
  - @procedures/lib@0.56.0
  - @procedures/procedure@0.56.0
  - @procedures/sqlite@0.56.0
  - @procedures/vitest@0.56.0
  - @procedures/client@0.56.0
  - @procedures/compiler@0.56.0
  - @procedures/mongo@0.56.0

## 0.55.2

### Patch Changes

- Updated dependencies [12ececd]
  - @procedures/json@0.55.2
  - @procedures/client@0.55.2
  - @procedures/cue@0.55.2
  - @procedures/dag@0.55.2
  - @procedures/docker@0.55.2
  - @procedures/lib@0.55.2
  - @procedures/mongo@0.55.2
  - @procedures/procedure@0.55.2
  - @procedures/sqlite@0.55.2
  - @procedures/vitest@0.55.2
  - @procedures/compiler@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/cue@0.55.1
  - @procedures/dag@0.55.1
  - @procedures/docker@0.55.1
  - @procedures/lib@0.55.1
  - @procedures/mongo@0.55.1
  - @procedures/procedure@0.55.1
  - @procedures/sqlite@0.55.1
  - @procedures/vitest@0.55.1
  - @procedures/compiler@0.55.1
  - @procedures/json@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0
  - @procedures/compiler@0.55.0
  - @procedures/cue@0.55.0
  - @procedures/dag@0.55.0
  - @procedures/docker@0.55.0
  - @procedures/lib@0.55.0
  - @procedures/mongo@0.55.0
  - @procedures/procedure@0.55.0
  - @procedures/sqlite@0.55.0
  - @procedures/vitest@0.55.0
  - @procedures/json@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [25dd6f5]
- Updated dependencies [8dc3e6c]
- Updated dependencies [13c3a8b]
- Updated dependencies [3914b5f]
  - @procedures/lib@0.54.1
  - @procedures/sqlite@0.54.1
  - @procedures/client@0.54.1
  - @procedures/mongo@0.54.1
  - @procedures/cue@0.54.1
  - @procedures/dag@0.54.1
  - @procedures/docker@0.54.1
  - @procedures/procedure@0.54.1
  - @procedures/vitest@0.54.1
  - @procedures/compiler@0.54.1
  - @procedures/json@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/dag@0.54.0
  - @procedures/client@0.54.0
  - @procedures/cue@0.54.0
  - @procedures/docker@0.54.0
  - @procedures/lib@0.54.0
  - @procedures/mongo@0.54.0
  - @procedures/procedure@0.54.0
  - @procedures/sqlite@0.54.0
  - @procedures/vitest@0.54.0
  - @procedures/compiler@0.54.0
  - @procedures/json@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/mongo@0.53.1
  - @procedures/cue@0.53.1
  - @procedures/dag@0.53.1
  - @procedures/docker@0.53.1
  - @procedures/lib@0.53.1
  - @procedures/procedure@0.53.1
  - @procedures/sqlite@0.53.1
  - @procedures/vitest@0.53.1
  - @procedures/compiler@0.53.1
  - @procedures/json@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
- Updated dependencies [1f638a3]
- Updated dependencies [831ab0f]
  - @procedures/client@0.53.0
  - @procedures/mongo@0.53.0
  - @procedures/sqlite@0.53.0
  - @procedures/compiler@0.53.0
  - @procedures/cue@0.53.0
  - @procedures/dag@0.53.0
  - @procedures/docker@0.53.0
  - @procedures/lib@0.53.0
  - @procedures/procedure@0.53.0
  - @procedures/vitest@0.53.0
  - @procedures/json@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [f39708c]
- Updated dependencies [2058f02]
- Updated dependencies [25a5f44]
  - @procedures/json@0.52.5
  - @procedures/mongo@0.52.5
  - @procedures/client@0.52.5
  - @procedures/cue@0.52.5
  - @procedures/dag@0.52.5
  - @procedures/docker@0.52.5
  - @procedures/lib@0.52.5
  - @procedures/procedure@0.52.5
  - @procedures/sqlite@0.52.5
  - @procedures/vitest@0.52.5
  - @procedures/compiler@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/cue@0.52.4
  - @procedures/dag@0.52.4
  - @procedures/docker@0.52.4
  - @procedures/lib@0.52.4
  - @procedures/mongo@0.52.4
  - @procedures/procedure@0.52.4
  - @procedures/sqlite@0.52.4
  - @procedures/vitest@0.52.4
  - @procedures/compiler@0.52.4
  - @procedures/json@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/mongo@0.52.3
  - @procedures/cue@0.52.3
  - @procedures/dag@0.52.3
  - @procedures/docker@0.52.3
  - @procedures/lib@0.52.3
  - @procedures/procedure@0.52.3
  - @procedures/sqlite@0.52.3
  - @procedures/vitest@0.52.3
  - @procedures/compiler@0.52.3
  - @procedures/json@0.52.3

## 0.52.2

### Patch Changes

- @procedures/mongo@0.52.2
  - @procedures/sqlite@0.52.2
  - @procedures/client@0.52.2
  - @procedures/cue@0.52.2
  - @procedures/dag@0.52.2
  - @procedures/docker@0.52.2
  - @procedures/lib@0.52.2
  - @procedures/procedure@0.52.2
  - @procedures/vitest@0.52.2
  - @procedures/compiler@0.52.2
  - @procedures/json@0.52.2

## 0.52.1

### Patch Changes

- Updated dependencies [c5a444c]
  - @procedures/mongo@0.52.1
  - @procedures/sqlite@0.52.1
  - @procedures/lib@0.52.1
  - @procedures/client@0.52.1
  - @procedures/cue@0.52.1
  - @procedures/dag@0.52.1
  - @procedures/docker@0.52.1
  - @procedures/procedure@0.52.1
  - @procedures/vitest@0.52.1
  - @procedures/compiler@0.52.1
  - @procedures/json@0.52.1

## 0.52.0

### Patch Changes

- @procedures/mongo@0.52.0
  - @procedures/sqlite@0.52.0
  - @procedures/client@0.52.0
  - @procedures/cue@0.52.0
  - @procedures/dag@0.52.0
  - @procedures/docker@0.52.0
  - @procedures/lib@0.52.0
  - @procedures/procedure@0.52.0
  - @procedures/vitest@0.52.0
  - @procedures/compiler@0.52.0
  - @procedures/json@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [63e607a]
- Updated dependencies [0c3bfa3]
  - @procedures/mongo@0.51.0
  - @procedures/client@0.51.0
  - @procedures/cue@0.51.0
  - @procedures/dag@0.51.0
  - @procedures/docker@0.51.0
  - @procedures/lib@0.51.0
  - @procedures/procedure@0.51.0
  - @procedures/sqlite@0.51.0
  - @procedures/vitest@0.51.0
  - @procedures/compiler@0.51.0
  - @procedures/json@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
- Updated dependencies [25d9f97]
  - @procedures/client@0.50.0
  - @procedures/mongo@0.50.0
  - @procedures/cue@0.50.0
  - @procedures/dag@0.50.0
  - @procedures/docker@0.50.0
  - @procedures/lib@0.50.0
  - @procedures/procedure@0.50.0
  - @procedures/sqlite@0.50.0
  - @procedures/vitest@0.50.0
  - @procedures/compiler@0.50.0
  - @procedures/json@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/cue@0.49.1
  - @procedures/dag@0.49.1
  - @procedures/docker@0.49.1
  - @procedures/lib@0.49.1
  - @procedures/mongo@0.49.1
  - @procedures/procedure@0.49.1
  - @procedures/sqlite@0.49.1
  - @procedures/vitest@0.49.1
  - @procedures/compiler@0.49.1
  - @procedures/json@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [cad93ac]
- Updated dependencies [7e9d55d]
- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/mongo@0.49.0
  - @procedures/client@0.49.0
  - @procedures/dag@0.49.0
  - @procedures/sqlite@0.49.0
  - @procedures/cue@0.49.0
  - @procedures/docker@0.49.0
  - @procedures/lib@0.49.0
  - @procedures/procedure@0.49.0
  - @procedures/vitest@0.49.0
  - @procedures/compiler@0.49.0
  - @procedures/json@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [aa4ce41]
- Updated dependencies [08beec5]
- Updated dependencies [05b1c13]
- Updated dependencies [48b7127]
  - @procedures/mongo@0.48.2
  - @procedures/client@0.48.2
  - @procedures/json@0.48.2
  - @procedures/cue@0.48.2
  - @procedures/dag@0.48.2
  - @procedures/docker@0.48.2
  - @procedures/lib@0.48.2
  - @procedures/procedure@0.48.2
  - @procedures/sqlite@0.48.2
  - @procedures/vitest@0.48.2
  - @procedures/compiler@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
- Updated dependencies [1625af2]
  - @procedures/client@0.48.1
  - @procedures/mongo@0.48.1
  - @procedures/cue@0.48.1
  - @procedures/dag@0.48.1
  - @procedures/docker@0.48.1
  - @procedures/lib@0.48.1
  - @procedures/procedure@0.48.1
  - @procedures/sqlite@0.48.1
  - @procedures/vitest@0.48.1
  - @procedures/compiler@0.48.1
  - @procedures/json@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [5377b3a]
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [1732e31]
- Updated dependencies [c839add]
  - @procedures/mongo@0.48.0
  - @procedures/client@0.48.0
  - @procedures/compiler@0.48.0
  - @procedures/json@0.48.0
  - @procedures/sqlite@0.48.0
  - @procedures/cue@0.48.0
  - @procedures/dag@0.48.0
  - @procedures/docker@0.48.0
  - @procedures/lib@0.48.0
  - @procedures/procedure@0.48.0
  - @procedures/vitest@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [2684531]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/dag@0.47.2
  - @procedures/cue@0.47.2
  - @procedures/docker@0.47.2
  - @procedures/lib@0.47.2
  - @procedures/mongo@0.47.2
  - @procedures/procedure@0.47.2
  - @procedures/sqlite@0.47.2
  - @procedures/vitest@0.47.2
  - @procedures/compiler@0.47.2
  - @procedures/json@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [74f2f24]
- Updated dependencies [f845c6d]
  - @procedures/dag@0.47.1
  - @procedures/client@0.47.1
  - @procedures/lib@0.47.1
  - @procedures/cue@0.47.1
  - @procedures/docker@0.47.1
  - @procedures/mongo@0.47.1
  - @procedures/procedure@0.47.1
  - @procedures/sqlite@0.47.1
  - @procedures/vitest@0.47.1
  - @procedures/compiler@0.47.1
  - @procedures/json@0.47.1

## 0.47.0

### Patch Changes

- Updated dependencies [953f384]
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/cue@0.47.0
  - @procedures/client@0.47.0
  - @procedures/compiler@0.47.0
  - @procedures/dag@0.47.0
  - @procedures/docker@0.47.0
  - @procedures/json@0.47.0
  - @procedures/lib@0.47.0
  - @procedures/mongo@0.47.0
  - @procedures/procedure@0.47.0
  - @procedures/sqlite@0.47.0
  - @procedures/vitest@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/compiler@0.46.0
  - @procedures/cue@0.46.0
  - @procedures/dag@0.46.0
  - @procedures/docker@0.46.0
  - @procedures/lib@0.46.0
  - @procedures/mongo@0.46.0
  - @procedures/procedure@0.46.0
  - @procedures/sqlite@0.46.0
  - @procedures/vitest@0.46.0
  - @procedures/json@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/compiler@0.45.0
  - @procedures/sqlite@0.45.0
  - @procedures/cue@0.45.0
  - @procedures/dag@0.45.0
  - @procedures/docker@0.45.0
  - @procedures/lib@0.45.0
  - @procedures/mongo@0.45.0
  - @procedures/procedure@0.45.0
  - @procedures/vitest@0.45.0
  - @procedures/json@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [25039f7]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/mongo@0.44.0
  - @procedures/compiler@0.44.0
  - @procedures/cue@0.44.0
  - @procedures/dag@0.44.0
  - @procedures/docker@0.44.0
  - @procedures/lib@0.44.0
  - @procedures/procedure@0.44.0
  - @procedures/sqlite@0.44.0
  - @procedures/vitest@0.44.0
  - @procedures/json@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/cue@0.43.0
  - @procedures/dag@0.43.0
  - @procedures/docker@0.43.0
  - @procedures/lib@0.43.0
  - @procedures/mongo@0.43.0
  - @procedures/procedure@0.43.0
  - @procedures/sqlite@0.43.0
  - @procedures/vitest@0.43.0
  - @procedures/compiler@0.43.0
  - @procedures/json@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [10d58a3]
- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/lib@0.42.0
  - @procedures/client@0.42.0
  - @procedures/cue@0.42.0
  - @procedures/dag@0.42.0
  - @procedures/docker@0.42.0
  - @procedures/mongo@0.42.0
  - @procedures/procedure@0.42.0
  - @procedures/sqlite@0.42.0
  - @procedures/vitest@0.42.0
  - @procedures/compiler@0.42.0
  - @procedures/json@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/lib@0.41.1
  - @procedures/sqlite@0.41.1
  - @procedures/cue@0.41.1
  - @procedures/dag@0.41.1
  - @procedures/docker@0.41.1
  - @procedures/mongo@0.41.1
  - @procedures/procedure@0.41.1
  - @procedures/vitest@0.41.1
  - @procedures/compiler@0.41.1
  - @procedures/json@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/compiler@0.41.0
  - @procedures/cue@0.41.0
  - @procedures/dag@0.41.0
  - @procedures/docker@0.41.0
  - @procedures/lib@0.41.0
  - @procedures/mongo@0.41.0
  - @procedures/procedure@0.41.0
  - @procedures/sqlite@0.41.0
  - @procedures/vitest@0.41.0
  - @procedures/json@0.41.0

## 0.40.0

### Patch Changes

- @procedures/sqlite@0.40.0
  - @procedures/client@0.40.0
  - @procedures/cue@0.40.0
  - @procedures/dag@0.40.0
  - @procedures/docker@0.40.0
  - @procedures/lib@0.40.0
  - @procedures/mongo@0.40.0
  - @procedures/procedure@0.40.0
  - @procedures/vitest@0.40.0
  - @procedures/compiler@0.40.0
  - @procedures/json@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/sqlite@0.39.0
  - @procedures/cue@0.39.0
  - @procedures/dag@0.39.0
  - @procedures/docker@0.39.0
  - @procedures/lib@0.39.0
  - @procedures/mongo@0.39.0
  - @procedures/procedure@0.39.0
  - @procedures/vitest@0.39.0
  - @procedures/compiler@0.39.0
  - @procedures/json@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/lib@0.38.0
  - @procedures/cue@0.38.0
  - @procedures/dag@0.38.0
  - @procedures/docker@0.38.0
  - @procedures/mongo@0.38.0
  - @procedures/procedure@0.38.0
  - @procedures/sqlite@0.38.0
  - @procedures/vitest@0.38.0
  - @procedures/compiler@0.38.0
  - @procedures/json@0.38.0

## 0.37.0

### Patch Changes

- Updated dependencies [1cb4ebf]
- Updated dependencies [9659afd]
  - @procedures/mongo@0.37.0
  - @procedures/client@0.37.0
  - @procedures/cue@0.37.0
  - @procedures/dag@0.37.0
  - @procedures/docker@0.37.0
  - @procedures/lib@0.37.0
  - @procedures/procedure@0.37.0
  - @procedures/sqlite@0.37.0
  - @procedures/vitest@0.37.0
  - @procedures/compiler@0.37.0
  - @procedures/json@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/cue@0.36.0
  - @procedures/dag@0.36.0
  - @procedures/docker@0.36.0
  - @procedures/lib@0.36.0
  - @procedures/mongo@0.36.0
  - @procedures/procedure@0.36.0
  - @procedures/sqlite@0.36.0
  - @procedures/vitest@0.36.0
  - @procedures/compiler@0.36.0
  - @procedures/json@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
- Updated dependencies [c9239a5]
  - @procedures/mongo@0.35.1
  - @procedures/client@0.35.1
  - @procedures/cue@0.35.1
  - @procedures/dag@0.35.1
  - @procedures/docker@0.35.1
  - @procedures/lib@0.35.1
  - @procedures/sqlite@0.35.1
  - @procedures/vitest@0.35.1
  - @procedures/compiler@0.35.1
  - @procedures/json@0.35.1
  - @procedures/procedure@0.35.1

## 0.35.0

### Patch Changes

- Updated dependencies [ab54137]
- Updated dependencies [0b0cb42]
  - @procedures/mongo@0.35.0
  - @procedures/docker@0.35.0
  - @procedures/vitest@0.35.0
  - @procedures/cue@0.35.0
  - @procedures/lib@0.35.0
  - @procedures/client@0.35.0
  - @procedures/dag@0.35.0
  - @procedures/procedure@0.35.0
  - @procedures/sqlite@0.35.0
  - @procedures/compiler@0.35.0
  - @procedures/json@0.35.0

## 0.34.0

### Patch Changes

- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0
  - @procedures/lib@0.34.0
  - @procedures/cue@0.34.0
  - @procedures/dag@0.34.0
  - @procedures/docker@0.34.0
  - @procedures/mongo@0.34.0
  - @procedures/procedure@0.34.0
  - @procedures/sqlite@0.34.0
  - @procedures/vitest@0.34.0
  - @procedures/compiler@0.34.0
  - @procedures/json@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/cue@0.33.0
  - @procedures/dag@0.33.0
  - @procedures/docker@0.33.0
  - @procedures/lib@0.33.0
  - @procedures/mongo@0.33.0
  - @procedures/procedure@0.33.0
  - @procedures/sqlite@0.33.0
  - @procedures/vitest@0.33.0
  - @procedures/compiler@0.33.0
  - @procedures/json@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/cue@0.32.0
  - @procedures/dag@0.32.0
  - @procedures/docker@0.32.0
  - @procedures/lib@0.32.0
  - @procedures/mongo@0.32.0
  - @procedures/procedure@0.32.0
  - @procedures/sqlite@0.32.0
  - @procedures/vitest@0.32.0
  - @procedures/compiler@0.32.0
  - @procedures/json@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/cue@0.31.0
  - @procedures/dag@0.31.0
  - @procedures/docker@0.31.0
  - @procedures/lib@0.31.0
  - @procedures/mongo@0.31.0
  - @procedures/procedure@0.31.0
  - @procedures/sqlite@0.31.0
  - @procedures/vitest@0.31.0
  - @procedures/compiler@0.31.0
  - @procedures/json@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/cue@0.30.0
  - @procedures/dag@0.30.0
  - @procedures/docker@0.30.0
  - @procedures/lib@0.30.0
  - @procedures/mongo@0.30.0
  - @procedures/procedure@0.30.0
  - @procedures/sqlite@0.30.0
  - @procedures/vitest@0.30.0
  - @procedures/compiler@0.30.0
  - @procedures/json@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/cue@0.29.0
  - @procedures/dag@0.29.0
  - @procedures/docker@0.29.0
  - @procedures/lib@0.29.0
  - @procedures/mongo@0.29.0
  - @procedures/procedure@0.29.0
  - @procedures/sqlite@0.29.0
  - @procedures/vitest@0.29.0
  - @procedures/compiler@0.29.0
  - @procedures/json@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/cue@0.28.1
  - @procedures/mongo@0.28.1
  - @procedures/dag@0.28.1
  - @procedures/docker@0.28.1
  - @procedures/lib@0.28.1
  - @procedures/procedure@0.28.1
  - @procedures/sqlite@0.28.1
  - @procedures/vitest@0.28.1
  - @procedures/compiler@0.28.1
  - @procedures/json@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/cue@0.28.0
  - @procedures/dag@0.28.0
  - @procedures/docker@0.28.0
  - @procedures/lib@0.28.0
  - @procedures/mongo@0.28.0
  - @procedures/procedure@0.28.0
  - @procedures/sqlite@0.28.0
  - @procedures/vitest@0.28.0
  - @procedures/compiler@0.28.0
  - @procedures/json@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8
  - @procedures/mongo@0.27.8
  - @procedures/sqlite@0.27.8
  - @procedures/cue@0.27.8
  - @procedures/docker@0.27.8
  - @procedures/lib@0.27.8
  - @procedures/vitest@0.27.8
  - @procedures/dag@0.27.8
  - @procedures/procedure@0.27.8
  - @procedures/compiler@0.27.8
  - @procedures/json@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/cue@0.27.7
  - @procedures/dag@0.27.7
  - @procedures/docker@0.27.7
  - @procedures/lib@0.27.7
  - @procedures/mongo@0.27.7
  - @procedures/procedure@0.27.7
  - @procedures/sqlite@0.27.7
  - @procedures/vitest@0.27.7
  - @procedures/compiler@0.27.7
  - @procedures/json@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/procedure@0.27.6
  - @procedures/cue@0.27.6
  - @procedures/dag@0.27.6
  - @procedures/docker@0.27.6
  - @procedures/lib@0.27.6
  - @procedures/mongo@0.27.6
  - @procedures/sqlite@0.27.6
  - @procedures/vitest@0.27.6
  - @procedures/compiler@0.27.6
  - @procedures/json@0.27.6

## 0.27.5

### Patch Changes

- @procedures/cue@0.27.5
  - @procedures/docker@0.27.5
  - @procedures/lib@0.27.5
  - @procedures/procedure@0.27.5
  - @procedures/sqlite@0.27.5
  - @procedures/client@0.27.5
  - @procedures/dag@0.27.5
  - @procedures/mongo@0.27.5
  - @procedures/vitest@0.27.5
  - @procedures/compiler@0.27.5
  - @procedures/json@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/cue@0.27.4
  - @procedures/dag@0.27.4
  - @procedures/docker@0.27.4
  - @procedures/lib@0.27.4
  - @procedures/mongo@0.27.4
  - @procedures/procedure@0.27.4
  - @procedures/sqlite@0.27.4
  - @procedures/vitest@0.27.4
  - @procedures/compiler@0.27.4
  - @procedures/json@0.27.4

## 0.27.3

### Patch Changes

- @procedures/cue@0.27.3
  - @procedures/docker@0.27.3
  - @procedures/lib@0.27.3
  - @procedures/procedure@0.27.3
  - @procedures/sqlite@0.27.3
  - @procedures/client@0.27.3
  - @procedures/dag@0.27.3
  - @procedures/mongo@0.27.3
  - @procedures/vitest@0.27.3
  - @procedures/compiler@0.27.3
  - @procedures/json@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/cue@0.27.2
  - @procedures/dag@0.27.2
  - @procedures/docker@0.27.2
  - @procedures/lib@0.27.2
  - @procedures/mongo@0.27.2
  - @procedures/procedure@0.27.2
  - @procedures/sqlite@0.27.2
  - @procedures/vitest@0.27.2
  - @procedures/compiler@0.27.2
  - @procedures/json@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/compiler@0.27.1
  - @procedures/cue@0.27.1
  - @procedures/dag@0.27.1
  - @procedures/docker@0.27.1
  - @procedures/lib@0.27.1
  - @procedures/mongo@0.27.1
  - @procedures/procedure@0.27.1
  - @procedures/sqlite@0.27.1
  - @procedures/vitest@0.27.1
  - @procedures/json@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/cue@0.27.0
  - @procedures/dag@0.27.0
  - @procedures/docker@0.27.0
  - @procedures/lib@0.27.0
  - @procedures/mongo@0.27.0
  - @procedures/procedure@0.27.0
  - @procedures/sqlite@0.27.0
  - @procedures/vitest@0.27.0
  - @procedures/compiler@0.27.0
  - @procedures/json@0.27.0

## 0.26.2

### Patch Changes

- @procedures/sqlite@0.26.2
  - @procedures/client@0.26.2
  - @procedures/cue@0.26.2
  - @procedures/dag@0.26.2
  - @procedures/docker@0.26.2
  - @procedures/lib@0.26.2
  - @procedures/mongo@0.26.2
  - @procedures/procedure@0.26.2
  - @procedures/vitest@0.26.2
  - @procedures/compiler@0.26.2
  - @procedures/json@0.26.2

## 0.26.1

### Patch Changes

- Updated dependencies [63035b0]
  - @procedures/json@0.26.1
  - @procedures/client@0.26.1
  - @procedures/cue@0.26.1
  - @procedures/dag@0.26.1
  - @procedures/docker@0.26.1
  - @procedures/lib@0.26.1
  - @procedures/mongo@0.26.1
  - @procedures/procedure@0.26.1
  - @procedures/sqlite@0.26.1
  - @procedures/vitest@0.26.1
  - @procedures/compiler@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/compiler@0.26.0
  - @procedures/cue@0.26.0
  - @procedures/dag@0.26.0
  - @procedures/docker@0.26.0
  - @procedures/lib@0.26.0
  - @procedures/mongo@0.26.0
  - @procedures/procedure@0.26.0
  - @procedures/sqlite@0.26.0
  - @procedures/vitest@0.26.0
  - @procedures/json@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/compiler@0.25.0
  - @procedures/cue@0.25.0
  - @procedures/dag@0.25.0
  - @procedures/docker@0.25.0
  - @procedures/lib@0.25.0
  - @procedures/mongo@0.25.0
  - @procedures/procedure@0.25.0
  - @procedures/sqlite@0.25.0
  - @procedures/vitest@0.25.0
  - @procedures/json@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/sqlite@0.24.1
  - @procedures/cue@0.24.1
  - @procedures/dag@0.24.1
  - @procedures/docker@0.24.1
  - @procedures/lib@0.24.1
  - @procedures/mongo@0.24.1
  - @procedures/procedure@0.24.1
  - @procedures/vitest@0.24.1
  - @procedures/compiler@0.24.1
  - @procedures/json@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/cue@0.24.0
  - @procedures/dag@0.24.0
  - @procedures/docker@0.24.0
  - @procedures/lib@0.24.0
  - @procedures/mongo@0.24.0
  - @procedures/procedure@0.24.0
  - @procedures/sqlite@0.24.0
  - @procedures/vitest@0.24.0
  - @procedures/compiler@0.24.0
  - @procedures/json@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/cue@0.23.0
  - @procedures/dag@0.23.0
  - @procedures/docker@0.23.0
  - @procedures/lib@0.23.0
  - @procedures/mongo@0.23.0
  - @procedures/procedure@0.23.0
  - @procedures/sqlite@0.23.0
  - @procedures/vitest@0.23.0
  - @procedures/compiler@0.23.0
  - @procedures/json@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/cue@0.22.1
  - @procedures/dag@0.22.1
  - @procedures/docker@0.22.1
  - @procedures/lib@0.22.1
  - @procedures/mongo@0.22.1
  - @procedures/procedure@0.22.1
  - @procedures/sqlite@0.22.1
  - @procedures/vitest@0.22.1
  - @procedures/compiler@0.22.1
  - @procedures/json@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/cue@0.22.0
  - @procedures/dag@0.22.0
  - @procedures/docker@0.22.0
  - @procedures/lib@0.22.0
  - @procedures/mongo@0.22.0
  - @procedures/procedure@0.22.0
  - @procedures/sqlite@0.22.0
  - @procedures/vitest@0.22.0
  - @procedures/compiler@0.22.0
  - @procedures/json@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/cue@0.21.0
  - @procedures/dag@0.21.0
  - @procedures/docker@0.21.0
  - @procedures/lib@0.21.0
  - @procedures/mongo@0.21.0
  - @procedures/procedure@0.21.0
  - @procedures/sqlite@0.21.0
  - @procedures/vitest@0.21.0
  - @procedures/compiler@0.21.0
  - @procedures/json@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/cue@0.20.0
  - @procedures/dag@0.20.0
  - @procedures/docker@0.20.0
  - @procedures/lib@0.20.0
  - @procedures/mongo@0.20.0
  - @procedures/procedure@0.20.0
  - @procedures/sqlite@0.20.0
  - @procedures/vitest@0.20.0
  - @procedures/compiler@0.20.0
  - @procedures/json@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/cue@0.19.0
  - @procedures/dag@0.19.0
  - @procedures/docker@0.19.0
  - @procedures/lib@0.19.0
  - @procedures/mongo@0.19.0
  - @procedures/procedure@0.19.0
  - @procedures/sqlite@0.19.0
  - @procedures/vitest@0.19.0
  - @procedures/compiler@0.19.0
  - @procedures/json@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/cue@0.18.1
  - @procedures/dag@0.18.1
  - @procedures/docker@0.18.1
  - @procedures/lib@0.18.1
  - @procedures/mongo@0.18.1
  - @procedures/procedure@0.18.1
  - @procedures/sqlite@0.18.1
  - @procedures/vitest@0.18.1
  - @procedures/compiler@0.18.1
  - @procedures/json@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/cue@0.18.0
  - @procedures/dag@0.18.0
  - @procedures/docker@0.18.0
  - @procedures/lib@0.18.0
  - @procedures/mongo@0.18.0
  - @procedures/procedure@0.18.0
  - @procedures/sqlite@0.18.0
  - @procedures/vitest@0.18.0
  - @procedures/compiler@0.18.0
  - @procedures/json@0.18.0

## 0.17.4

### Patch Changes

- @procedures/sqlite@0.17.4
  - @procedures/client@0.17.4
  - @procedures/cue@0.17.4
  - @procedures/dag@0.17.4
  - @procedures/docker@0.17.4
  - @procedures/lib@0.17.4
  - @procedures/mongo@0.17.4
  - @procedures/procedure@0.17.4
  - @procedures/vitest@0.17.4
  - @procedures/compiler@0.17.4
  - @procedures/json@0.17.4

## 0.17.3

### Patch Changes

- Updated dependencies [636f098]
  - @procedures/lib@0.17.3
  - @procedures/sqlite@0.17.3
  - @procedures/client@0.17.3
  - @procedures/cue@0.17.3
  - @procedures/dag@0.17.3
  - @procedures/docker@0.17.3
  - @procedures/mongo@0.17.3
  - @procedures/procedure@0.17.3
  - @procedures/vitest@0.17.3
  - @procedures/compiler@0.17.3
  - @procedures/json@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/cue@0.17.2
  - @procedures/dag@0.17.2
  - @procedures/docker@0.17.2
  - @procedures/lib@0.17.2
  - @procedures/mongo@0.17.2
  - @procedures/procedure@0.17.2
  - @procedures/sqlite@0.17.2
  - @procedures/vitest@0.17.2
  - @procedures/compiler@0.17.2
  - @procedures/json@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/cue@0.17.1
  - @procedures/dag@0.17.1
  - @procedures/docker@0.17.1
  - @procedures/lib@0.17.1
  - @procedures/mongo@0.17.1
  - @procedures/procedure@0.17.1
  - @procedures/sqlite@0.17.1
  - @procedures/vitest@0.17.1
  - @procedures/compiler@0.17.1
  - @procedures/json@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/cue@0.17.0
  - @procedures/dag@0.17.0
  - @procedures/docker@0.17.0
  - @procedures/lib@0.17.0
  - @procedures/mongo@0.17.0
  - @procedures/procedure@0.17.0
  - @procedures/sqlite@0.17.0
  - @procedures/vitest@0.17.0
  - @procedures/compiler@0.17.0
  - @procedures/json@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/cue@0.16.0
  - @procedures/dag@0.16.0
  - @procedures/docker@0.16.0
  - @procedures/lib@0.16.0
  - @procedures/mongo@0.16.0
  - @procedures/procedure@0.16.0
  - @procedures/sqlite@0.16.0
  - @procedures/vitest@0.16.0
  - @procedures/compiler@0.16.0
  - @procedures/json@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [bce8f5c]
- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/mongo@0.15.1
  - @procedures/client@0.15.1
  - @procedures/cue@0.15.1
  - @procedures/dag@0.15.1
  - @procedures/docker@0.15.1
  - @procedures/lib@0.15.1
  - @procedures/procedure@0.15.1
  - @procedures/sqlite@0.15.1
  - @procedures/vitest@0.15.1
  - @procedures/compiler@0.15.1
  - @procedures/json@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/sqlite@0.15.0
  - @procedures/mongo@0.15.0
  - @procedures/cue@0.15.0
  - @procedures/dag@0.15.0
  - @procedures/docker@0.15.0
  - @procedures/lib@0.15.0
  - @procedures/procedure@0.15.0
  - @procedures/vitest@0.15.0
  - @procedures/compiler@0.15.0
  - @procedures/json@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/compiler@0.14.1
  - @procedures/cue@0.14.1
  - @procedures/dag@0.14.1
  - @procedures/docker@0.14.1
  - @procedures/lib@0.14.1
  - @procedures/mongo@0.14.1
  - @procedures/procedure@0.14.1
  - @procedures/sqlite@0.14.1
  - @procedures/vitest@0.14.1
  - @procedures/json@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/cue@0.14.0
  - @procedures/dag@0.14.0
  - @procedures/docker@0.14.0
  - @procedures/lib@0.14.0
  - @procedures/mongo@0.14.0
  - @procedures/procedure@0.14.0
  - @procedures/sqlite@0.14.0
  - @procedures/vitest@0.14.0
  - @procedures/compiler@0.14.0
  - @procedures/json@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/cue@0.13.2
  - @procedures/dag@0.13.2
  - @procedures/docker@0.13.2
  - @procedures/lib@0.13.2
  - @procedures/mongo@0.13.2
  - @procedures/procedure@0.13.2
  - @procedures/sqlite@0.13.2
  - @procedures/vitest@0.13.2
  - @procedures/compiler@0.13.2
  - @procedures/json@0.13.2

## 0.13.1

### Patch Changes

- Updated dependencies [992b801]
  - @procedures/lib@0.13.1
  - @procedures/client@0.13.1
  - @procedures/cue@0.13.1
  - @procedures/dag@0.13.1
  - @procedures/docker@0.13.1
  - @procedures/mongo@0.13.1
  - @procedures/procedure@0.13.1
  - @procedures/sqlite@0.13.1
  - @procedures/vitest@0.13.1
  - @procedures/compiler@0.13.1
  - @procedures/json@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/cue@0.13.0
  - @procedures/dag@0.13.0
  - @procedures/docker@0.13.0
  - @procedures/lib@0.13.0
  - @procedures/mongo@0.13.0
  - @procedures/procedure@0.13.0
  - @procedures/sqlite@0.13.0
  - @procedures/vitest@0.13.0
  - @procedures/compiler@0.13.0
  - @procedures/json@0.13.0

## 0.12.2

### Patch Changes

- @procedures/mongo@0.12.2
  - @procedures/sqlite@0.12.2
  - @procedures/client@0.12.2
  - @procedures/cue@0.12.2
  - @procedures/dag@0.12.2
  - @procedures/docker@0.12.2
  - @procedures/lib@0.12.2
  - @procedures/procedure@0.12.2
  - @procedures/vitest@0.12.2
  - @procedures/compiler@0.12.2
  - @procedures/json@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/cue@0.12.1
  - @procedures/dag@0.12.1
  - @procedures/docker@0.12.1
  - @procedures/lib@0.12.1
  - @procedures/mongo@0.12.1
  - @procedures/procedure@0.12.1
  - @procedures/sqlite@0.12.1
  - @procedures/vitest@0.12.1
  - @procedures/compiler@0.12.1
  - @procedures/json@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/cue@0.12.0
  - @procedures/dag@0.12.0
  - @procedures/docker@0.12.0
  - @procedures/lib@0.12.0
  - @procedures/mongo@0.12.0
  - @procedures/procedure@0.12.0
  - @procedures/sqlite@0.12.0
  - @procedures/vitest@0.12.0
  - @procedures/compiler@0.12.0
  - @procedures/json@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/cue@0.11.0
  - @procedures/dag@0.11.0
  - @procedures/docker@0.11.0
  - @procedures/lib@0.11.0
  - @procedures/mongo@0.11.0
  - @procedures/procedure@0.11.0
  - @procedures/sqlite@0.11.0
  - @procedures/vitest@0.11.0
  - @procedures/compiler@0.11.0
  - @procedures/json@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/cue@0.10.0
  - @procedures/dag@0.10.0
  - @procedures/docker@0.10.0
  - @procedures/lib@0.10.0
  - @procedures/mongo@0.10.0
  - @procedures/procedure@0.10.0
  - @procedures/sqlite@0.10.0
  - @procedures/vitest@0.10.0
  - @procedures/compiler@0.10.0
  - @procedures/json@0.10.0

## 0.9.2

### Patch Changes

- Updated dependencies [e192622]
- Updated dependencies [054ba7d]
  - @procedures/mongo@0.9.2
  - @procedures/client@0.9.2
  - @procedures/cue@0.9.2
  - @procedures/dag@0.9.2
  - @procedures/docker@0.9.2
  - @procedures/lib@0.9.2
  - @procedures/procedure@0.9.2
  - @procedures/sqlite@0.9.2
  - @procedures/vitest@0.9.2
  - @procedures/compiler@0.9.2
  - @procedures/json@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [d7ad24e]
- Updated dependencies [28d82c9]
- Updated dependencies [3b2ddcd]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/mongo@0.9.1
  - @procedures/cue@0.9.1
  - @procedures/dag@0.9.1
  - @procedures/docker@0.9.1
  - @procedures/lib@0.9.1
  - @procedures/procedure@0.9.1
  - @procedures/sqlite@0.9.1
  - @procedures/vitest@0.9.1
  - @procedures/compiler@0.9.1
  - @procedures/json@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/cue@0.9.0
  - @procedures/dag@0.9.0
  - @procedures/docker@0.9.0
  - @procedures/lib@0.9.0
  - @procedures/mongo@0.9.0
  - @procedures/procedure@0.9.0
  - @procedures/sqlite@0.9.0
  - @procedures/vitest@0.9.0
  - @procedures/compiler@0.9.0
  - @procedures/json@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/sqlite@0.8.1
  - @procedures/cue@0.8.1
  - @procedures/dag@0.8.1
  - @procedures/docker@0.8.1
  - @procedures/lib@0.8.1
  - @procedures/mongo@0.8.1
  - @procedures/procedure@0.8.1
  - @procedures/vitest@0.8.1
  - @procedures/compiler@0.8.1
  - @procedures/json@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/cue@0.8.0
  - @procedures/docker@0.8.0
  - @procedures/sqlite@0.8.0
  - @procedures/lib@0.8.0
  - @procedures/procedure@0.8.0
  - @procedures/dag@0.8.0
  - @procedures/mongo@0.8.0
  - @procedures/vitest@0.8.0
  - @procedures/compiler@0.8.0
  - @procedures/json@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/mongo@0.7.0
  - @procedures/sqlite@0.7.0
  - @procedures/cue@0.7.0
  - @procedures/dag@0.7.0
  - @procedures/docker@0.7.0
  - @procedures/lib@0.7.0
  - @procedures/procedure@0.7.0
  - @procedures/vitest@0.7.0
  - @procedures/compiler@0.7.0
  - @procedures/json@0.7.0

## 0.6.0

### Patch Changes

- 72a8c65: The deprecated `db.*` aliases are gone: `db.query`, `db.execute`, `db.tables`, `db.schema`, `db.transaction`, `db.migrate` and `db.backup`. Use `sqlite.query` and the other `sqlite.*` names. Version 0.4.0 renamed them and kept the old names for one release.
- Updated dependencies [f3e23e3]
- Updated dependencies [72a8c65]
  - @procedures/json@0.6.0
  - @procedures/sqlite@0.6.0
  - @procedures/client@0.6.0
  - @procedures/cue@0.6.0
  - @procedures/dag@0.6.0
  - @procedures/docker@0.6.0
  - @procedures/lib@0.6.0
  - @procedures/mongo@0.6.0
  - @procedures/procedure@0.6.0
  - @procedures/vitest@0.6.0
  - @procedures/compiler@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [01e5b1f]
- Updated dependencies [a47bee6]
- Updated dependencies [a47bee6]
- Updated dependencies [64120d9]
- Updated dependencies [64120d9]
- Updated dependencies [89481b0]
- Updated dependencies [bc74091]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/dag@0.5.0
  - @procedures/lib@0.5.0
  - @procedures/procedure@0.5.0
  - @procedures/sqlite@0.5.0
  - @procedures/mongo@0.5.0
  - @procedures/cue@0.5.0
  - @procedures/docker@0.5.0
  - @procedures/vitest@0.5.0
  - @procedures/compiler@0.5.0
  - @procedures/json@0.5.0

## 0.4.0

### Minor Changes

- cc3f5f6: Breaking change of the MCP tool names: the tools `db.query`, `db.execute`, `db.tables` and `db.schema` change to `sqlite.query`, `sqlite.execute`, `sqlite.tables` and `sqlite.schema`. A client or a stored program that calls a `db.*` tool must use the new name. The number of tools stays 91.
  
  `mcpNamespaces` has `sqlite` and not `db`, so the deprecated `db.*` aliases of `@procedures/sqlite` are not tools. `mcpExclude` has `sqlite.transaction`, `sqlite.migrate` and `sqlite.backup`. The bundle also registers the module of `@procedures/dag` (`dag.traverse`), but `dag` is not a tool namespace.

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [2fd2398]
- Updated dependencies [b2a1a1e]
- Updated dependencies [3fefa43]
- Updated dependencies [bae25e2]
- Updated dependencies [cc3f5f6]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/dag@0.4.0
  - @procedures/lib@0.4.0
  - @procedures/json@0.4.0
  - @procedures/procedure@0.4.0
  - @procedures/sqlite@0.4.0
  - @procedures/cue@0.4.0
  - @procedures/docker@0.4.0
  - @procedures/mongo@0.4.0
  - @procedures/vitest@0.4.0
  - @procedures/compiler@0.4.0

## 0.3.0

### Minor Changes

- c66f0c4: Twelve new `docker.*` tools of roadmap R41: `compose.build`, `compose.logs`, `compose.ps`, `compose.restart`, `images`, `inspect`, `network.create`, `network.list`, `network.remove`, `tag`, `volume.create` and `volume.list`. The MCP server has 79 tools. `docker.prune`, `docker.push` and `docker.volume.remove` are not tools: the first one deletes in bulk, the second one can carry an image out, and the third one deletes the data of a volume.
- 1779d96: The pure transforms of `@procedures/json` are MCP tools (roadmap R39): `json.query`, `json.patch`, `json.diff`, `json.merge`, `json.validate`, `yaml.parse` and `yaml.stringify`. A program that Claude runs through `client.chain` can use them in its steps. The MCP server has 86 tools. `@procedures/http` is not a tool namespace, because a request can carry data out.
- f5ed492: The check before the run in the hosts (roadmap R22). `programCheckInterceptor()` of `@procedures/compiler` checks the program of each call to a data-driven procedure before the first step. When the check finds an error, no step starts, so a refusal in step 3 comes before the write of step 1. The MCP server of `@procedures/mcp-dev-tools` uses it (`MCP_PROGRAM_CHECK=false` turns it off). `bundle-mcp` and `bundle-dev` have the compiler module, so Claude gets the tools `program.check` and `program.compile` (65 tools), and `mark program check` works.
- 5b7b673: Five new tools of roadmap R44: `db.tables`, `db.schema`, `lib.graph`, `mongo.documents.distinct` and `mongo.documents.explain`. They change nothing. The MCP server has 91 tools. `mongo.watch`, `mongo.documents.bulk`, `db.transaction`, `db.migrate` and `db.backup` are not tools: the first one is a stream without an end, and the others change data in bulk or change the database file.

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [29a7b29]
- Updated dependencies [9bc2ddb]
- Updated dependencies [a70d445]
- Updated dependencies [2392f9e]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [a6b01a9]
- Updated dependencies [4d3ff39]
- Updated dependencies [3aa6495]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [f5ed492]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [89d8a4a]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [94dd2a0]
- Updated dependencies [4ef0d44]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/compiler@0.3.0
  - @procedures/docker@0.3.0
  - @procedures/mongo@0.3.0
  - @procedures/json@0.3.0
  - @procedures/lib@0.3.0
  - @procedures/procedure@0.3.0
  - @procedures/sqlite@0.3.0
  - @procedures/cue@0.3.0
  - @procedures/vitest@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/procedure@0.2.3
  - @procedures/lib@0.2.3
  - @procedures/cue@0.2.3
  - @procedures/docker@0.2.3
  - @procedures/mongo@0.2.3
  - @procedures/sqlite@0.2.3
  - @procedures/vitest@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/cue@0.2.2
  - @procedures/docker@0.2.2
  - @procedures/lib@0.2.2
  - @procedures/mongo@0.2.2
  - @procedures/procedure@0.2.2
  - @procedures/sqlite@0.2.2
  - @procedures/vitest@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/cue@0.2.1
  - @procedures/docker@0.2.1
  - @procedures/lib@0.2.1
  - @procedures/mongo@0.2.1
  - @procedures/procedure@0.2.1
  - @procedures/sqlite@0.2.1
  - @procedures/vitest@0.2.1

## 0.2.0

### Minor Changes

- 76d0d64: **Breaking:** an import of a package registers nothing. The `./register` entry of a package registers its procedures, and the procedures of the modules that they need, in the global registry (ARCHITECTURE-PROPOSALS-2026-10, P9).
  
  - `import "@procedures/git"` gives the exports and registers nothing. Use `import "@procedures/git/register"`, or give `gitModule` (`@procedures/git/module`) to `createRegistry()`.
  - `import "@procedures/client/register"` registers the control flow (`client.chain` and the others) and `procedure.define`/`get`/`list`/`delete`. `createRegistry()` adds them to each new registry, as before. The new `registerClientProcedures(registry?)` does the same for any registry.
  - Each `register<Name>Procedures(registry?)` function is in the module of its package, takes a registry (the global one by default) and registers the modules that the package requires. `registerBridge` (splay) and `register` (store) are now `registerSplayProcedures` and `registerStoreProcedures`. The old names stay for one version.
  - `sideEffects` names only `./dist/register.js`, so a bundler can drop the rest of a package.
  - The bundles require `clientModule`, so `@procedures/bundle-mcp/register` gives the whole tool surface.
  - `lib new` makes `src/module.ts` and a root without side effects, and `procedure new` adds procedures to the module.

### Patch Changes

- Updated dependencies [0cf4bea]
- Updated dependencies [44d3e30]
- Updated dependencies [76d0d64]
  - @procedures/client@0.2.0
  - @procedures/cue@0.2.0
  - @procedures/docker@0.2.0
  - @procedures/lib@0.2.0
  - @procedures/mongo@0.2.0
  - @procedures/procedure@0.2.0
  - @procedures/sqlite@0.2.0
  - @procedures/vitest@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.

### Changes (from the versions on GitHub)

- Importing the package root registers the procedures of the bundle, as the root of every other client package does. Before, only `@procedures/bundle-mcp/register.js` registered them.
