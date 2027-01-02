# @procedures/client

## 0.77.7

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
- cfec49f: An error can have a private message. `withPrivateMessage(error)` marks an error whose message holds data of the caller. The caller gets the message, and each span and each log record gets the code of the error. The mark goes over HTTP, WebSocket, MCP and the local face, so the telemetry of a remote caller has no message too. `hasPrivateMessage(error)` reads the mark.
- 57bdf50: A subscriber with a rule of the rows gets better change hints.
  
  - `watchStorageChanges()` gives each hint the row before the change and the row after it. A subscriber with a rule gets the ids of its rows, and the delete of each row that leaves its rule. The row before needs `changeStreamPreAndPostImages` on the collection.
  - The hint of a raw write carries the row from before that raw write, and each row since then. `HintImages` has the new optional list `between` for them. When a write of the same process comes before the adoption of the raw write, the watcher publishes that write too. The watcher keeps these rows for 10,000 documents. Over that limit, it drops them, and each of their partitions gets one reset hint.
  - `CollectionAdmission` has the new optional function `rightsKey`. A re-check of a subscription that gets another key gives a `reset` hint, also after `recheck.maxAge` with no signal.
  - `@procedures/access` exports `accessAdmitsAll()` and `accessRightsKey()`, from the same rules as `accessAdmitItem()`. `Access` has the new method `conditionsOn()`.
  
  PATCH: new optional parts and new exports, before 1.0.0. A collection without `rightsKey` has the re-checks of before.
- cfec49f: The packages use the shared functions of `@procedures/shell` for the start of a program and for a lock file.
  
  - schtasks and tailscale read the error code of a start, and not its text. An output with the same words is no failed start.
  - PowerShell and pdf use `programNotFound` of `@procedures/shell/cli`. It reads the error code of a start first.
  - The schedule store uses the lock of `@procedures/shell/lock`. It takes over at once the lock of a process that stopped. Before, it waited for the age of the lock. A change whose lock another process took gives the error `LOCKED` and does not write.
  - The browser search uses only the absolute folders of `PATH`.
  - The span of a git push or fetch has the code of the start error.
  - `@procedures/client/observed` has the function `createDurationHistograms`.
  
  One point is deprecated: each value of the `env` of a `NetworkGitCommand` is a text. In a later version, a value can be undefined, which removes the variable of the host.
  
  PATCH: repairs and one new optional export, before 1.0.0.

## 0.77.6

### Patch Changes

- e1c092a: The tool of a running peer keeps its tool metadata on the server that forwards it.
  
  - The entry of a manifest has the new field `tool`: the title, the task support, the untrusted fields and the tool hints. A stub of `forwardedModule` and `peerModule` has them. Before, the manifest left them out. Thus a forwarded tool lost its task support, and its text from outside had no envelope. A mark of `markUntrusted()` at run time does not go over the wire, so declare `metadata.untrusted`.
  - The full server and the lean server have a task store. A tool with `taskSupport` can run as an MCP task on them, and its normal call continues to work.
  - The option `tasks` of `createMcpHost` has the new field `normalCalls`: a tool with `taskSupport: "required"` also runs as a normal call.
  - `@procedures/http` has the new function `longFetch`: a `fetch` with no time limit for the answer. A connection that does not open in 10 seconds is an error, and TCP keep-alive finds a dead host. The full server uses it for its peers, so `MCP_TOOL_TIMEOUT_MS` is the limit of a call. Before, the global `fetch` ended a call after 300 seconds without an answer.
  - The tool search ignores the words of a question, for example "how", "much" and "does".

## 0.77.5

### Patch Changes

- This release has changes of other packages only.

## 0.77.4

### Patch Changes

- This release has changes of other packages only.

## 0.77.3

### Patch Changes

- This release has changes of other packages only.

## 0.77.2

### Patch Changes

- This release has changes of other packages only.

## 0.77.1

### Patch Changes

- 2405872: The engine of `@procedures/apps` has seven more procedures, so a host needs no code of its own to show, call, copy and carry an app.
  
  - `apps.preview` gives what a page shows of an app: at a version, as one of its roles, or of a manifest that is not saved. The host gives the facts of a workspace in the new setting `facts`.
  - `apps.call` and `apps.callWrite` run the own procedure of a folder app. The code gets a client that sends only the calls that the app and the caller can both make. The host gives the code in the new setting `code`.
  - The new entry `./folder` makes the setting `code` from a folder of files on Node.js 22.13 or later. A module stays in its folder and imports only types.
  - `apps.download` and `apps.import` carry an app as a file, and `apps.copy` copies it, also to a different workspace.
  - `apps.bookmark` gives a version a title. `apps.history` gives the bookmarks, and the record of an app has the new optional field `bookmarks`.
  - New functions of `./engine`: `partsOfApp`, `placeProblems`, `viewShapesOf`, `previewOfApp`, `narrowedClient` and `runAppProcedure`. The root has `isGranted`.
  - Each run of the code of an app has the span `apps.code` and a point of the histogram `apps.code.duration`.
  - A procedure of an app has the time budget `codeBudgetMs`, which is 30 seconds when the host gives no number. After it the caller gets `CODE_TIMEOUT`.
  
  The function `withinBudget` of `@procedures/client/observed` gives its run a signal that aborts after the time budget. A new optional parameter takes the signal of the caller.
- 2bae9b2: A step of `client.chain` allocates fewer bytes on the host. A chain of 200 steps allocates approximately 4.0 MB more than a chain of one step. Before, this number was 6.8 MB.
  
  - All the chains whose steps are calls share one compiled plan. Before, the kernel compiled a new document for each chain. The plan holds no data of a caller, so two chains with the same text and a different scope each get their own result.
  - A nested call has fewer asynchronous layers and makes fewer copies of its context, its metadata and its options.
  - **Repair:** `metricsInterceptor()` does not change `metadata.traceparent`. Before, it made a hidden span, and the handler got the id of that span. No exporter had this span, so the trace of a nested call could point to a parent that does not exist.
  - A nested call with the signal of its caller adds no listener to that signal. The scope of the caller gives it the abort.
- 6f47b3a: `@procedures/cli-kit` has the rules that a program with a hand-written parser needs. Each new option keeps the old behavior by default.
  
  - `defaultCommand` names the command that starts when the command line names none. In a program with only that command, no word names a command, and `--help` shows the help of the command (`programHelp()`).
  - `usageExitCode` of `createProcedureCli()` gives a wrong command line an exit code of its own, for example 2.
  - `meta.aliases` gives more names to a flag, and `meta.separators` reads a list in one flag (`--only=a,b`). The description of a procedure and the manifest of `mark` keep the two keys.
  - `checkValues` of `parseCommandLine()` gives a problem for a text that is not in the list of its enum.
  - `path: false` of `commandLineOf()` leaves out the command path, for a program with a default command.
  - The procedures `cli.parse`, `cli.help` and `cli.argv` have the same options.
- 2bae9b2: Some parts of the client load at their first use. Thus a browser bundle has fewer bytes at its start. In the two workers of the documentation site, the size after gzip is 101517 and 102268 bytes, and it was 115219 and 111490 bytes.
  
  - These parts load later: the subscriber of the remote events, the code of `route()` and `routeStream()`, the rules of the narrowing, and the code of `procedure.search`, `procedure.manifest` and `procedure.get`. No export changes.
  - The first subscription starts its call at once. The events that arrive during the load go to the handler after the load, one time and in their sequence.
  - A call that asks for a narrower capability waits for the rules. When the rules do not load, the call fails and its handler does not run.
  - A bundler must keep a dynamic `import()` as a file of its own. A bundle with one file has all the parts, as before.
- 7137c36: A value that holds only references and literals starts no run of the kernel. `hydrateInput()` and the input of a nested call read each reference directly, with the same values and the same errors. A hydration of 200 references makes 62 % fewer function calls and allocates 67 % fewer bytes. A chain of 50 steps makes 19 % fewer function calls. The new test `bench/call-work.test.ts` counts the function calls of four core cases.
- 09dc759: The search of a catalog ranks with `bm25RankTerms` of `@mark1russell7/text/bm25`. The home merges the starts of words and scores the synonyms, so the search has no code of its own for them. The hits, their order and their scores stay the same. The first search builds the thesaurus, so the load of the package does less work.
- 3455b83: A new class `ServerEngine` is the procedure server without the remote events, the limits of the calls and the collection procedures.
  
  - `ProcedureServer` extends `ServerEngine`. Its options `events`, `limits` and `limitStores` take the same values as before, so no caller changes.
  - The option `events` of `ServerEngine` takes an `EventPublisher`, or another object with the new interface `ServerEvents`.
  - The option `limits` of `ServerEngine` takes the object that the new function `serverLimits()` makes from a list of limits.
  - `server.registerProcedures(createCollectionProcedures(name))` gives the engine the procedures of a collection.
  - A bundle that uses `ServerEngine` has no publisher, no live state, no code of the subscriptions and no query code. In the journey worker of the documentation site, the size after gzip is 110341 bytes, and it was 131194 bytes.
- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.

## 0.77.0

No changes in this release.

## 0.76.6

No changes in this release.

## 0.76.5

### Patch Changes

- d00f877: Each line that the core writes with no logger is a log record of OpenTelemetry too, in the scope `@procedures/client`. The record has the trace of the call, and a mark replaces each secret in it. The console gets the same lines as before. The function `logAttributes()` gives the attributes of the fields of a line, and the log records of a host use it.
  
  The browser entry also exports `multiplyProcedure` and `sumProcedure`, and a bundle that imports them gets no other math procedure.

## 0.76.4

### Patch Changes

- 4bf7336: The last two `setInterval` loops of the packages run on `loop()` of `@mark1russell7/service/loop`.
  
  - The statistics of `createCacheMiddleware` go on after an error of `onStats`. Before, the error ended the process.
  - The key feed of a SQLite file goes on after a look that fails, and the next look tells the changes. Before, the error ended the process.
  - Each round counts in the metrics `loop.rounds`, `loop.failures` and `loop.lateness`.
- 4bf7336: The import of `@procedures/peer` builds no schema.
  
  - The schemas of `server.*`, `manifest.*`, `session.copy.*`, `host.*` and the event publisher are built at their first use. The import of the peer and the client built 349 schemas before.
  - `zodAdapter` keeps a schema of `lazySchema` lazy. Before, it built the schema immediately.

## 0.76.3

### Patch Changes

- 105a502: `watchFailure(next, failed)` tells an interceptor each failure of a call: the error of the call, and the error of a later step of its stream.
  
  A `catch` around `next()` sees no failure of a stream after its first item.

## 0.76.2

No changes in this release.

## 0.76.1

No changes in this release.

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

- 410ed5c: Each point of `rpc.server.call.duration`, `procedures.server.call.depth` and `procedures.server.call.nested` has the span of its call in its context. Before, the context had the span of the caller or no span. Thus an SDK with exemplars links a slow point to the trace of that call, and no attribute of the point has an id.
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

## 0.75.1

No changes in this release.

## 0.75.0

### Patch Changes

- a631fca: The entry `./testing` has `describeCallTelemetry` and `captureCall`. They are a test suite for the telemetry of the procedures of a package. For each case, the suite makes one call and examines the span, the duration metric, the error code and the trace of each command. A case can name a secret text, and the suite fails when that text is in the telemetry.
  
  The suite takes the functions of the test runner and the capture as parameters, so the entry has no new dependency. A PATCH, because the exports are new and nothing else changes.
- 7dae95b: The client applies the policy of `callShape` at each call through its transport, on HTTP, WebSocket, a port and in the process. A usual call stays a child span.
  
  - `callEdge` of `ClientOptions` and `CallOptions` gives the facts of a call, for example `{ crossesWorkspace: true }`. `callShapePolicy` replaces the default rules.
  - For a link or a junction, the host starts a new trace with a link to the client span. For a junction, the client span also links to the new trace.
  - A batch of 32 or more remote calls now gives one junction for each call.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- 7dae95b: `callShape(edge, policy)` picks the trace shape of a call edge: `parent`, `link` or `junction`. The policy is JSON data, and `DEFAULT_CALL_SHAPE_POLICY` is the default. A workspace crossing, a durable wait and a fan-out of 32 or more give a junction. Detached work gives a link.
  
  SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
- a631fca: `procedureHandler` of `@procedures/client/node` compresses its JSON answers. A JSON body of 1 KiB or more goes with `br` (quality 4) or `gzip` (level 6) when the `Accept-Encoding` header of the request accepts one of them. The largest q value wins, `br` wins a tie, and a coding with `q=0` is refused. The answer has `Content-Encoding`, the compressed length in `Content-Length` and `Vary: Accept-Encoding`. The compression runs on the thread pool of libuv, so a large body does not stop the event loop. An NDJSON stream goes without compression. The new option `compression` changes `minBytes`, `codings`, `brotliQuality` and `gzipLevel`, and `compression: false` turns the compression off. The new function `contentCodingOf(header)` gives the coding that a header accepts. The Express shim `HttpServerTransport` keeps the JSON answer of Express. The `httpFace()` of `@procedures/peer` takes the same option. A patch, as the rule for 0.x gives for a new feature.
- 401947d: The client calls `send` of a transport in the span of the call.
  
  Before, only the read of the answer was in the span. A transport that starts its request in `send` itself had no parent span, so its request started a second trace. The transports of the package start their request at the first read, and they do not change. A patch: a fix with no change of the API.
- a631fca: An effect can name one origin of the network, for example `network:api.example.com`. The name `network` covers each origin, and an origin does not cover `network`. Thus a host can permit one API and refuse each other origin. A narrowing gives the meet of the two names. The admission, `permitsEffects`, `checkEffects`, the narrowing of the wire, the tool hints and the cache rules use the same order.
  
  - New in `@procedures/client`: `networkResource(url)` gives the name of the origin of a URL. `coversResource`, `permitsResource`, `meetResource`, `joinResource` and `overlapsResource` give the order.
  - New in `@procedures/compiler`: `apiOperationEffects(operation)` gives the effects of an `api-operation/1` document, with its origin. Two branches that read two origins have `network` in `mustEffects`.
  - Each name with no part, for example `fs` or `collection:items`, has the same rules as before.
- a631fca: `metricsInterceptor` and the procedure `host.metrics` tell more of the real traffic of a host.
  
  - `requests` counts the calls that came from a caller of the host, without the nested calls. It has their number, the sum and the maximum of their time, and `waitMs`: the part of the time in which the event loop had no work.
  - `steps` of `client.chain` has the sum of the steps of the calls and the steps of the longest program.
  
  Each new field is optional. The new types are `RequestMetrics`, `ChainMetrics` and `MetricsInterceptorOptions`. A PATCH, as the rule for 0.x gives for a new field.
- a631fca: The schemas of a procedure are built at their first use.
  
  - `lazySchema(build)` of `@procedures/client` gives a schema that calls `build` one time, at the first validation or description. The registration and a copy of a procedure build nothing. The entry `./browser` has it too.
  - `builtSchema(schema)` gives the schema that a lazy one stands for. Use it for a library that reads the identity of a schema.
  - `exportsModule` of `@procedures/compiler` uses it for the input and the output of each procedure. The load of 95 manifests with 2451 procedures took about 1000 ms and 185 MB of heap. It now takes about 50 ms and 7 MB.
  - The core procedures use it too. Their JSON Schemas are the same as before.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- ca69b03: The entry `@procedures/client/observed` has the span of a part of a call and the time budget of a call of a host. `observedPart` puts a part in a child span with a point of its histogram and a log record of a failure. `withinBudget` ends the wait for a function after its time budget, on a clock that a test can give. The pages use the two functions, and their copy goes away. Their spans, metrics and errors stay the same.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- a631fca: A server on Node.js 22 keeps no record of a call after the call ends. Each call with a request signal joined the signal
  of the server through `AbortSignal.any`. On Node.js 22, that function keeps a record of each call until the server stops:
  approximately 100 bytes of objects for each call. Each call has a signal of its own, and a stop aborts the calls in flight.
- a631fca: The heartbeat of the WebSocket server is a schedule of the loop core of `@mark1russell7/service`, not a raw `setInterval`.
  
  - A beat that is late does not move the later beats, and it does not cause a burst of beats.
  - The new option `clock` of `WebSocketServerTransport` gives the clock of the heartbeat. A test gives a fake clock.
  
  A patch: the option is new and optional, and no released export changes.

## 0.74.1

No changes in this release.

## 0.74.0

### Patch Changes

- 333fc00: Each call gives the metrics of its depth, next to `rpc.server.call.duration` and `rpc.client.call.duration`.
  
  - `procedures.server.call.depth` and `procedures.server.call.nested`: the depth of the deepest nested call and the number of nested calls of each call of a host.
  - `procedures.server.handler.duration`: the time of the handler of each call of a host with a value. The part of the interceptors and the validation is the call duration less this time.
  - `procedures.call.refusals`: each refused call, with its reason (`procedures.refusal.reason`). A refusal that goes up through its callers counts one time.
  - `procedures.call.deadline_hits`: each call that a timeout or the deadline of a capability ended.
  - `procedures.client.call.retries`: each try of a client after the first try of a call.
  - `procedures.client.queue.duration`: the wait of a call in the queue of the rate limit middleware.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The public API does not change. With no meter provider, the API records nothing.
- 20898a9: An HTTP call and a command of `mark` keep handles until their end.
  
  - The HTTP face gives each call a handle scope, also each call of a batch. A `client.chain` can open a database, use it and close it in one call. The end of the call closes each object that is still open, before the answer or at the end of the stream. Before, a procedure with handles got `NOT_ACCEPTABLE` over HTTP. The option `handles: false` of `procedureHandler` and `HttpServerTransport` keeps that behavior.
  - `localFace()` gives the same scope to each call, so the cold mode of `mark` has it. A program of `mark --json` has one scope.
  - `client.exec()` and `client.execStream()` have the option `handles`: the scope of each local call of the program.
  - `handleInCallScope()` is new: it handles one request with a handle scope of its own. `HandleScope` has the option `lifetime`, for the text of the error of a handle that is not open.
- 20898a9: The context of a call on the HTTP face and the WebSocket face comes from the scope of its request.
  `ctx.scope` is a `call` child of the scope that the HTTP transport of `@mark1russell7/service` makes.
  It has the signal, the deadline (the header `timeout-ms` included) and the trace of the request.
  `ctx.scope.get(PRINCIPAL)` gives the principal. A nested call runs in a `call` child of the scope of its parent.
  `procedureHandler` and `upgradeHandler` accept the scope of a request as an optional last argument.
  A host gives it to them for each listener that it owns. When the time of the scope passes, the call ends with `TIMEOUT`.
  Without a scope, a call reads these facts from its request as before.
- 4395c07: The search of a catalog uses the BM25 of `@mark1russell7/text/bm25`, the home of BM25. `searchDocuments`, `procedure.search` and the search listing of the MCP server give the same hits and the same scores as before. The client keeps only the weights of the fields, the match of the start of a word and the thesaurus.
  
  Each search gives an internal span `catalog.search` with the counts of the search, and a point of the histogram `catalog.search.duration` in seconds. The count of the points gives the rate. A search that fails gives the span the status of an error, and the point the attribute `error.type`. With no OpenTelemetry SDK, the API does nothing. A patch, as the rule for 0.x gives for a feature.
- f6887c1: A composed procedure gives one child span for each step, and its trace has the shape of its static graph.
  
  - Each step of `client.chain` gives an `INTERNAL` span `client.chain step`. Each task of `client.parallel` gives a span `client.parallel task`. The branch of `client.conditional` that runs gives a span `client.conditional branch`. Each span has the attributes `procedure.step.index`, `procedure.step.id` (the `$name`, else the index) and `procedure.step.method`.
  - The calls of a step are children of its span. The tracing interceptor gives a nested call the active span as its parent, when that span is in the trace of the parent. Before, the parent was always the span of the parent invocation.
  - `CallEffect` has the new optional field `trace`: the trace context of the step of the call.
  - The shape gate (`src/tracing/chain-shape.ts`, not exported) reads the static graph of a program and compares the step spans of a trace with it.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. With no SDK of OpenTelemetry, no span starts and no behaviour changes.
- 20898a9: The durations of the client use the entry `/time` of `@mark1russell7/quantity`, and the dependency goes to `^0.5.3`, the version of the rate limiter. Thus a browser bundle has one copy of the library and only the units of time. The worker of the call journey on the site becomes about 3.6 KB smaller after gzip. The functions and the types do not change. A patch, because the public API stays the same.
- 4395c07: A `ProcedureServer` with a `tracingInterceptor` gives one point of `rpc.server.call.duration` for each call, also when the handler does not start.
  
  - A refusal at the door is a point: no credentials, a limit, a drain or a path outside the expose rule of the principal.
  - A capability that the server cannot narrow gives a point too.
  - A call that its signal or its narrowing stops before the interceptors is a point too.
  - A path with no procedure gives `rpc.method` the value `_OTHER`, as the RPC semantic conventions give. A caller cannot make one series for each text that it sends.
  - The repeat of a keyed call gets the first result without a handler, and it gives its own point.
  
  Before, these calls gave no point, so the error rate of a host did not show them. A patch: the rule for 0.x gives a PATCH for a new feature. The public API does not change.
- 4395c07: Each log line of a host is also a log record of OpenTelemetry, with the trace and the keys of its call.
  
  - A host without a `logger` makes a log record of each line, through the log bridge of `@mark1russell7/otel-ts`. The console gets the same lines as before. With no logger provider, a record goes nowhere.
  - A failure goes to the log in the context of its call, also after the SERVER span ended. Thus its record has the trace id, the span id, `request.id` and `enduser.id`. The hook `onError` runs in the same context.
  - `recordLogger(logger)` of `@procedures/peer` makes the records and gives the lines to a logger of the app. `logger: false` gives the console only.
  - `Logger` has the new optional field `keepsConsole`: the logger gets each line, and the console keeps its lines.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The new field and the new option value are optional.
- 20898a9: The results of keyed calls can stay after a restart of the host.
  
  - The option `idempotency` of `ProcedureServer` gets `store`. `durableResults(store)` makes its value from an `IdempotencyStore`. A retry to a restarted host gets the first result, and the handler does not run again. Without the option, the results stay in memory only.
  - `@procedures/sqlite` gets the entry `./idempotency` with `sqliteIdempotencyStore`: the results in one table of a database, with a time to live and a limit.
  - The counter `procedures.server.idempotency.hits` counts each repeat that got the first result, by procedure and by source. The counter `procedures.server.idempotency.store_failures` counts the failures of the store.
  - A repeat of a keyed call now has its own `SERVER` span, with an event for the hit.
  
  A PATCH, as the rule for 0.x gives for a new feature.
- c8c697b: A procedure can declare the resource model of its job in `metadata.job`: the kind, the inputs that change its memory, and the package filter. `jobCallOf()` gives the typed call of an invocation from that model.
  
  The new `jobLeaseInterceptor()` runs the commands of such a procedure under a lease of the host. `headroomLease()` gives the leases of headroom, which predicts the memory, waits for room and records the peak. A host with no interceptor runs each command as before.
  
  The tools of `defineCliTool()` and `vitest.run` put the lease before their program. A command under a lease has the attribute `procedure.cli.leased`. The procedures `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.update`, `vitest.run`, `vitest.coverage` and `docker.build` have a model.
  
  A PATCH, as the rule for 0.x gives for a new feature.
- 20898a9: A nested call allocates less memory. A handler that calls no procedure makes no copy of the options of the call, and the calls with one signal share one view of the bus. With no OpenTelemetry SDK, the tracing interceptor does no work for the API. A step of `client.chain` on a host with spans allocates 12 % fewer bytes, and a direct nested call 30 % fewer.
- 613eae8: Four packages take `@mark1russell7/collections` `^0.12.6`, the range of the other packages: `@procedures/client` and `@procedures/mongo` (before: `^0.10.0`), `@procedures/fs` (before: `^0.11.1`) and `@procedures/dag` (before: `^0.11.3`). An install of these packages thus has one version of the library from them. The timer of a cache with a time to live does not keep a Node.js process alive (0.11.6), and the error of an event listener is a log record of OpenTelemetry (0.12.6).
  
  The manifest of `@procedures/dag` comes from 0.12.6. Its procedures and their schemas are equal. The README of `@procedures/collections` tells why storage, overlay and undo stay in that package.
  
  PATCH: a dependency update with no change of the API of these packages.
- 333fc00: One home for the telemetry wrapper of a package of procedures.
  
  - The new entry `@procedures/client/observed` has `createProcedureTelemetry`, `errorTypeOf`, `OBSERVED_ATTRIBUTES` and `OBSERVED_DURATION_BUCKETS`. It gives a span, a duration point and a log record for each call.
  - The packages `apps`, `pages` and `workflow` each had a copy of `observed`. They now call the new entry. Their names, their metrics and their attributes stay the same.
  - A failed call of `pages` now has an exception event with the type of the error only. The event had the message and the stack of the error before. The status of a failed call of `apps` now has the type of the error as its message.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 018ab2b: A batched HTTP call makes one trace again, also in a browser with an instrumentation of `fetch`.
  
  - The batcher keeps the active context of each call. A request of one call starts each step of its transport in that context. So an instrumentation of `fetch` starts its span in the trace of the call.
  - A request of many calls starts in the context of its first call. So the request makes no trace of its own.
  - Before, the context manager of a browser lost the context of the call between the call and the request. The `traceparent` header then carried a trace that differed from the trace in the metadata.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- 37bdbf0: `Client` records each try that it sends in the histogram `rpc.client.call.duration` of the OpenTelemetry API. A point has the procedure, the status of the try and the address of the server. A failed try also has `error.type`. With no meter provider, the client records nothing. The docs of the `tracing` option of `createProcedureHost()` name the points of the host.
- e3af251: `tracingInterceptor` records each call of a host in the histogram `rpc.server.call.duration` of the OpenTelemetry API. A point has the procedure and the status of the call, and no attribute of high cardinality. With no SDK, nothing changes.
- 9b66de8: `tracingInterceptor` follows the rule of OpenTelemetry for a server span: a caller error leaves the status of the span unset. A caller error has a code that `errorCodeToHTTPStatus` gives a 4xx status, for example `VALIDATION_ERROR`, `FORBIDDEN` or `NOT_FOUND`. The span keeps `error.type`, `rpc.status_code`, `procedure.error.code` and the exception event. A server error, an unknown code, a nested call and a client call keep the status of an error. Thus an SLO of the server spans does not count caller errors as bad calls.
- d420311: The body of a streaming handler runs in the context of its call.
  
  - The reader of a stream takes its items after the call returned. Before this change, the body of the handler thus ran in the context of the reader.
  - Now each step of the handler has the span, `request.id`, `enduser.id` and the other context keys of its call. Its log records, nested calls and `finally` block have them too.
  - With no SDK of OpenTelemetry, the stream is the same as before.
  
  A patch: the change corrects a bug and changes no type.

## 0.73.0

No changes in this release.

## 0.72.0

### Patch Changes

- 52ceba6: A process with an OpenTelemetry SDK and no registered propagator keeps the trace of each call. Before this fix, `propagation.extract` read no `traceparent` in such a process. Thus each call of the host started a new trace, against the doc of the host.
  
  When no registered propagator reads a W3C field, a W3C fallback reads and writes it: `traceparent`, `tracestate` and, on an internal call, `baggage`. The fallback registers no propagator and no context manager. A registered propagator that reads the field keeps its decision. The host accepts baggage only from a trusted caller, as before. A patch, as the rule for 0.x gives for a fix.

## 0.71.5

No changes in this release.

## 0.71.4

No changes in this release.

## 0.71.3

No changes in this release.

## 0.71.2

No changes in this release.

## 0.71.1

No changes in this release.

## 0.71.0

### Minor Changes

- 51b59ce: Tracing is a default of the procedures host, and each command of `@procedures/shell` is a span.
  
  - `createProcedureHost()` adds `tracingInterceptor` as its outermost interceptor. With an SDK of OpenTelemetry, a host call is a `SERVER` span, and a nested call is an `INTERNAL` span.
  - The option `tracing: false` of `createProcedureHost()` and `createPeer()` turns the default off.
  - A policy can already have a tracing interceptor that makes spans. Then the host adds no second one, so a call keeps one `SERVER` span.
  - `makesApiSpans(interceptor)` of `@procedures/client` tells if an interceptor makes spans of the OpenTelemetry API.
  - `runCommand` and `streamCommand` make one span for each program. Its name is the program name.
  - The span has `process.executable.name`, `process.pid` and `process.exit.code`. A failure adds `error.type` and the status `ERROR`.
  - The span never holds an argument, the environment, the working folder or the output.
  - The child gets `TRACEPARENT` and `TRACESTATE` of the span. A variable of the option `env` wins over them.
  - With no SDK, the host and the helpers make no span.
  
  The SemVer rule: a new default that adds spans changes the behaviour. Before 1.0.0, a break raises MINOR.
  
  To migrate, remove a tracing interceptor that the app adds by hand, or keep it. The host does not add a second one. Set `tracing: false` to keep the old behaviour.

### Patch Changes

- 0c2d58a: Each call that a `ProcedureServer` serves has a context with `request.id` and `enduser.id`, the common context keys of `@mark1russell7/otel-ts/context`. The SDK of otel-ts copies them to the host span, the nested spans and the log records of the call. A metric gets neither key.
  
  - `request.id`: a trusted caller keeps its value. Else the call gets a new random id. The server does not use the request id of the transport, because the caller chooses it.
  - `enduser.id`: a trusted caller keeps its value. Else the value is the id of the principal of the request. The principal of the server token is not an end user, so it gives no value.
  - A caller that is not trusted cannot set the two keys. Its baggage goes, as before (C10).
  - A nested call in the process keeps the keys of its outer call. Its own span gives its place in the trace.
  - With no SDK, the call operates as before. The extra cost is one random id and one context object.
  
  The client uses `@opentelemetry/api` only, so it writes the two keys as baggage entries. A test holds the names and the longest value equal to the keys of otel-ts. The test dependency on otel-ts goes to `^0.16.6`.
  
  This change is a patch, as the rule for 0.x gives for a new feature.

## 0.70.11

### Patch Changes

- 092ddd9: The spans of the calls follow the stable RPC semantic conventions of OpenTelemetry (`@opentelemetry/semantic-conventions` 1.45). Each client, host and nested span has `rpc.system.name` and `rpc.method`. The value of `rpc.system.name` is `procedures`. The value of `rpc.method` is the name of the procedure with dots, for example `users.get`.
  
  A client span also has `server.address` and `server.port` when the transport knows them. The `HttpTransport` and the `WebSocketTransport` read them from their URL. The new optional field `serverAddress` of a `Transport` gives them.
  
  A failed span has `error.type`. The value is the error code, else the name of the error class. A failed call with a code also has `rpc.status_code`, and it keeps `procedure.error.code`. An error item of a transport also gives the client span the status of an error. Before, only a thrown error did.
  
  Each retry of a call has the attribute `procedure.request.resend_count`: 1 for the first retry. The conventions have no RPC attribute for a retry.
  
  The span of each try is active while the transport sends. Thus a handler in the process and the instrumentation of the network become its children. With no SDK, the client makes no span, as before.
  
  This change is a patch, as the rule for 0.x gives for a new feature.

## 0.70.10

No changes in this release.

## 0.70.9

### Patch Changes

- 1818948: The procedure server has the option `exposeTo`: the expose rule of each principal. A call outside the rule gets the `NOT_FOUND` of a path with no procedure. `procedure.list`, `procedure.manifest` and each nested call of a data-driven procedure obey the rule. Thus a host can give each workspace only its own procedures.

## 0.70.8

No changes in this release.

## 0.70.7

No changes in this release.

## 0.70.6

No changes in this release.

## 0.70.5

### Patch Changes

- a580544: The new function `workspaceInput` marks a zod input field as the name of a workspace, with the access `read` or `write`. The JSON Schema of the field and the manifest then have the keyword `x-workspace`. A workflow check reads this keyword and compares each workspace input with the grants. The change adds exports and changes no export, so it is a PATCH.

## 0.70.4

No changes in this release.

## 0.70.3

No changes in this release.

## 0.70.2

No changes in this release.

## 0.70.1

No changes in this release.

## 0.70.0

### Minor Changes

- fcb8e9b: The packages take `@mark1russell7/service` `^0.13.7` in place of `^0.11.0`. Two changes of service come with it:
  
  - `run()` of service starts the OpenTelemetry context with `startNodeContext()` of `@mark1russell7/otel-ts`. The phase `flush the output` stops it. It starts nothing when `otel-ts` is not installed. It starts nothing when a part of the program registered a context first. Without `OTEL_EXPORTER_OTLP_ENDPOINT`, no span leaves the process.
  - The profile `kubernetes()` of service has the phase `flush the output`.
  
  The option `telemetry` of `runProcedureHost()` starts the SDK of the app before `run()`. That SDK registers the context first, so the host does not change.
  
  The optional peer `@mark1russell7/otel-ts` of service is `^0.11.1` or later. Each of these versions needs the OpenTelemetry SDK 3 (`@opentelemetry/sdk-trace` 3, not `@opentelemetry/sdk-trace-base` 2). The optional peer `@mark1russell7/rigor-testkit` of `@procedures/notify` also takes `^0.2.0`.
  
  The version is a MINOR: before 1.0.0, a breaking change raises MINOR. The default of `run()` changes, and the peer range of `otel-ts` gets narrower.
  
  Migration:
  
  - An app that has `@mark1russell7/otel-ts` before `0.11.1` installs `^0.16.1` and the SDK 3 packages of its entries. The README of `otel-ts` gives the packages of each entry.
  - An app that does not want the context of service gives `run: { telemetry: false }` to `runProcedureHost()`, or `telemetry: false` to `run()` of service.
  - An app with its own profile from `kubernetes()` and its own phase `flush the output` removes that phase. Service throws for a second phase of the same name.

## 0.69.10

No changes in this release.

## 0.69.9

No changes in this release.

## 0.69.8

No changes in this release.

## 0.69.7

No changes in this release.

## 0.69.6

No changes in this release.

## 0.69.5

No changes in this release.

## 0.69.4

No changes in this release.

## 0.69.3

No changes in this release.

## 0.69.2

No changes in this release.

## 0.69.1

No changes in this release.

## 0.69.0

No changes in this release.

## 0.68.19

No changes in this release.

## 0.68.18

No changes in this release.

## 0.68.17

No changes in this release.

## 0.68.16

No changes in this release.

## 0.68.15

No changes in this release.

## 0.68.14

No changes in this release.

## 0.68.13

No changes in this release.

## 0.68.12

No changes in this release.

## 0.68.11

No changes in this release.

## 0.68.10

No changes in this release.

## 0.68.9

No changes in this release.

## 0.68.8

No changes in this release.

## 0.68.7

No changes in this release.

## 0.68.6

No changes in this release.

## 0.68.5

No changes in this release.

## 0.68.4

No changes in this release.

## 0.68.3

No changes in this release.

## 0.68.2

No changes in this release.

## 0.68.1

No changes in this release.

## 0.68.0

### Patch Changes

- da6b790: The new function `permitsEffects(capability, effects)` of `@procedures/client` gives true when a capability permits the reads and the writes of `effects`. A capability without `effects` permits all effects. `permitsUpload()` of `@procedures/s3` uses it, with the same result.
- 500a6cf: The MCP server shows nine more tools. `handle.list` and `handle.close` are tools, and seven generated procedures of `@procedures/sqlite` are tools: `sqlite.openDatabase`, `sqlite.userVersion`, `sqlite.schemaVersion`, `sqlite.tableColumns`, `sqlite.addMissingColumns`, `sqlite.checkIntegrity` and `sqlite.checkpoint`. `sqlite.openDatabase` gives a handle, and the other six take it. Each MCP session has its own handles, and the end of the session closes them. `sqlite.clearDatabase` and `sqlite.snapshot` are not tools, because they destroy data.
  
  Each output field of `handle.list` and `handle.close` has a description, and the `handle` field of each handle has a description. The MCP structured output of these tools then describes each field.
  
  `@procedures/sqlite` takes `@mark1russell7/sqlite` `^0.3.11`. The doc comments of the library give a description to each output field of `sqlite.checkIntegrity` and `sqlite.snapshot`.

## 0.67.0

No changes in this release.

## 0.66.0

No changes in this release.

## 0.65.0

### Minor Changes

- ffb85af: Three limits are on by default: the depth of the nested calls, the nested calls in a call limit, and the size of a read.
  
  - Without `maxDepth`, a host refuses a nested call over the depth 64 with `FORBIDDEN` and the reason `depth`. Its handler does not start. Before, the handler started and the process wrote one warning. An explicit `maxDepth` of `invokeProcedure()`, `ProcedureServer` or `hostPolicy()` keeps its value.
  - The new option `maxDepth` of `ClientOptions` and `LocalTransportOptions` sets the depth limit of the local calls of a `Client` and of a `LocalTransport`.
  - A `CallLimit` without the field `nested` also takes the units of each nested call that it covers, as with `nested: true`. Before, it counted only the calls of a caller. The server writes no warning at the start.
  - Without `maxBytes`, `fs.read` and `fs.read.json` refuse a part over 16 MiB (16777216 bytes) with a `RangeError` and the code `ERR_FS_FILE_TOO_LARGE`. Before, the read loaded the whole file and wrote one warning. For a regular file, the error comes before the read.
  - This version removes the three warnings of the old defaults.
  
  ## Break
  
  A call that worked before can fail with a new default. Migration steps for the site and each app:
  
  1. Find each host with call trees deeper than 64. Give `maxDepth` to `hostPolicy()`, `ProcedureServer`, `invokeProcedure()`, `Client` or `LocalTransport`.
  2. Find each `CallLimit` without the field `nested`. To count only the calls of a caller, give it `nested: false`.
  3. Find each call of `fs.read` and `fs.read.json` for a part over 16 MiB. Give it a larger `maxBytes`.
  
  The warnings of the earlier patch versions show each place to change.
  
  ```ts
  const policy = hostPolicy({
    maxDepth: 256, // A deeper limit than the default 64
    limits: [{ ...writesPerTenant, nested: false }], // Only the calls of a caller take units
  });
  const log = await client.call(["fs", "read"], { path: "big.log", maxBytes: 64 * 1024 * 1024 });
  ```

### Patch Changes

- e7ec32b: `@procedures/compiler` has the new entry `./api`: the format `api-operation/1`. One document gives one operation of an HTTP API as data, and each value is a term of the formula kit of `@mark1russell7/coeval`.
  
  - `buildApiRequest(operation, input, credentials)` gives the URL, the method, the headers and the body of one call. It checks the input and the credential against their JSON Schemas, and it does not send the request.
  - `extractApiResponse(operation, response)` reads the status, the headers and the body text of the answer into a success or a failure. It does not throw.
  - `apiOperationIssues(operation)` gives the problems of the structure of a document.
  - The validator of `@cfworker/json-schema` (MIT, no dependencies) checks each schema. The `$schema` of a schema sets its draft. It is a new dependency of `@procedures/compiler`.
  - The entry imports no Node built-in, so a browser can use it.
  - The range of `@mark1russell7/coeval` goes from `^0.34.0` to `^0.38.1` in both packages, for the standard operations `STD_OPS`. The breaking steps 0.35.0 to 0.38.0 change no import of these packages.
- 4e20391: Handles in the exports generator. A parameter or an output of a class type gets a handle. Its schema has the keyword `x-procedures-handle` with the kind of the class, for example `node:sqlite#DatabaseSync`. The loader keeps the object of an output in the handle scope of the caller. It gets the object of a handle input from the same scope. A procedure that takes a handle reads `handles`, and a procedure that gives a handle writes `handles`. Thus a function that was exempt because of a class instance gets a procedure. `closeValue` of `@procedures/client` closes an object as a scope closes it.
- abf52af: Handles for the inputs of an interface. In the exports generator, a parameter of an interface takes a handle of each class of the package that is assignable to it. For example, a `SqlConnection` takes a `node:sqlite#DatabaseSync`. A parameter of a type parameter uses its constraint. An input with more than one kind has the list of the kinds in `x-procedures-handle`. `handleSchema` and `HandleScope.get` of `@procedures/client` also take a list of kinds. The manifest of `@procedures/optional` has the members of two `Result` unions in a different sequence. The schemas accept the same values.
- a2a09b7: Each WebSocket connection keeps its own handle scope. A procedure that opens an object with a state over WebSocket gives a handle, and the next calls of the same connection use it. Another connection cannot use the handle. The close of the connection and the stop of the transport close each object of its scope. The new option `handles` of `WebSocketServerTransport` sets `maxHandles` and `idleMs`. `wsFace` of the host passes it through.

## 0.64.0

### Minor Changes

- 49b516e: The packages use `@mark1russell7/service` 0.10.0 and `@mark1russell7/algebra` 0.9.
  
  This is a breaking change. Before, a timer of service work (a backoff, a retry, a time-out) did not keep a Node process alive. A script ended while such a timer waited. After this change, the process waits for the timer, as it does for `setTimeout`.
  
  - The `realClock` of `@procedures/client` worked this way before. Its timers do not change.
  - The watch timers of service (checks, the watchdog, the sweeps) do not keep a process alive.
  - The heartbeat of the WebSocket client uses `unrefClock` of service. Its timers do not keep a process alive: the socket does.
  - A new end-to-end test runs a command with `main()` of `@procedures/mark` in a script. After the command, no timer keeps the script alive.
  
  Migration: a script that must end before a pending timer of service fires stops its work first. Close each client, host and transport, or abort the call. For a timer that only watches other work, give the service a clock made with `unrefClock` of `@mark1russell7/service/clock`.

### Patch Changes

- 6f8219e: `peerModule` reads the manifest of a running peer through `procedure.manifest`. It gives a module with a stub for each entry, and each stub sends its call to the peer over HTTP. The module reads the address of the peer at each call, so a new port or token after a restart is no problem. `forwardedModule` makes the same stubs from a manifest and a call function of any transport. `HOST_NAMESPACES` names the namespaces that each host has (`client` and `procedure`): a forwarded module leaves them out by default.
- bdca30d: The warnings of the three old defaults name 0.65.0, the version that changes them. Version 0.64.0 keeps the old defaults: the depth of the nested calls has no limit, a `CallLimit` without the field `nested` counts only the calls of a caller, and `fs.read` loads the whole file without `maxBytes`.
- dfd04b7: Handles: the objects with a state of a caller. A procedure keeps an object, for example a database, in the `HandleScope` of its caller, and gives `{ "handle": "<id>" }`. Other procedures take the handle and get the object. `handleModule` adds `handle.list` and `handle.close`. Each MCP session has its own scope, and the end of the session closes its objects. The option `handles` of the MCP transport sets the count limit and the idle time limit. A peer does not forward `handle.*`.
- 7d303f3: A limit of the server can bound the calls in flight. Give the limit the policy `in-flight` of `@mark1russell7/service` 0.10.0: `{ type: "in-flight", limit, lease, retryAfter }`.
  
  - A call holds one unit of the bound until it ends: at its value, its error, the end of its stream or the stop of its reader. Then the server gives the unit back.
  - A call past the bound gets `RATE_LIMITED` before its work starts, with `retry-after` and the cause `limit`.
  - A limit with `nested: true` holds a unit of each nested call until the end of that call.
  - When a later limit refuses a call, the in-flight bounds before it get their units back at once.
  - When a shared store cannot release the units, the server writes a warning. The units then count until their lease ends.
  - Set a lease of at least the deadline of a call. A lease has no renewal.
  
  `InvokeOptions.admitNested` can give a release function. The invocation calls it one time at the end of the nested call.
- ce0d511: The dev-tools MCP server forwards the tools of running peers (`MCP_PEERS`, `mark mcp --peers`).
  
  - An entry `name=source` names a peer. A source is the base URL of the procedures of the peer, or its discovery file: a JSON object with `url` or `endpoint`, and `token`.
  - At the start, the server reads the manifest of each peer with `peerModule`, with a time limit of 5 seconds. Each procedure of the peer becomes a tool, and its calls go to the peer.
  - The server reads a discovery file at each call. Thus the calls follow a peer that starts again with a new port and token.
  - A peer that does not answer gives no tools until the next start. The server writes the reason to stderr, and `DevToolsHost.peers` gives the state of each peer.
  - The new exports of `@procedures/mcp-dev-tools` are `parsePeers`, `loadPeers`, `peerAddress`, `readDiscovery`, `DEFAULT_PEER_TIMEOUT_MS` and their types.
  - `peerModule` of `@procedures/client` has the new option `signal` for the read of the manifest.

## 0.63.0

### Minor Changes

- 3dede6e: Break: `HttpServerTransport` applies its CORS only to the base path and the paths under it. Another route of the app gets no CORS header from the transport, and its `OPTIONS` request goes to the route. Before this release, the transport sent the CORS headers on each route of the app, and it answered each `OPTIONS` request of the app. This ends the deprecation of 0.60.1.
  
  - With CORS, the preflight request of a batch at the base path itself goes to the procedure handler. The CORS of the handler answers it.
  - The routes under the base path keep the same CORS headers.
  
  Migration steps for the site and each app:
  
  1. Find each route of the app outside `basePath` that gets requests from a page on another origin.
  2. Before each such route, add a CORS function of the app. For a route with credentials, use `credentialedCors()` of `@procedures/client/node`:
  
     ```ts
     import { credentialedCors } from "@procedures/client/node";
  
     const cors = credentialedCors(["https://app.example"]);
     app.use("/auth", (req, res, next) => {
       if (!cors(req, res)) next();
     });
     ```
  
  3. For a route without credentials, the `cors` package of Express also does this work.
  4. The routes under `basePath` need no change.

## 0.62.1

### Patch Changes

- 02582c5: The tool search finds synonyms. A thesaurus of the general words of tool operations gives each word of the query its synonyms at half weight. So `remove` finds `delete`, `download` finds `pull`, and the phrase `same time` finds `parallel`.
  
  - Each synonym has its own IDF, so a common synonym does not lower the weight of a rare word of the query.
  - A document scores the best word of each term, so two synonyms in one document do not count two times.
  - The golden set of the dev tools has 20 new held-out queries, written before the first run of the synonyms. On the 48 old queries, hit5 goes from 43 to 48 and hit1 from 39 to 43. On the 20 held-out queries, hit5 goes from 16 to 19 and hit1 from 7 to 15.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The API does not change: `searchDocuments` keeps its signature and only ranks better.
- 365aad4: The tool search (the tool surface). A server with thousands of tools now gives the model three tools in place of each tool.
  
  - `@procedures/client`: the new core procedure `procedure.search` finds the procedures by words. It searches only the procedures that the host exposes. The ranking is BM25 over the key, the tags and the description. The functions `searchDocuments` and `searchWords` give the same ranking to each catalog of tools.
  - `@procedures/mcp-server`: the new option `listing: "search"` of the transport and of `createMcpHost()` lists three tools: `search_tools`, `describe_tool` and `call_tool`. The expose rule and the call policy do not change. The default `"each"` keeps the list of each tool.
  - `@procedures/mcp-dev-tools` and `@procedures/mark`: `MCP_LISTING=search` and `mark mcp --listing search` start the dev-tools server with the search listing.
  
  A list of the three tools is 1410 bytes of JSON. The list of each tool costs about 386 tokens for each tool.

## 0.62.0

### Minor Changes

- 14f61a7: Break: under the expose rule of a host, `procedure.define` makes a procedure only at an exposed path. A hidden path gets `NOT_EXPOSED`, also a free path. Before this release, a new procedure at a free hidden path was possible. This ends the deprecation of 0.60.1.
  
  - `procedure.define`, `procedure.get` and `procedure.delete` examine the path before the lookup. A free hidden path and a used hidden path get the same answer.
  - A lazy registry loads no package for a hidden path of these procedures.
  - A nested `procedure.define` gets the same rule. Under an expose rule, `procedure.load` gives each stored program at a hidden path as a conflict. The scheduler then records `NOT_FOUND` for the run of that program.
  
  Migration steps for the site and each app:
  
  1. Find each call of `procedure.define` and each stored program under a host with an expose rule.
  2. For each one at a hidden path, move the program to an exposed path. Or add its path to the expose rule of the host.
  3. Store the moved programs again with `procedure.store`. Then remove the old entries from the program store.

## 0.61.0

### Minor Changes

- f9a78f9: The MCP face puts the untrusted text of an output in envelopes at each depth of the output, also when the text comes from a nested call.
  
  - The invocation marks each output object of a procedure with `metadata.untrusted`. The mark goes with the object and does not change its value. The HTTP and WebSocket faces give the same output as before.
  - The output check of a caller keeps the marks: each object of the checked output gets the mark of the object at the same path.
  - The new exports `markUntrusted()` and `untrustedMarkOf()` of `@procedures/client` set and read the mark.
  - The MCP face finds the marked fields in the output of `client.chain`, of a procedure of `procedure.define` and of a procedure of code that gives the output of another procedure.
  - The first block of the answer has the data without these fields. The second block has their texts in envelopes. The attribute `field` of each envelope gives the path of its field, for example `pages.0.web_content`.
  - In the structured content, each text of a nested field is in its envelope, and the shape of the field does not change. Thus the structured content agrees with the output schema of the tool.
  - A field that the tool declares keeps its old form.
  
  ## Break
  
  A code caller of an MCP tool gets each nested untrusted string of the structured content in its envelope, not as the raw text.
  
  Migration for the site and each app:
  
  1. Find each MCP client that reads a nested field of the structured content, where a nested procedure declares that field untrusted.
  2. Read the text inside the envelope, or read the output of the procedure over HTTP or WebSocket, which has the raw text.
  
  ```typescript
  // Before: the raw text
  const text = result.structuredContent.pages[0].web_content[0].text;
  // After: the text is in its envelope
  const sealed = result.structuredContent.pages[0].web_content[0].text; // "<untrusted-content ...>...</untrusted-content>"
  ```
- 3eb4b59: Each network face of `@procedures/client` keeps the metadata key `auth` out of the metadata of a handler. The key holds credentials, and the credentials of a network request go to the request hook and to the token check (roadmap R18).
  
  - The HTTP face drops the key `auth` from the query, from the custom headers and from `X-Metadata`, in each case of its letters. A call of a batch gets the same rule.
  - The WebSocket server drops the key `auth` from the metadata of a request frame. The credentials of a call are those of its connection.
  - The WebSocket client drops the key `auth` from the metadata of a call that the server sends to it.
  - A local face keeps the key: a call in the process and `PortTransport`.
  
  This is a MINOR: an earlier `docs/SERVER.md` showed a handler that reads `context.request.metadata.auth?.token`, and that worked over WebSocket.
  
  Migration for a server and each app:
  
  1. A handler or a middleware reads the token from `context.request.credentials?.bearer`, not from `context.request.metadata.auth`. `docs/SERVER.md` shows this.
  2. A WebSocket client gives its token in the upgrade: `?token=<token>` in the `url` of `WebSocketTransport`, or a cookie. A token in the metadata of a call does not reach the handler.
  3. An HTTP client does not change: `createAuthMiddleware` sends the token as the `Authorization` header, and the server reads it into `request.credentials`.
  
  The WebSocket client still sends the key `auth` in its frames. This is deprecated: a later MINOR stops sending it.

### Patch Changes

- 8506442: The cache middleware and `hashOf` use `canonicalJson` of `@mark1russell7/rigor-generators` for their text (CLI-128). The two local copies of this function are removed.
  
  - **Cache keys:** two calls that differ only in a `Date`, a `RegExp`, a `Map` or a `Set` get two keys. Before this fix, the key of each of these values was `{}`. The second call got the cached response of the first call.
  - **A call with no key:** when the key generator throws, the call goes past the cache, with no read and no store. The default generator throws for a function, a symbol or a cycle in the payload or the metadata.
  - **`hashOf`:** a JSON value keeps its hash, so the hash of a manifest does not change. A value with a function, a symbol or a cycle causes a `TypeError`.

## 0.60.1

### Patch Changes

- beca782: `procedureHandler` answers the preflight request of a batch at the base path itself: `OPTIONS {base}` with `Procedures-Batch` in `Access-Control-Request-Headers`. Its CORS rule gives the answer. Before this release, the handler gave this request to the app, so a batch from a page on another origin failed.
  
  - The default of `corsOptions.credentials` of `HttpServerTransport` is the rule of `procedureHandler`: false for the origin `"*"`, and true for each other origin. Before this release, the transport also sent `Access-Control-Allow-Credentials: true` with the origin `"*"`. A browser refuses that pair for a call with credentials.
  - Deprecated: the CORS headers of `HttpServerTransport` on the routes of the app outside its base path. From 0.63.0, the transport applies CORS only to the base path and the paths under it. An app that needs CORS on its own routes adds its own CORS function.
- 6dbc47e: Deprecated: under the expose rule of a host, `procedure.define` at a free hidden path, and `procedure.load` of a stored program at a free hidden path. From 0.62.0, the define gets `NOT_EXPOSED`, and the load gives the program as a conflict.
  
  To prepare, move each such program to an exposed path, or add its path to the expose rule of the host. This note changes no code.
- 663465c: An `exclude` entry of a host policy or of a tool surface takes the patterns of `expose`: an exact key, a prefix (`shell.*`) or `*`. A prefix entry hides each procedure under the prefix. An exact key of the form before the escape of dotted names also stays valid.
- 66585f5: A host can limit the depth of the nested calls.
  
  - The new option `maxDepth` of `invokeProcedure()`, `ProcedureServer` and `hostPolicy()` is the highest depth of a nested call. The call of a caller has the depth 0.
  - A call at a larger depth gets `FORBIDDEN` with the new reason `depth`. Its handler does not start. Thus a loop of calls to one procedure stops at the limit.
  - A value that is not a whole number of 0 or more stops the call or the start of the server with a `TypeError`.
  - Without `maxDepth`, the depth has no limit, as before. The first call over the depth 64 in the process writes one warning.
  
  Migration before 0.64.0: version 0.64.0 sets the default limit to 64. A host with deeper call trees sets `maxDepth` to its own limit.
- 511d820: A time limit above 2147483647 ms (24.8 days) holds for its full time. The rule covers the timeout interceptor and the deadline of a capability. It also covers the timeout middleware of the client and the timeouts of the HTTP and WebSocket transports. Each timer uses the platform clock, and the clock arms a long time in steps. `setTimeout` alone starts such a timer after 1 ms. A limit of `Infinity` sets no timer.
- 02a7074: Each nested call of a procedure validates its own input. The option `inputValidated` applies only to the call that gets it.
- 265f41c: The warning of a limit without the field `nested` names 0.64.0, the version that changes the default to `true`.
- a87cdda: The storages of a partitioned collection close at the stop of the server.
  
  - `CollectionPartitions` gets an optional `close()`. `closeStorages()` and `stop()` of `ProcedureServer` close each partitions object one time with it.
  - `ProcedureServer.partitionHandles()` gives one dependency handle for each partitions object, with the name `partitions.<collections>`. The handle closes the partitions after the transports close.
  - The procedures host and the MCP host declare these handles next to the storage handles. The new type `McpRunnerPartitions` of `@procedures/mcp-server` is the partitions handle, and `McpServiceBuilder.dependency` takes it next to `McpRunnerDependency`. `host.dependencies` of the procedures host also gives the storages and partitions that the app adds after the construction.
  - Partitions without `close()` stay on the server, and the host closes their storages.
- 94b5f88: The HTTP face stops the read of a stream for a client without NDJSON (the "sponge" mode) when the call stops. A closed connection and `close()` stop the read, also while the stream waits for its next item. The stream gets `return()`. A cut of `close()` on an open response gives `UNAVAILABLE` (HTTP 503), not the last item. Its flag `retryable` is true only for a repeatable call before its first item, as in an NDJSON stream.
- ca23351: After `stop()` of a `ProcedureServer`, the intake stays stopped until the next `start()`, as after `close()`. A call after the stop gets the retryable `UNAVAILABLE`. `start()` opens the intake again, with a new signal.
- 84e1b25: The WebSocket face gives `return()` to the stream of a handler when the send of an item frame throws, so the `finally` block of the handler runs. The `error` frame of the call comes first. The count of the items that went out, which sets the retry flag of that error, has only the frames that the socket took.
- fe6cd23: The WebSocket server and client examine the shape of each frame before they read its fields. The server answers a frame of another shape with `INVALID_REQUEST` and the id of the frame. The client drops such a frame. `WIRE-PROTOCOL.md` gives the rules.
- e9b7551: `WebSocketServerTransport` sends each frame through one function with a flow rule.
  
  - While the send buffer of a connection holds more than `highWaterMark`, the server does not read the frames of the connection. It reads them again when the socket wrote the buffer down to the mark.
  - While the reads of a connection are paused, a frame that the socket wrote since the last ping counts as the pong of the heartbeat. Thus a peer that reads slowly stays open, and a peer that does not read closes.
  - The new option `maxBufferedBytes` is the largest send buffer of a connection. A send that finds a larger buffer ends the connection. It bounds the frames that the server sends with no request, for example `broadcast()`. It has no default.

## 0.60.0

### Minor Changes

- 3075d86: The registry examines the types of the metadata fields that the framework reads. A procedure whose field has a wrong type gets a `RegistryError` that names the field.
  
  This is a breaking change. Before, `register()` and `procedure.define` accepted a typed field with a wrong type, and 0.59.1 gave a warning. After this change, they refuse it.
  
  - The refusal names the field and the type that the field needs, for example `The field metadata.tags needs a list of strings`.
  - The option `logger` of `ProcedureRegistry` gets the errors of the registry: a listener that throws. The default writes to the console as before.
  - `register()` refuses the procedure, from code, from `procedure.define` or from a program store. A stored program with a wrong type fails its load, and the other programs load.
  - The input schema of `procedure.define` uses the same schema, so a wrong type fails the call.
  - `procedure.define` sets `generatedFrom` and `aggregation` after the metadata of the caller. Before, metadata from the caller removed these two fields.
  - A custom field keeps any value. The framework does not read it.
  
  Migration: give each typed field of the metadata the type of `ProcedureMetadata`. The error names the field, for example `The field metadata.tags has a wrong type`.
  
  | Field | Type |
  | --- | --- |
  | `description`, `title`, `deprecationMessage` | a string |
  | `tags`, `untrusted` | a list of strings |
  | `deprecated` | a boolean |
  | `effects` | an object: `reads` and `writes` are lists of strings, `idempotent` and `destructive` are booleans |
  | `stream` | an object: `unbounded` is a boolean |
  | `fsRoot` | an object: `cwd` and `refuse` are strings, `paths`, `names`, `required` and `values` are lists of strings, `program` is a boolean |
  
  For example, change `tags: "math"` to `tags: ["math"]`. A program in a store with a wrong type does not load: define it again with the correct type.

## 0.59.1

### Patch Changes

- 425ea64: The CORS of a procedure server accepts each request header of `HttpTransport` in a browser.
  
  - `HttpTransport` sends each text key of the metadata as a header of its own. Before this change, the preflight answer named only a fixed list. So a call with a key of the application, with the retry middleware (`idempotency-key`) or in a batch (`Procedures-Batch`) failed in a browser.
  - Without the option `allowedHeaders`, the preflight answer names the fixed list and each valid header name of `Access-Control-Request-Headers`. The answer also has `Vary: Access-Control-Request-Headers`, so a shared cache keeps one answer for each list.
  - With the option `allowedHeaders`, the answer names only the headers of the option, as before.
  - The fixed list also has `Procedures-Batch` and `idempotency-key`.
  - Without the option `exposedHeaders`, a page can read `Procedures-Protocol`, `Procedures-Batch` and `Retry-After`. `HttpTransport` reads the batch header and `Retry-After`.
- ea801cd: `onError` and the `logger` of a `Server` get each failure of a call one time, under each error policy, as their docs state. Before, under the default policy `"all"`, a failed procedure reached no log. A host with `onError` or `logger` gets each failure that its callers see, as the docs say.
  
  - A failure is an error with a code that is not known, or with a failure code (`HANDLER_ERROR`, `INTERNAL_ERROR`). A refusal with a known code (`NOT_FOUND`, `VALIDATION_ERROR`) and a code of `codes` go to no log.
  - The error that ends a stream and an error of a face after `handle()` go to the log too. The line is `A handler failed`, as for a handler that throws.
  - A `map` result is the decision of the host and goes to no log. Under `"coded"`, a hidden error keeps its line.
  - Without `onError` and `logger`, the console gets no new line.
- 74ddeff: The stop of a `ProcedureServer` ends a stream of a call with an idempotency key. Before, the stream lost the link to the stop when its first item came.
  
  - The cooperative abort of `drain()` and the abort of `close()` reach the stream until its last item, as on the path without a key.
  - A stream of a local caller without a signal ends at the stop, so `inFlight()` goes to 0.
  - The stream still ends with its caller.
- 6513a83: The registry gives a warning for a typed metadata field with a wrong type. Version 0.60.0 refuses such a field.
  
  - The typed fields are the fields of `ProcedureMetadata` that the framework reads: `description`, `tags`, `title`, `deprecated`, `deprecationMessage`, `effects`, `stream`, `untrusted` and `fsRoot`. A custom field keeps any value.
  - The warning comes one time for each procedure and field. It names the procedure, the field and the type that the field needs. The procedure stays in the registry, and its calls work as before.
  - The new option `logger` of `ProcedureRegistry` gets the warnings. The default writes to the console.
  
  To prepare for 0.60.0, give each typed field the type that the warning names. For example, change `tags: "math"` to `tags: ["math"]`.
- 8c69a74: A limit of the calls can also count the nested calls of a procedure.
  
  - The new field `nested` of a `CallLimit` sets the rule. With `nested: true`, the limit takes the units of each nested call that it covers, for example each step of `client.chain` and `client.parallel`. A refused nested call does not start. The procedure gets an error with the code `RATE_LIMITED` or `PAYLOAD_TOO_LARGE`, the wait in `retry-after` and the cause in `reason`. When the procedure does not catch it, the caller gets the same response as a refusal before the run.
  - `LimitedCall` has two new fields: `depth` (0 for the call of a caller, 1 or more for a nested call) and `input`. A cover, key or cost function of a limit with `nested: true` reads them.
  - A limit without the field `nested` keeps the old rule: it counts only the calls of a caller. The server writes one warning at the start for each such limit.
  - A value of `nested` that is not `true` or `false` stops the start of the server with an error.
  
  Migration before 0.61.0: version 0.61.0 changes the default to `nested: true`. Give each limit the field `nested`. Use `true` to count the nested calls, or `false` to keep the old rule. The warning then stops.
- 74ddeff: **Security fix:** a `register()` handler of a `ProcedureServer` needs the token, keeps the call limits and gets the stop refusal, as the host policy states.
  
  The handler gets the same admission as a procedure. Before, only the procedures got it.
  
  - A network request must send the token of the host policy, as the policy documents. The request hook and `authenticate` apply too.
  - The call limits apply to the route of the handler. A handler declares no effects, so a limit of the writes covers it too.
  - After `stopIntake()`, a new request gets `UNAVAILABLE`. `inFlight()` counts the call until its response, so `drain()` waits for it.
  
  A local request (`LOCAL_CREDENTIALS`) passes, as before. A client that sends the token sees no change.
- 6cc8f0e: A call that the stop of a face cuts ends with `UNAVAILABLE` on each face, as `WIRE-PROTOCOL.md` tells (CLI-48). The flag `retryable` follows the declared effects of the procedure, with the rule of the host.
  
  - A repeatable procedure (`isRepeatable`) gives the same state after a second start. Its cut call ends with `retryable: true`. A stream that sent an item ends with `retryable: false`, because a retry sends the items again.
  - The handler of another call started, so the call can have had its effect. Its cut call ends with `retryable: false`, and the retry middleware does not send it again.
  - The HTTP face: an open stream ended with `ABORTED` and `retryable: true` for each procedure. A call with a value ended with the error of its handler after the abort. Both end with `UNAVAILABLE`. A call with a value gets HTTP 503 when it is repeatable, and HTTP 500 when it is not. A value that the handler gives after the cut still goes out.
  - The WebSocket face: the server and the client send the error frame of each stopped call before the socket closes. Before, the caller got `CONNECTION_CLOSED`, and the outcome of the call was not known.
  - The port transport: `close()` sends the error of each call of the other side that it stops. Before, the other side got no frame, and its call waited for its time-out.
  - New optional members: `RequestHandler.isRepeatableCall(method)`, implemented by `ProcedureServer` and forwarded by the face handler of the host, and the option `retryableOnStop` of `writeNdjsonStream`. A handler without `isRepeatableCall` ends each cut call with `retryable: false`.

## 0.59.0

### Minor Changes

- 8f8e5b2: **Breaking change:** each listener examines the `Host` header. By default, only `localhost`, `127.0.0.1`, `[::1]` and IP addresses pass. Give each other name with `--allowed-host` or `allowedHosts`.
  
  The browser checks examine the `Host` header on each listener. Before, they examined it only on a loopback address. A server on a LAN address (`0.0.0.0`) accepted each host name.
  
  A request must name one of these hosts in its `Host` header:
  
  - A loopback name: `localhost`, `127.0.0.1` or `[::1]`.
  - An IP address, for example `192.168.1.20` or `[fe80::1]`.
  - A name of `browser.allowedHosts` of the host policy, with any letter case.
  
  A request with another name gets `FORBIDDEN` (403) with the reason `host-header-not-allowed`. A request without a `Host` header gets it too. The message of the refusal names `allowedHosts` and `--allowed-host`. `browser.allowedHosts: "*"` turns the check off.
  
  The server command and `mark --server` get the option `--allowed-host <names>`. Repeat the option, or separate the names with commas. `@procedures/server` exports `parseAllowedHosts`.
  
  Migration steps:
  
  - A server that a LAN, a proxy or a container network reaches by a name: give the name in `browser.allowedHosts` of `hostPolicy()`. Or start the server with `--allowed-host <name>`.
  - An MCP face on HTTP that clients reach by a name: give the name in `http.allowedHosts` of the face, or in `browser.allowedHosts` of the policy.
  - A server that clients reach by `localhost` or by an IP address: no change.

## 0.58.2

### Patch Changes

- 217871c: The admission examines each nested call that its caller does not declare. A procedure of code with declared effects answers for a nested call only in one case. An entry of its `metadata.calls` names the callee, and the effects of the callee are in its declaration. `checkEffects()` examines the same edges. Before, such a procedure answered for each of its nested calls, also without `calls`.
  
  Declare each nested callee of a procedure of code in `metadata.calls`. A nested call that the caller does not declare passes only when the capability permits the callee as a direct call.
  
  `examinesNestedCall()` gets the optional parameter `callee`. Without it, the function gives true.
  
  PATCH: a fix of the admission, and a new optional parameter.

## 0.58.1

### Patch Changes

- 1d47080: **Security fix:** a `register()` handler of a `ProcedureServer` needs the token, keeps the call limits and gets the stop refusal, as the host policy states.
  
  The handler gets the same admission as a procedure. Before, only the procedures got it.
  
  - A network request must send the token of the host policy, as the policy documents. The request hook and `authenticate` apply too.
  - The call limits apply to the route of the handler. A handler declares no effects, so a limit of the writes covers it too.
  - After `stopIntake()`, a new request gets `UNAVAILABLE`. `inFlight()` counts the call until its response, so `drain()` waits for it.
  
  A local request (`LOCAL_CREDENTIALS`) passes, as before. A client that sends the token sees no change.

## 0.58.0

### Minor Changes

- 11f5035: A call limit takes a cost for each call (roadmap CLI-122). The new field `cost` of `CallLimit` is a whole number of 1 or more, or a function of the call. The default is 1. A cost for each item keeps a batch within the limit.
  
  A call whose cost is over the burst or the limit of the policy gets a capacity refusal. Its code changes from `RATE_LIMITED` to `PAYLOAD_TOO_LARGE`, not retryable. The metadata gives `reason: "capacity"`, `units` and `capacity`. The HTTP face answers 413 in place of 429, with `units` and `capacity` in the body and no `Retry-After`. The HTTP client, the batch, the WebSocket and the MCP faces carry both numbers.
  
  Migration steps:
  
  1. Code that reads a capacity refusal as `RATE_LIMITED` with `reason: "capacity"` reads `PAYLOAD_TOO_LARGE`. An HTTP client reads 413 in place of 429.
  2. A store with pushes of batches sets `pushBatch` of `HybridStorage` within the capacity of the limit. A 413 with `units` and `capacity` lowers the cap of later pushes.
  3. A host with a limit of each call gives no `cost`. Its limits keep one unit for each call.

## 0.57.0

No changes in this release.

## 0.56.0

### Minor Changes

- 13996cf: The release train: the ranges of @mark1russell7/coeval, @mark1russell7/quantity, @mark1russell7/text, @mark1russell7/files change to a version outside the old range. This release has breaking changes.

## 0.55.2

No changes in this release.

## 0.55.1

No changes in this release.

## 0.55.0

### Minor Changes

- fd9c6d4: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range. This release has breaking changes.

## 0.54.1

### Patch Changes

- 13c3a8b: The cache middleware keeps its entries in `LRUCache` of `@mark1russell7/collections`, the home of the LRU cache (roadmap O98). The core removes its own `LruMap`. `LRUCache` checks the capacity and has `deleteWhere`, so the behavior does not change. A capacity that is not a positive whole number throws a `RangeError`, as before. An esbuild bundle for a browser gets 1075 more bytes of minified code, 478 bytes of gzip.

## 0.54.0

### Patch Changes

- ef8e080: `@procedures/collections` uses `@mark1russell7/collections` 0.10, and its root removes the 121 names that version 0.10 does not export (roadmap CLI-131 and CLI-113). The last release marked each of these names as `@deprecated`, with its replacement. MINOR: before 1.0.0 a removed export raises MINOR.
  
  Migration steps for the site and each app:
  
  1. Import `Optional`, `Result` and their functions from `@mark1russell7/optional`. The table gives the new names.
  
     | Old name | New name |
     | --- | --- |
     | `Option` | `Optional` |
     | `Some` | `some` |
     | `None` | `none` |
     | `Ok` | `ok` |
     | `Err` | `err` |
     | `getOrElse` | `getOr` |
     | `getOrElseResult` | `getOkOr` |
     | `mapOption` | `map` |
     | `flatMapOption` | `flatMap` |
     | `mapError` | `mapErr` |
     | `optionToResult` | `fromOptional` |
     | `resultToOption` | `toOptional` |
     | `toNullable` | `unwrap` |
  
  2. Read the values of the safe middleware (`safeList`, `safeQueue`, `safeDeque` and `safeMap`) with the field `tag`, not `_tag`. A present value is `{ tag: "some", value }`. An absent value is `{ tag: "none" }`.
  3. Import the 13 channel names (`Channel`, `select`, `timeout`, `ticker`, `pipeline`, `fanOut`, `fanIn`, `merge`, `buffered`, `unbuffered`, `channel`, `workerPool` and the type `SelectCase`) from `@mark1russell7/service/channel`.
  4. Use the retries of `@mark1russell7/service` in place of the retry names of collections.
  5. Change the second names to the names of the table. Do not nest the locked uses of `synchronized`.
  
     | Old name | New name |
     | --- | --- |
     | `unmodifiableList` | `readonlyList` |
     | `unmodifiableMap` | `readonlyMap` |
     | `unmodifiableCollection` | `readonlyCollection` |
     | `mutableListOf` | `listOf` |
     | `mutableMapOf` | `mapOf` |
     | `safe` | `safeList`, `safeQueue`, `safeDeque` or `safeMap` |
     | `reentrantSynchronized` | `synchronized` |
  
  6. The other removed names have no replacement. The `@deprecated` tag of the last release names each of them.
  
  These behaviors of the re-exported names change:
  
  - `defaultCompare` orders values of different types by type first. A sort of values of mixed types gives a different order. `1` and `"1"` are not equal.
  - `range` gives `start + i * step` at index `i`. So `range(0, 1, 0.1)` gives 10 numbers, not 11. A value that is not finite, or a `step` of 0, throws a `RangeError`.
  - `nCopies` throws a `RangeError` when `n` is not a safe integer of 0 or more.
  - A full `boundedList` with `drop-oldest` drops the last element at `insert(0, x)`, as `unshift(x)` does.
  - A full `boundedDeque` with `drop-oldest` drops the last element at `addFirst`.
  - An expired entry of `ttlMap` is not in `size`, `getOrUndefined` or the iteration.
  - An evented layer gives no event for an element that a layer below refused.
  
  `@procedures/dag` and `@procedures/client` use the range `^0.10.0` too. Their exports do not change. These behaviors of `@procedures/dag` change:
  
  - With `failFast: false`, `executeDAG` does not start a node whose dependency failed. The node gets a skipped result, and `DAGResult.skippedNodes` has its id. To start each node, as before, give the option `skipDependents: false`.
  - `dag.traverse` with `continueOnError` does not start the visit of a package whose dependency failed or was skipped. Its result has `skipped: true` and a `reason` with the error of the dependency. Before, the traversal visited such a package.
  - A caller of `dag.traverse` with `continueOnError` that reads `visited` or `skipped` finds the dependents of a failed package in `skipped`.
- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.

## 0.53.1

### Patch Changes

- 84f0c78: The mongo store limits its change reads and its passes of the views with `semaphore()` of `@mark1russell7/collections`, the home of the semaphore. The behavior does not change: the permits go to the callers in FIFO order.
  
  The class `Semaphore` of `@procedures/client` is deprecated. Use `semaphore(permits)` of `@mark1russell7/collections` in its place. Its `run(task)` replaces `withPermit(fn)`, and its `acquire()` gives the release function. The next MINOR break of `@procedures/client` removes the class.
- abf290c: `hostPolicy()` takes the option `trustBaggage`, and `procedureServerOptions()` gives it to the `ProcedureServer` (C10). A host made from a policy can now trust the baggage of more callers.

## 0.53.0

### Patch Changes

- bc98f77: `isW3cIds()`, `parseTraceparent()`, `newTraceId()` and `newSpanId()` check the ids with `isValidTraceId()` and `isValidSpanId()` of `@opentelemetry/api` (decision D7 of otel-ts). The results do not change. An id of only zeros is not valid, and `isW3cIds()` still refuses uppercase digits, as W3C Trace Context requires.
- 11d9084: The browser entry exports `electronPortOf` and the type `MainPortLike`. The function gives the `PortLike` of a `MessagePortMain` of Electron, whose listener gets an event with the message in `data`. An Electron app can delete its own adapter.
- d28ccb5: Each handler runs in the context of OpenTelemetry of its caller (roadmap item C10 of otel-ts). Thus its logs, metrics, spans and nested calls carry the ids of the trace of the caller, also on a host with no tracing interceptor.
  
  - `ProcedureServer` makes the remote span of the `traceparent` and `tracestate` of the metadata the parent of the handler. It uses the `baggage` of the metadata only from a trusted caller: a local request, a request with the token of the server, or a request that the new option `trustBaggage(request)` names. For another caller, the handler runs with no baggage, also when the HTTP instrumentation of an SDK read a `baggage` header.
  - The MCP face puts the keys `traceparent`, `tracestate` and `baggage` of the `_meta` of a tool call into the metadata of the call. Over Streamable HTTP, the headers with these names apply when `_meta` does not have the key.
  - `mark` sends the environment variables `TRACEPARENT`, `TRACESTATE` and `BAGGAGE` with its call, as the metadata keys `traceparent`, `tracestate` and `baggage`.
- 735cfcf: A call with no active span continues the trace context that the caller gave in its metadata (roadmap item C19 of otel-ts). Before, with an SDK, the client span of such a call started a new trace, and the propagator wrote that trace over the `traceparent` of the metadata. Thus `mark` in a program with an SDK lost the trace of its variables `TRACEPARENT` and `TRACESTATE`: the baggage came to the handler, but its spans and logs were in another trace. An active span is still the parent when there is one, and each try reads the trace context of the caller, not the trace context of the try before it.
  
  The unit tests of `@procedures/mark` use the propagation gate of rigor-testkit on the two entries of `mark`: the MCP face and the CLI call to the CLI server. Each call of the gate runs in the root context, so only the carrier of the entry (`_meta`, or the environment variables) takes the context. The gate found this fault.
- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.

## 0.52.5

### Patch Changes

- 25a5f44: The calls of a client and the invocations of a host use the context of OpenTelemetry (roadmap item C8 of otel-ts, decisions D5 and D6).
  
  - `@procedures/client` now depends on `@opentelemetry/api`. The API does nothing until a program registers an SDK, for example with `startNodeTelemetry()` of `@mark1russell7/otel-ts/node`.
  - With an SDK, each try of a call is a client span of the API. The registered propagator writes `traceparent`, `tracestate` and `baggage` into the metadata, with the mark of an internal call. The propagator of otel-ts sends the baggage only on a call with this mark.
  - With an SDK, `tracingInterceptor` takes the span ids from a span of the API: a host span for a call of a host, an internal span for a nested call. The handler runs in the context of its span. The host reads no baggage from the metadata.
  - With no SDK, the behavior does not change: the W3C code of R16 operates.
  - The new option `apiSpans: false` of `tracingInterceptor` turns the spans of the API off. `metricsInterceptor` uses it.
  - `tracestate` and `baggage` are in the default CORS headers, and the cache key does not use them.
  - The W3C exports of `tracing/traceparent.ts` are `@deprecated`. A later MINOR removes them, when the site and each private application register an SDK.

## 0.52.4

No changes in this release.

## 0.52.3

### Patch Changes

- db1bcaa: Fixes of the weekly audit of 2026-11-08:
  
  - `@procedures/client`: the batch reader of the HTTP client goes on after the abort of a call with a full buffer. Before, the reader waited with no end, and the other calls of the batch waited too.
  - `@procedures/client`: a subscriber that joins after a publish gets the new value of an object that changed and is published again. Before, it could get the text of the first publish.
  - `@procedures/client`: a lazy registry loads no package for a request that the server refuses, or for a path outside the expose rule of the face. A lazy registry warns about at most 1000 paths that are not in its index.
  - `@procedures/client`: an `exclude` entry with a plain dot hides a path whose segment has a dot, as the encoded key does.
  - `@procedures/mongo`: a full answer keeps each item when the stored ids are not strings. A change stream that stops in a split event opens again before the event, and joins all its fragments.
  - `@procedures/restic`: an `sftp:` location with a part after an `@` that starts with `-` gets a refusal.
  - `@procedures/cli-run`: the doc of `cli.run` tells that a value that starts with `@` goes to `mark` as it is.

## 0.52.2

No changes in this release.

## 0.52.1

No changes in this release.

## 0.52.0

No changes in this release.

## 0.51.0

### Patch Changes

- 0c3bfa3: A server encodes an event once for each topic, not once for each subscriber. The WebSocket and the NDJSON transports put the same text in the frame of each connection.
  
  Before this change, one event cost subscribers x event bytes of encode work. The text of each frame stays byte-equal to the text before this change.
  
  A source can publish the same object again after a change. That publish is a new event, and its frames encode the new value.

## 0.50.0

### Minor Changes

- 54cdb34: The live state has two limits of bytes: `maxTopicBytes` for each topic, and `maxBytes` for all topics.
  
  The product of the earlier limits is more than 64 GiB, so they did not bound the memory of a host. The defaults are 1 MiB for a topic and 64 MiB for a state.
  
  The bench `live-limits` set the defaults in run 42152574477, on hosts with a heap limit of 4,496,293,888 bytes (4.19 GiB). A full topic at 1 MiB kept 1,075,659 bytes of heap. A full state at 64 MiB kept 68,842,177 bytes, 1.53 percent of that heap. With the earlier limits, 261 full topics filled the heap. A set that adds bytes above a limit gets `FORBIDDEN` with the reason `write-not-allowed`. A set that makes a value smaller goes. The getter `bytes` gives the bytes of the values, as JSON.
  
  A value from another host has the same limits. A value that does not fit is not kept, and the old value of its key ends with the reason `expired`.
  
  Migration: find the hosts that keep more than 1 MiB of values on one topic, or more than 64 MiB in all. Each of them sets `maxTopicBytes` or `maxBytes` in the option `live` of `EventPublisher`.

## 0.49.1

### Patch Changes

- a11008a: A stream of `invokeProcedure` reads its items in the same time at any count of streams that share one signal. Before, each read of an item added a listener to the signal of the call and removed it again. Node examines each listener of a signal at each add, so a publish to n subscriptions with one signal cost n x n. With this change, each stream derives its own signal one time with `AbortSignal.any`. The server faces give each call its own signal, so the change helps the callers in one process that share a signal. An abort of the shared signal still ends each stream.

## 0.49.0

### Minor Changes

- a1aedc5: The release train: the ranges of @mark1russell7/collections change to a version outside the old range.

### Patch Changes

- bf0aa79: A write over the size limit of the remote no longer stops the offline queue of `HybridStorage` (CLI-108).
  
  - A batch that the remote refuses, or that is too large, goes again as one write for each id. Only the bad write leaves the queue, and its siblings reach the remote.
  - A write of one id that is too large leaves the queue at once, and the writes behind it go on. The hook `onDropped` gets its id and value with the new reason `too-large`.
  - The new option `isTooLarge` tells which error is too large. The default is the code `PAYLOAD_TOO_LARGE`.
  - The `hello` of the WebSocket server tells its limit `maxPayload`. The client refuses a larger call alone with `PAYLOAD_TOO_LARGE`, and the other calls of the connection go on. Before, the server closed the connection, and each pending call failed.
  - The HTTP server reads and drops up to 64 MiB of a body over the limit. So the client gets the answer 413, not a reset of the connection.
  
  Breaking change: the type `DroppedWrite["reason"]` has the new member `"too-large"`. To migrate, add a case for `"too-large"` to each `switch` over the reason. A refused batch no longer drops its good siblings.

## 0.48.2

### Patch Changes

- 08beec5: A write that a write in flight holds back reaches its subscribers with no later write. `StorageChanges` has a new optional field `held`. The docs state that a result gives each write at least one time. They name the two cases of a second time. A read of the log with no change does not move the `since` of the next event, so the events keep their chain.
- 48b7127: The writes of a collection that end while a change read runs share the next read. A write still resolves after its event is on the bus. Before this change, each write under sustained load had its own read, so the replies fell to one for each read.
  
  This change does not close the fault of a store under overload with a subscriber (CLI-102). On one run at 100 writers, the replies were 38.2 percent of a copy with no subscriber, and the pass line is 70 percent. So the change read must leave the queue of the writes.

## 0.48.1

### Patch Changes

- 2d7edae: Add live state. The option `live` of `events` gives a host the procedures `live.set`, `live.snapshot` and `live.leave`. They keep keyed values in memory on a topic. A key ends at its expiry, at the close of its connection or at a leave call. A window joins the changes of a topic. `liveView()` is the reader. PATCH: new exports and new procedures that a host turns on, and no existing result changes.
  
  An overload fault stays open in this release: CLI-102, https://github.com/mark1russell7/client/pull/444. It applies to a collection store with change events on and a subscriber. Change events are on by default. When writes arrive faster than the store serves them, the replies of the writes fall far behind. Live state does not use this path.

## 0.48.0

### Minor Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- c839add: The release train: the ranges of @mark1russell7/coeval, @mark1russell7/quantity, @mark1russell7/collections, @mark1russell7/cue change to a version outside the old range.

### Patch Changes

- 06088f9: `EventBusOptions` has a new option `fanOut`. With it, a channel with more handlers than `fanOut.sliceSize` delivers after `emit()` returns, in slices, so one event does not hold the event loop. Without it, nothing changes. `DefaultEventBus` has a new method `drained()`.
- 71f9c6e: The middleware folds use `compose` of `@mark1russell7/collections/layers`. The order of the middleware does not change, and the public API does not change. `@procedures/client` has a new dependency on `@mark1russell7/collections`.

## 0.47.2

### Patch Changes

- 0650616: Security fix. `tokenMatches` accepted an empty presented token when the expected token was empty, so a server with `token: ""` admitted a request with an empty bearer. An empty expected token now matches nothing, so `token: ""` means "refuse each network request". The comparison now loops over the presented token, so its time depends only on what the caller sent, as its doc comment says. `MCP_HTTP_TOKEN` set and empty is now an error at the start of the HTTP face, because the server otherwise started with no token. PATCH: the change affects only a server that is open by mistake.
- ae1e3fd: Shorter doc comments.
- f1ece74: Neutral names in comments.

## 0.47.1

### Patch Changes

- f845c6d: `segmentsToTopic()` builds its text in a loop and makes no array. `decodeSegment()` returns a segment without `%` at once. The keys of paths and topics stay the same.

## 0.47.0

### Minor Changes

- 2f0c7b0: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.
- ad70c38: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.
- 47819c6: The release train of 2026-11-02: the ranges of `@mark1russell7/coeval` change from `^0.15.0` to `^0.17.0`. In coeval 0.17.0, `conforms` has a new truth for `formula.if`, `formula.and` and `formula.or`.

### Patch Changes

- c9125a8: `HttpServerTransport` has the new method `inFlight()`. It gives the number of requests in progress, open streams too, as `WebSocketServerTransport.inFlight()` does. The change is additive.
- 335728b: `encodeSegment()` returns a segment without `.` and `%` at once, without a replace with a callback. The keys of paths and topics stay the same.
- d987202: A call of `mark` loads only the packages of its path (roadmap O93). `ProcedureRegistry` gets an optional resolver, `resolve(path)` and `loadAll()`. `createLazyRegistry()` makes a registry that loads a package at the first lookup of one of its paths. A procedure that reads or writes the registry gets each package first. The manifest of `mark` (version 3) has the packages of each command. The packages `ws` and `cli-table3` load at their first use. The sync methods of the registry and the eager registries do not change.
- 45a737f: `newTraceId()` and `newSpanId()` take their random bytes from one pool of 4096 bytes, and use a table for the hex digits. Before, each id called `getRandomValues` for 8 or 16 bytes. The ids keep their form. Each random byte goes to one id only.
- d77e9e8: The entries `.`, `./browser` and `./procedures` export `mathProcedures`, the math procedures under `client` (roadmap O95). A bundle that registers only these gets no other core procedure. The error policy of a server reads the known codes from `ErrorCode` and `ERROR_CODES`, not from `ERROR_REGISTRY`, so a bundle of the server gets no copy of the error texts. A test makes sure that both sets of codes are equal. `isKnownErrorCode` does not change.
- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.

## 0.46.0

### Minor Changes

- 10dcc3c: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

## 0.45.0

### Minor Changes

- 70b2245: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- fbb50fa: `httpFace()` and `wsFace()` of `@procedures/peer` take two optional options, `narrowing` and `expose`. With them, a host serves a read-only face for a browser next to its full faces. This change is additive. Thus it is a PATCH of the client group (decision D13).
  
  - `narrowing` is the narrowing of `mcpFace({ narrowing })` (CLI-43). The face adds it as one more source of the narrowing key. The server applies the meet of all the sources, so a header of the caller cannot make the face wider.
  - `expose` is a list of patterns, a tool surface or a function, as `hostPolicy({ expose })`. The server meets it with the rule of the host, for the call and for each nested call. A path outside it gets `NOT_FOUND`.
  - `@procedures/client` exports `faceRules()`, the one helper of these rules. `mcpFace()` of `@procedures/mcp-server` uses it too.
  - `ServerRequest` has the optional field `expose`: the expose rule of the face that took the request. A face sets it, not the caller.
  - A face without these options serves the same calls as before.
- 845902b: The new procedure `client.trace` runs the steps of a `client.chain` program one at a time. It gives one row for each step, with the result of the step. The result of each step equals the result of the same step in `client.chain`. A step that can write does not start: its row is `not-run` with the reason `writes`.
  
  Each call of `client.trace` asks for a capability without writes, so the capability also refuses a nested write. Thus `client.trace` changes nothing, also through a face with no limits. The input field `upTo` stops the run after a step, and `sampleLimit` cuts the arrays of each row. The kernel hook `onStep` of `runControl()` gives the result of each step of a chain.

## 0.44.0

### Minor Changes

- 19b7a25: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- 4dada47: The server, the host and each server transport take a logger (CLI-87). This change is additive. Thus it is a PATCH of the client group (decision D13).
  
  - `@procedures/client` exports the type `Logger`: `log(level, message, fields)`, with the levels `debug`, `info`, `warn` and `error`. The `Logger` of `@mark1russell7/service` has the same shape.
  - `Server`, `ProcedureServer`, `HttpServerTransport`, `WebSocketServerTransport` and `McpServerTransport` take the option `logger`. A transport without its own logger uses the logger of its server.
  - The fields of each line hold its context: the transport, the procedure, the request ID and the error.
  - `onError` of the server gets a third argument, `{ logger }`. When the server has a logger, the logger also gets the error.
  - `createProcedureHost({ logger })` of `@procedures/peer` gives the logger to its server and to each face. `HostFaceContext.logger` gives it to a face factory.
  - `writeLog()` writes one line to a logger, or to the console when there is no logger.
  - Without a logger, the console output does not change.

## 0.43.0

No changes in this release.

## 0.42.0

### Minor Changes

- 226ae02: `createHTTPStatusError()` gives the codes of `ERROR_REGISTRY`, as `httpStatusToErrorCode()` does. The retryable flag of `isRetryableStatus()` agrees with `ERROR_REGISTRY` (O74). This change is a break of the client group (decision D13).
  
  `HttpTransport` uses these values when the body of an error response has no string code, for example the response of a proxy. A body with a string code keeps its code and its flag.
  
  The codes that change:
  
  | Status | Old code | New code | Old retryable | New retryable |
  |---|---|---|---|---|
  | 408 | `REQUEST_TIMEOUT` | `TIMEOUT` | true | true |
  | 500 | `INTERNAL_SERVER_ERROR` | `INTERNAL_ERROR` | true | false |
  | 599 | `HTTP_NETWORK_CONNECT_TIMEOUT_ERROR` | `HTTP_NETWORK_CONNECT_TIMEOUT` | true | true |
  
  The retryable flags that change. The code of each status stays the same.
  
  | Status | Code | Old retryable | New retryable |
  |---|---|---|---|
  | 421 | `MISDIRECTED_REQUEST` | false | true |
  | 425 | `TOO_EARLY` | false | true |
  | 501 | `NOT_IMPLEMENTED` | true | false |
  | 505 | `HTTP_VERSION_NOT_SUPPORTED` | true | false |
  | 506 | `VARIANT_ALSO_NEGOTIATES` | true | false |
  | 508 | `LOOP_DETECTED` | true | false |
  | 510 | `NOT_EXTENDED` | true | false |
  | 511 | `NETWORK_AUTHENTICATION_REQUIRED` | true | false |
  
  - 408 stays retryable: the server did not read the full request, so the call did not start. The entry `TIMEOUT` of the registry has the status 504 and `retryable: false`, because the deadline of that call passed.
  - 500 is not retryable: the call can have had its effect.
  - A status without an entry in the registry keeps its name from `HTTPStatusToCode`, for example `NOT_MODIFIED` for 304. A server error (5xx) without an entry stays retryable.
  - `HTTPStatusToCode` stays as the names of the statuses. This release removes the `@deprecated` marks of O72 from three of its names.
  - The retry middleware of the client reads the `retryable` flag. Thus it retries a 421 and a 425 without a code in the body. It does not retry a 500, 501, 505, 506, 508, 510 or 511 without a code in the body.
  - `HybridStorage` of `@procedures/store` reads the flag in its default `isUnavailable`. A 500 without a code in the body does not make the storage offline at this time. The queued write stays at the head of the queue, and the next push sends it again.
  
  Migration steps:
  
  - Each app: search the code for `REQUEST_TIMEOUT`, `INTERNAL_SERVER_ERROR` and `HTTP_NETWORK_CONNECT_TIMEOUT_ERROR` as string error codes. Change them to `TIMEOUT`, `INTERNAL_ERROR` and `HTTP_NETWORK_CONNECT_TIMEOUT`.
  - Each app: do not change `HTTPStatus.REQUEST_TIMEOUT` and the other members of the `HTTPStatus` enum. They are numbers, not error codes.
  - Each app: examine each retry rule that reads the `retryable` flag of an error. Such a rule sees the new flags of the tables. To retry a 500 of a proxy, give the retry middleware a `shouldRetry` function that matches the code `INTERNAL_ERROR`.
  - Each app with `HybridStorage` over HTTP: to make a 500 of a proxy offline again, give an `isUnavailable` option that also matches the code `INTERNAL_ERROR`.
  - The site (`packages/site`): no step. It does not match on the three old codes, and it has no retry rule for a status.
  - An app: do the steps of each app in its dev host and in its client code. Then examine the retry rules of its HTTP requests to the procedures server.
  - An app: do the steps of each app.
  - An app: do the steps of each app in each client of `@procedures/client` that it has.
- e4cb0cf: The release train: the ranges of @mark1russell7/algebra, @mark1russell7/service change to a version outside the old range.

### Patch Changes

- 7ca9953: A batch of calls in one HTTP request (roadmap CLI-32). Refer to "A batch of calls" in WIRE-PROTOCOL.md.
  
  - `procedureHandler` and `HttpServerTransport` take `POST {base}` with the header `Procedures-Batch: 1` and the body `{"calls": [{"id", "path", "input", "headers", "metadata"}]}`. The answer is one NDJSON stream. Each item is a frame that names its call: `response`, `item`, `done` or `error`. Each call goes through `handle()` as a call of its own. Thus the request hook, the token check, the limits and the error policy apply to each call.
  - The new option `batch` (`HandlerBatchOptions`: `maxCalls`, default 64, and `concurrency`, default 8) sets the limits. The default is on. `batch: false` turns batches off.
  - `HttpTransport` has the new option `batch` (`HttpBatchOptions`), default off. With it, the `POST` calls that start in the same turn of the event loop go in one request. Calls with other secret headers go in another batch. A server without batches gets each call alone.
  - SemVer: PATCH. Before 1.0, a backward-compatible feature raises PATCH. A request without the new header gets the same answer as before, and the client option is off by default.

## 0.41.1

### Patch Changes

- 69cee92: The error codes of the HTTP client agree more with `ERROR_REGISTRY` (the deferred findings of the invariants audit of O70).
  
  - `ERROR_REGISTRY` and `ErrorCode` have the codes `STREAM_ENDED` and `METADATA_TOO_LARGE` of `HttpTransport`. `STREAM_ENDED` is retryable, and `METADATA_TOO_LARGE` is not. At this time, `isKnownErrorCode()` gives `true` for the two codes, so a server with `expose: "coded"` shows their message.
  - When a status has no entry in `ERROR_REGISTRY`, `createHTTPStatusError()` takes the code from `HTTPStatusToCode`. Three of these codes are deprecated as error codes. The next MINOR of the client group replaces them with codes of `ERROR_REGISTRY`:
    - 408: `REQUEST_TIMEOUT` becomes `TIMEOUT`, with `retryable: true`.
    - 500: `INTERNAL_SERVER_ERROR` becomes `INTERNAL_ERROR`, with `retryable: false`.
    - 599: `HTTP_NETWORK_CONNECT_TIMEOUT_ERROR` becomes `HTTP_NETWORK_CONNECT_TIMEOUT`, with `retryable: true`.
  - This release does not change a code or a `retryable` flag of the fallback.

## 0.41.0

### Minor Changes

- fc52431: The release train: the ranges of @mark1russell7/coeval change to a version outside the old range.

### Patch Changes

- 37deb07: The client packages use the path codec in more places (roadmap O70).
  
  - `@procedures/client`: the key of `defaultKeyGenerator()` uses `methodName()`. A path of one segment has the key of its operation, not `.operation`. The errors of `registerModules()` and `procedure.delete` give the path with `pathToKey()`.
  - `@procedures/peer`: the discovery call makes its method with `pathToMethod()`.
  - A type test makes sure that `createCacheMiddleware()` needs `methods`.

## 0.40.0

No changes in this release.

## 0.39.0

### Minor Changes

- 55d1e4d: Each face refuses a request above its size limit with the code `PAYLOAD_TOO_LARGE` (roadmap CLI-85). The transport contract suite found the faces that did not.
  
  - `@procedures/client`: the HTTP handler answers a body above `bodyLimit` with the code `PAYLOAD_TOO_LARGE` and the status 413. Before, the code was `INVALID_REQUEST`. A caller that compares the code of a 413 with `INVALID_REQUEST` must compare it with `PAYLOAD_TOO_LARGE`. This change of behavior is a minor change.
  - `@procedures/client`: when a server closes a WebSocket with the close code 1009 (a message above its limit), each pending call of `WebSocketTransport` fails with the code `PAYLOAD_TOO_LARGE` and `retryable: false`. Before, the error had no code.
  - `@procedures/client`: the new entry point `@procedures/client/testing` has the transport contract suite: `describeTransportContract(face, runner)`, `clientCaller()`, `mcpCaller()` and the collection storage `LogStorage`. A face of the procedures server in another package or in an app runs the same cases as the faces of the client. The suite imports no test runner: give it `{ describe, it, afterEach, expect }` of Vitest. This new entry point is a minor change.
  - `@procedures/mcp-server`: the Streamable HTTP endpoint reads the body of a request in a session with `maxBodyBytes`. A body above the limit gets the status 413 with the code `PAYLOAD_TOO_LARGE`. Before, the SDK refused it without a code.
  
  Migration:
  
  - A caller that reads the code of a 413 from the HTTP handler compares it with `PAYLOAD_TOO_LARGE`, not `INVALID_REQUEST`.
  - A caller of `WebSocketTransport` that retries each failed call stops at `retryable: false`. A call above the limit of the server fails the same way each time.
  - Apps: no step, unless one of them compares the code of a refused large request with `INVALID_REQUEST`.

## 0.38.0

### Patch Changes

- c6fba49: The keys of procedure paths go through the codec of `@procedures/client` (roadmap CLI-84). A path without `.` and `%` in a segment keeps the same key, so only such segments see a change.
  
  MINOR (breaking, pre-1.0): for a segment with `.` or `%`, two keys that callers can see change. If it is not clear whether a change is breaking, the release treats it as breaking.
  
  - `@procedures/cli-kit`: the key of a `format` hook is `pathToKey(path)`. A caller sets this key. For the path `["a", "b.c"]`, the key was `a.b.c`, and it is now `a.b%2Ec`.
  - `@procedures/lib`: the `key` of each procedure of the ecosystem scan is `pathToKey(path)`. The scan gives this key over the wire. For the path `["a", "b.c"]`, the key was `a.b.c`, and it is now `a.b%2Ec`.
  
  The other changes are fixes:
  
  - `pathToKey()` accepts a `readonly string[]`.
  - `@procedures/llm`: a procedure tool reads its key with `keyToPath()`, so `a%2Eb.c` names the path `["a.b", "c"]`.
  - `@procedures/mcp`: the cache key of a tool is `pathToKey(path)`. Before, `["a.b", "c"]` and `["a", "b", "c"]` had the same cache key. The cache is in the process, so no stored data changes.
  - `@procedures/mcp-server`: the message about two procedures with one tool name gives the keys of the paths.
  
  No stored key and no topic changes. The storage keys and the topics already used the codec (roadmap CLI-75).
  
  Migration:
  
  - A caller of `cli-kit` with a `format` hook for a path with a dotted segment writes the key in the encoded form, for example `a.b%2Ec`.
  - A reader of the ecosystem scan that splits a `key` on `.` uses `keyToPath(key)`.
  - Apps: no step, if their procedure paths have no segment with `.` or `%`.

## 0.37.0

No changes in this release.

## 0.36.0

### Minor Changes

- f1fae86: The publisher of the remote events filters the change events of a collection row by row, with the rule of its rows (roadmap CLI-78). Thus a principal with a rule of the rows can subscribe to a topic of a collection. It gets only the ids of the rows that it can read.
  
  MINOR (breaking, pre-1.0): this change has a new default. Before, each subscriber got each id of an event, and `withheld` named the rows that the rule refused. With this change, a row that the rule refuses is not in the event of that subscriber. Before 1.0.0, a changed default raises the MINOR.
  
  - The rule is `admission.admit` of `createCollectionProcedures()`. The reads apply the same rule. The publisher finds it in the registry of the call, so it also filters the events of other publishers on the topic.
  - A changed row that the rule admits stays in `changed`. A changed row that the rule refuses, and a deleted row, go to `deleted` only when the rule admitted the row before the change. The subscriber does not get the id of a row that it could not read.
  - The rule examines the rows of the event: the row after the change, from the change log, and the row before the change. While a subscriber has a filter, each write of the procedures reads the rows before it with one `getBatch()`. The publisher does not read a storage.
  - When the event has no image of a row, or the rule fails, the subscriber gets a hint without ids and without `since`. It then reads the changes through the rule of the reads.
  - An event with `reset: true` and an event without ids pass, without ids.
  - When the subscriber can read no row of an event, it gets no event. Its next event gets the `since` of the last event that it got, so it applies the next delta without a read. The `seq` of the events counts only the events that the subscriber gets, so the subscriber sees no gap.
  - With values, an event has only the values of the rows that the rule admits. `withheld` names only the rows that the output filter of the host (`admitItem`) refused.
  - The new optional `admission.admitsAll(invocation, partition)` tells that a subscriber reads each row of its partition. The events of that subscriber then pass as before, with no filter and no read before a write.
  - At a re-check after a change of the rights (`rightsChanged()`, roadmap CLI-44), each subscriber with a filter gets a `reset` hint, so it reads its rows again. A subscriber whose `admitsAll` changes at a re-check also gets a `reset` hint.
  - A delta of `changes` gives only ids that the caller can read. Before, it put the id of each refused row in `deleted`. A delta with a refused row or a deleted row becomes a full answer (`full: true`) of the admitted rows. The copy of the caller then drops each other row. When `admitsAll` admits the caller, the delta stays as before.
  - `admittedStorage()` has a new optional parameter `partition`. `admitsAll` gets it.
  - The rules get an invocation of the collection, not the call of `events.subscribe`. It has the principal, the capability, the metadata and the signal of the subscription. Its path is the path of `changes`, and its input has the partition of the topic. Thus a rule that reads `invocation.input.partition` works for the events too.
  - `rightsChanged(change, scope)` of `EventPublisher` has a new optional parameter `scope`: `{ collection?, partition? }` or a list of them. Each field is a name or a test of the name, for example a test of each partition of a tenant. A test that throws matches.
  - With a scope, only the topics of the scope with a filter get a `reset` hint and a new `admitsAll`. Without it, the change touches each topic, as before. The source `recheck.rightsChanges` can give a scope to its listener too. The new types are `RightsScope` and `RightsScopes`.
  - New exports: `withHintImages(event, images)`, `hintImagesOf(event)` and the types `HintImages` and `HintRowState`. A publisher of change events, for example a watcher of a change stream, gives the rows before and after the change. Without them, a subscriber with a filter gets a hint without ids.
  
  Migration:
  
  - A subscriber that read `withheld` to find the rows that the rule refused: these rows are not in the event. A row that the subscriber read before the change and that the rule refuses after it comes as a delete.
  - A reader of `changes` with a rule of the rows: apply a full answer as a replacement of the copy. The sync of `@procedures/client-store` does this. A full answer comes after each delete, so give `admitsAll` to the principals with full rights.
  - A host whose `allow` of `events.subscribe` refused a principal with a rule of the rows can admit it.
  - A host with full rights for some principals: give `admission.admitsAll`. Without it, the publisher examines each row of each event for each subscriber. Also, each write reads its rows before the change while such a subscriber is open.
  - An app: give `admitsAll` for the principals that read a whole partition. Then admit the principals with a `when` condition in `allow`.
  - Other apps: no change, if their collections have no `admission.admit`. Then their events do not change.

## 0.35.1

### Patch Changes

- 9f0405d: `watchStorageChanges()` publishes the change stream of a `MongoDocumentStorage` collection as collection hints, and `versionOfStored()` gives the version of a raw stored document (roadmap CLI-77).
  
  PATCH: the change only adds exports and new optional options, and keeps each behavior of 0.35.0 (the watcher is not released yet). Before 1.0.0, a new feature raises the PATCH. The fixed group shares one version, so this rides the next release (0.35.0 when it is not out yet).
  
  - `versionOfStored(doc, form?, partition?)` gives the version that `storage.versionOf(id)` gives for a stored document: `_seq` as text, `0` for a document without `_seq`, and `undefined` for a tombstone or a document without an id. It gives the value that `versionOf()` reads.
  - `watchStorageChanges(storage, publish, options?)` watches the change stream of the collection. It publishes each change on the topic of the collection procedures, `collectionChangeTopic(name, partition)`, with the partition from `storage.form.partitionOf()`. The event is a `CollectionChangeEvent` without `since` (a hint), with the id in `changed` or `deleted` and the version of the item in `versions`. A tombstone and a delete are deletes. It returns `{ ready, stop() }`.
  - With `ownWrites: "skip"` (the default), the watcher skips the events of the writes of this process through the storage, because the collection procedures publish them already. Each write of the storage notes its sequence numbers while a watcher is open. `ownWrites: "publish"` publishes each change.
  - With `rawWrites: "adopt"` (the default), the watcher gives a raw write a new `_seq` through the write path of the storage, so `changes(since)` has it. It reads from the event alone whether a write is raw. It gives back the storage fields and the partition fields that a raw replace took, and never changes a field of the item. The write matches only the state that the event saw, so one of two racing watchers wins and the other does nothing. The event of that write publishes the hint with the new version; a raw write does not carry its old version. The adoptions of a watcher wait in one bounded queue, one at a time, in batches that take one block of numbers. The watcher keeps the ids of the raw writes that do not fit in a full queue or whose last try failed (up to 10,000), and adopts them again when the queue is empty, with the documents then. A failure that can go away tries again after the backoff. A failed last try, a second failure, or an id over that limit gives the partition a reset hint. The adoption is exact only with `changeStreamPreAndPostImages`. With the images before the change (`changeStreamPreAndPostImages`), a raw delete becomes a tombstone; without them, it is a hint without a version. A prune of tombstones publishes nothing. `rawWrites: "ignore"` writes nothing and publishes a hint without a version. A read-only user gets the same hint, with one log.
  - With `sweep` (on by default with `rawWrites: "adopt"`), the watcher adopts each document without `_seq` after each gap, in pages of the index of `_id`. `sweepAtOpen: true` (off by default) also sweeps when the stream opens: the first watcher on a legacy collection adopts every legacy document, and the next delta of every subscriber is the whole collection. A document that the sweep cannot place goes to the log once, and the next sweeps leave it.
  - `ready` rejects when the first open fails with an error that does not go away (a single server, a refused access, a wrong option). The watcher asks the server with `hello` first, so on a single server `ready` rejects at once. The watcher tries again after other errors.
  - After an error of the stream, the watcher opens it again after a backoff (`backoff`, on the injected `clock`), from the resume token of the last event. When the server does not know the token any more, or the collection was dropped or renamed, it publishes a reset hint (no ids, `reset: true`) on the plain topic, on each partition of the counters, on each partition that it saw, and on each channel of the bus of the collection. The option `gapPartitions` adds more.
  - `@procedures/client`: `CollectionChangeEvent` has the new optional field `versions`, `[{ id, version }]`: the version of each changed item, as `versionOf(id)` of the storage gives it. A publisher that knows the versions sets it. The new optional field `reset`: `true` tells the subscriber to read the collection in full, with `changes` and no `since`. PATCH: new optional fields of an output type, and before 1.0.0 a new feature raises the PATCH.
  - `@procedures/store`: `EventsChangeFeed` reads `versions` and `reset` of an event, and `HybridStorage` does a full pull for a hint with `reset: true`. PATCH: a fix, so that a store does not miss the changes of a reset.
  - `storageChangeOf(change, form?)` reads the change of an item from a change event, for an app that watches the collection itself.
  - Fix: `ViewMaterializer` leaves `_seq` and `_tomb` of a source out of the content of a row, before the hash. A row is no write of a storage, so the watcher of the target does not read it as a raw write. The other fields of the source stay in the row.
- f5c2407: PATCH: a new optional option whose default keeps the old behavior. The error policy of a server (roadmap CLI-80).
  
  - The new option `errors` of `Server` and `ProcedureServer` tells what an error tells the caller. A host gives it with `serverOptions`. `Server.handle()` applies it, so each face sends the same error: HTTP, WebSocket, MCP and a message port.
  - `expose: "all"` is the default. Each error goes to the caller as before.
  - `expose: "coded"` sends an error with a known code as it is. Each other error goes to the caller as `INTERNAL_ERROR` with the message `internal error` and its real retryable flag. It keeps only the metadata keys of the new option `keepMetadata`: by default the trace keys `traceparent` and `tracestate`. The server gives the real error to `onError`, or to `console.error` without `onError`.
  - A known code is a code of `ERROR_CODES` or of `ERROR_REGISTRY`, for example `NOT_FOUND` or `CONFLICT`. The new function `isKnownErrorCode(code)` does this check. `ECONNREFUSED` and a numeric code of MongoDB are not known codes.
  - The option `codes` adds the codes of the application that go out as they are, for example `QUOTA_EXCEEDED`.
  - The codes `OUTPUT_VALIDATION_ERROR` and `NO_OUTPUT` tell of a failure of the server, so `"coded"` hides them, with `INTERNAL_ERROR`, `HANDLER_ERROR` and `UNKNOWN`.
  - The server applies `map(error, { path, transport })` first, with the real error of its own class. Its result goes to the caller as it is, with its `retryAfterMs` and its conflicts. `undefined` gives the error to `expose`.
  - The policy applies to an error before a stream and to the error that ends a stream. A nested call of `ctx.client` keeps the real error.
  - The new optional field `transport` of `ServerRequest` names the face of a request. The HTTP, WebSocket, message port and MCP faces set it.
  - The last-resort catch of each face applies the same policy when `handle()` throws. This is true for the HTTP, WebSocket, message port and MCP faces, and for the tracked call of a host (`@procedures/peer`). The new function `lastResortError(handler, error, request)` and the new optional method `RequestHandler.exposeError()` do this. The logger gets each hidden error one time.
  - The new types are `ServerErrorPolicy`, `ExposedError` and `ErrorCall`. The new exports are `exposeError`, `lastResortError`, `HIDDEN_ERROR_MESSAGE` and `DEFAULT_KEPT_METADATA`.
  - An MCP result for an unknown tool has `_meta` with the code `NOT_FOUND`.

## 0.35.0

No changes in this release.

## 0.34.0

### Minor Changes

- d4376c2: A path segment with a dot or a `%` comes back the same after a trip over the wire (roadmap CLI-75).
  
  Before, the method name of `["collections", "e2e.tabs", "find"]` was `collections.e2e.tabs.find`. The server read it back as four segments, so the call got `NOT_FOUND`. In this release, each segment encodes `%` as `%25` and then `.` as `%2E` before the join:
  
  - `pathToMethod(["collections", "e2e.tabs", "find"])` gives `{ service: "collections.e2e%2Etabs", operation: "find" }`, and `methodToPath()` gives the same path again.
  - `pathToKey()`, `keyToPath()`, the body path of an HTTP request and `server.call` use the same encoding.
  - The topic of a collection without a partition encodes the name too: `collectionChangeTopic("e2e.tabs")` gives `collections.e2e%2Etabs`. The topic of a partition already encoded the name (roadmap CLI-42).
  - The decode accepts `%2E` and `%2e`, and it keeps each other `%` sequence. A topic must have the canonical form.
  - A segment without `.` and `%` keeps its text. Thus the method names and the topics of such names do not change.
  
  The new exports `encodeSegment()`, `decodeSegment()`, `segmentsToTopic()` and `topicToSegments()` do the encoding. Use them. Do not join or split the segments yourself.
  
  Two collections thus do not have the same topic, and `ProcedureServer` accepts a storage of `a.b` next to partitions of `a` (before, roadmap CLI-57 and CLI-70 refused the two together). `CollectionTopicCollisionError` is deprecated, and no server throws it. A later release removes it.
  
  MINOR (breaking, pre-1.0): a name with `.` or `%` gets a new method name, a new registry key and a new topic. The MCP tool names do not change.
  
  The procedures `fs.read.json` and `fs.write.json` have the paths `["fs", "read", "json"]` and `["fs", "write", "json"]`. Before, their paths were `["fs", "read.json"]` and `["fs", "write.json"]`. With the encoding, those paths get the key `fs.read%2Ejson`, so the key `fs.read.json` of the callers does not find them. With three segments, the method name, the key and the MCP tool name stay the same.
  
  The command line of `mark` reads the longest path that names a procedure. Thus `mark fs read json a.json` starts `fs.read.json`, and `mark fs read notes.txt` starts `fs.read`.
  
  Migration:
  
  - Upgrade the clients and the servers of a name with `.` or `%` together.
  - A caller or a stored program that names the path as the list `["fs", "read.json"]` uses `["fs", "read", "json"]`, and `["fs", "write.json"]` becomes `["fs", "write", "json"]`. The text name `fs.read.json` and the MCP tool name `fs_read_json` do not change.
  - There is no D13 alias at the old list paths. No consumer uses the list form, and an alias would give the MCP tool name `fs_read_json` twice.
  - A host whose `expose`, policy or limit pattern names such a path in text uses the encoded form, for example `collections.e2e%2Etabs.*`.
  - An `mcpExclude` entry, an `expose` deny entry or a limit entry in the old raw form, for example `collections.e2e.tabs.drop`, does not match. The check compares the encoded key, so the procedure becomes visible, or the limit does not apply. Write each such entry in the encoded form, for example `collections.e2e%2Etabs.drop`.
  - A subscriber of a dotted collection uses `collectionChangeTopic(name)`. The raw topic `collections.a.b` is the topic of the partition `b` of `a`.
  - An app: read the collection of a topic with `collectionTopicPartition(topic)`, not with a pattern, for example `/^collections\.([^.]+)\./`.
  - Other apps: no change, if their collection names have no `.` and no `%`.

### Patch Changes

- fa1a61a: Less boilerplate in each procedure definition (dedupe review F1, tracker item O58).
  
  PATCH (pre-1.0): this change adds exports and deprecates names. It removes no export and changes no behavior.
  
  - `@procedures/client` has the new export `typed<T>()`. It is the one pass-through schema that gives only the type `T`.
  - `@procedures/client` has the new export `definePackage(name, procedures, requires?)`. It gives `{ module, register }` and registers nothing at the call. The new type `PackageDefinition` is its result.
  - `zodAdapter` is deprecated. `input()` and `output()` take each Standard Schema and infer its type, so a zod schema goes in directly.
  - `typedAnySchema` and `outputSchema` are deprecated. Use `typed<T>()`. They give the same pass-through schema.
  - The procedures of the packages give their zod schemas to `input()` and `output()` directly. The `.build() as AnyProcedure` casts are gone. The schemas, the types of the exports and the validation do not change.
  - `mark procedure new` writes `.input(<Name>InputSchema)` and `.output(<Name>OutputSchema)`, without `zodAdapter`.
  
  Migration:
  
  - Apps: no change at this time. The deprecated names work until the next MINOR.
  - Before the next MINOR, replace `zodAdapter<T>(schema)` with `schema`. To keep the check of a schema against a type, write `const schema: z.ZodType<T> = ...`.
  - Before the next MINOR, replace `typedAnySchema<T>()` and `outputSchema<T>()` with `typed<T>()`.
  - A parse-only object (`{ parse }`) in `zodAdapter` becomes a Standard Schema with a `~standard` property.

## 0.33.0

No changes in this release.

## 0.32.0

No changes in this release.

## 0.31.0

No changes in this release.

## 0.30.0

No changes in this release.

## 0.29.0

No changes in this release.

## 0.28.1

### Patch Changes

- 345c740: Fixes of the low findings of the second code audit (roadmap O57).
  
  - `client.min` and `client.max` use a loop. A spread of a long array as arguments overflowed the stack.
  - The cache middleware: a call that waits for the same call in flight follows its own abort signal. An abort gives `ABORTED` at once.
  - The WebSocket server: a request that ends late does not delete the stream credit of a newer request with the same id.
  - The batch executor removes its listener from the signal of the batch when each call ends. A long-lived signal kept a listener for each call.
- 984c13b: The guard of `$regex` counts the ways of a nested repetition with a fixed count (weekly audit 2026-10-25).
  
  PATCH: a fix of the guard of 0.28.0 (decision D33b). That guard permits a bounded repetition only when it has at most 1000 ways to match. It counted a repetition with a fixed count, for example `{9}`, as one way. Thus `((a|a){9}){9}` passed with 2^9 ways, but it has 2^81 ways, and V8 takes hours on a string of 80 `a` characters.
  
  Now each repetition multiplies the ways of the part inside it. The guard refuses `((a|a){9}){9}` and `((a?){9}){9}`. A pattern with few ways still passes, for example `((?:a|b){3}){3}` and `(\d{1,3}\.){3}\d{1,3}`.
  
  Migration: the apps do not turn `$regex` on, so they need no change.
- 21dc858: Fixes for the security findings of the second code audit (roadmap O55).
  
  PATCH: bug fixes and additive options. Each fix refuses only an input that the documentation does not give. A caller that uses the documented behavior sees no change. A request to a loopback, private or link-local host still works, with a deprecation notice. Version 0.29.0 refuses it.
  
  - `procedure.delete` and `procedure.define` of `@procedures/client` obey the expose rule of the host, as `procedure.get` does (R17). `procedure.delete` does not find a hidden procedure, and `procedure.define` refuses to replace one with `NOT_EXPOSED`. A new procedure at a free path stays possible, as before. Before, a caller could remove or replace a hidden procedure that the host defined.
  - The task store of `@procedures/mcp-server` keeps a task without a session (stdio, an SDK transport) apart from the HTTP sessions, both ways. Before, each HTTP session could list, read and cancel such a task.
  - `restic.run` of `@procedures/restic` refuses each input that lets the caller choose a program for restic to start: `--from-password-command`, `--password-command2`, an extended option that sets `sftp.command`, `sftp.args`, `rclone.program` or `rclone.args` (each spelling), an sftp or rclone repository whose host or remote starts with `-`, and a positional argument that starts with `-` after a last flag without a value. Before, only `--password-command` was refused.
  - `@procedures/http` exports `createHostFetch(options)`: a `fetch` for GET requests through the host policy, with the options of `createHttpModule()`. It also exports `httpSettings(options)`. The deprecated option `warnOnRefusal` keeps a refused host working: the process gets one `DeprecationWarning`, and the request goes through the global `fetch`.
  - `weather.forecast` of `@procedures/weather` sends its request through `createHostFetch()` with `warnOnRefusal`. A `baseUrl` on a loopback, private or link-local address still works, with the warning `PROCEDURES_WEATHER_PRIVATE_HOST`. `createWeatherModule({ fetch })` gives another `fetch`, for a server of the host on such an address.
  - `@procedures/geo` and `@procedures/ics` add `createGeoModule({ fetch })` and `createIcsModule({ fetch })`. Their default stays the global `fetch`, because their roots run in a browser. A refusal of the host policy keeps its code and its reason. The refusal of `ics.fetch` does not name the feed address.
  - `@procedures/bundle-assistant` exports `mcpHostModules`: the modules of `geo` and `ics` with `createHostFetch()` and `warnOnRefusal`. A refused host gets the warning `PROCEDURES_GEO_PRIVATE_HOST` or `PROCEDURES_ICS_PRIVATE_HOST`. The bundle keeps the default modules, so `mark` and the site load it next to `geo` and `ics` as before.
  - The dev-tools server of `@procedures/mcp-dev-tools` gives the `mcpHostModules` of each bundle to `createRegistry()` before the bundles. In one call, the first module of a name counts. Thus `geo.geocode`, `geo.route`, `weather.forecast` and `ics.fetch` of the dev-tools server go through the default host policy.
  
  A host that sends `weather.forecast`, or the bundle's `geo` tools, to a server on a private address can remove the warning now. It gives a `fetch` that allows the server: `createWeatherModule({ fetch: createHostFetch({ allow: ["10.0.0.5:8080"] }) })`. This `fetch` refuses each other private host now, as 0.29.0 does by default.

## 0.28.0

### Minor Changes

- 06694d7: The guard of `$regex` refuses more patterns that can take an exponential time (roadmap O56, audit finding 11).
  
  MINOR: a break (decision D33b). 0.27.8 gave the notice. A host that turned `$regex` on with a `queryPolicy` can now get `VALIDATION_ERROR` for a pattern that passed before. The default policy does not permit `$regex`, so a host without a `queryPolicy` sees no change.
  
  Before, the guard refused only a repeated group with an unbounded repetition inside, for example `(a+)+`. V8 still took an exponential time for `(a|a)*$`, `(a|aa)+$`, `(a{2,3})+` and `(a{1,50}){1,50}`. Now a group that repeats more than one time is refused when it can match the same text in more than one way:
  
  - It holds a repetition without a bound, for example `(a+)+`, and now also `(a+){9}` and `(\w+\s){2}`. The reason stays "repeats a group that repeats without a bound".
  - It holds a repetition of variable length, for example `(a{2,3})+` or `(a?a?)+`. The reason is "repeats a group with a repetition of variable length".
  - It holds alternatives that can start with the same character, for example `(a|aa)+` or `(\d|\w)+`. With the flag `i`, `a` and `A` are the same character. The reason is "repeats a group with alternatives that can start with the same character".
  
  A bounded repetition with at most 1000 ways to match passes, for example `(\d{1,3}\.){3}`. Alternatives that start with different characters pass, for example `(?:foo|bar)+` and `(?:[a-z]|-)+`.
  
  Migration: the apps do not turn `$regex` on, so they need no change. A host that turns it on and gets the new `VALIDATION_ERROR` writes the pattern without the ambiguity. For example, write `(?:a|b)+` for `(a|ab|b)+`, and write the repetitions out, `\w+\s\w+\s` for `(\w+\s){2}`.

## 0.27.8

### Patch Changes

- 1834a5e: Fixes for the correctness findings of the second audit pass (roadmap O56).
  
  PATCH: bug fixes. A caller that used the documented behavior sees no change.
  
  - `server.call` of `@procedures/peer` with `address` closes the connection that it makes for the call: after a success, an error and an abort. Before, each call left its client, its entry in the map of the connections and, with WebSocket, an open socket.
  - `parseIcs()` of `@procedures/ics` ignores the properties of a component inside an event. Before, the UID and the SUMMARY of a VALARM (Apple and iCloud give each alarm a UID) replaced those of the event.
  - EXDATE and RECURRENCE-ID of an event with a TZID now name an occurrence by its date in that zone. Before, the occurrences were compared by their date in UTC, so an evening event in a zone west of UTC kept its excluded occurrence and showed its override next to the original. `exdates` and `recurrenceId` hold dates in the zone of `tzid`: a value in UTC or in another zone changes to it.
  - `select()` of `@procedures/collections` withdraws the receives of the cases that lose, and `merge()` keeps no receive on an input while it waits for its reader. Before, each case that lost took the next value of its channel and dropped it, and `merge()` dropped about half of the values. `select()` now also gives a value that is `undefined` (a `Channel<void>`). New: `AsyncQueue.waitTake()`, `Channel.waitReceive()` and the optional `wait` of a `SelectCase`. `merge()` takes the inputs in turn.
  - `shell.run` of `@procedures/shell` refuses an encoding that `Buffer` does not know at the validation of its input. `runCommand()` gives a failure result and `streamCommand()` throws, before they start the program. Before, the decode threw in the listener of the child, which ended the host, and the call never settled. Each encoding that worked before still works.
  - `getTree()` of `ProcedureRegistry` in `@procedures/client` no longer writes into the stored procedures. When a path is a procedure and also the namespace of longer paths, its node is a namespace, and the procedure is at the key `""` of that node. Before, a longer path wrote its segment into the stored procedure of the shorter path (a segment such as `handler` replaced its handler), or replaced the namespace.
  
  Notice of the next MINOR: it makes the ReDoS guard of `$regex` in the collection queries of `@procedures/client` stricter. The guard will refuse a pattern with a variable or overlapping repeated group, for example `(a|a)*` or `(\w+\s){2}`. Write such a pattern without the repeated group, for example `\w+\s\w+\s`. Only a host that turns `$regex` on sees the change.

## 0.27.7

No changes in this release.

## 0.27.6

### Patch Changes

- d322bef: Fixes for the findings of the first code scan (roadmap O54).
  
  PATCH: bug fixes. A caller that used the documented behavior sees no change.
  
  - The route of `HttpServerTransport` now matches each character of `basePath` only as itself. Before, the route escaped only `/`, so a backslash or another special character of a regular expression in the base path changed the paths that the route took, and a parenthesis made the constructor throw. The test in `route.test.ts` pins this.
  - `betterAuthHandler()` and `createBrowserAuth()` of `@procedures/better-auth` remove the slashes at the end of `basePath` and `baseURL` with a loop, not with a regular expression. A long base path now takes linear time.
  - `@procedures/llm` removes the slashes at the end of `baseUrl` with a loop. `parseAnswer()` removes a code fence around the answer with a small parser, not with a regular expression. The results for each valid answer stay the same, and a long answer now takes linear time.
  - `mark` reads a number and a negative number with regular expressions that have one match for each text. The numbers that `mark` takes stay the same, and a long run of digits now takes linear time.
  - `procedure.new` of `@procedures/procedure` escapes each special character of a variable name in its search for the array of the procedures. It reads the names of an import without a regular expression that takes polynomial time on a long run of spaces.
  - The lockfile now resolves `zod` 4.6.7 and `body-parser` 2.4.0 (through `express`), which fix two published advisories. The dependency ranges do not change.

## 0.27.5

No changes in this release.

## 0.27.4

### Patch Changes

- 8970a1e: The credentials of a network request have the connection of its socket (CLI-71). Thus the request hook (`principalOf`), `authenticate` and `ProcedureServer.admission()` can find the caller from its TCP peer. A host can find the local process of a caller from this peer.
  
  PATCH: a new optional field and a new optional input. Before 1.0, a feature that is compatible with the old API is a PATCH. A hook that does not read the field sees no change.
  
  Added:
  
  - `Credentials.connection`, of the new type `RequestConnection`: the `remoteAddress`, the `remotePort`, the `localAddress` and the `localPort` of the socket, as frozen plain data.
  - Each field of `RequestConnection` is optional. A Unix socket and a named pipe have no ports, and a socket that closed has no addresses.
  - The optional `socket` of the request of `requestCredentials()`. With it, the credentials have the connection. Without it, the credentials stay as before.
  
  Changed:
  
  - The HTTP face (`procedureHandler`, `HttpServerTransport`) sets the connection on the credentials of each request.
  - The WebSocket face sets it on the credentials of the upgrade (`admits()`) and of each call over that connection.
  - The MCP HTTP face sets it on the credentials of the one admission of each HTTP request. The admitted credentials keep it. A tool call uses them, and the server does not do the checks again for it (CLI-2b).
  - With a handler without `admission()`, the MCP HTTP face gives each tool call the credentials of its HTTP request, with the connection. Before, the face read the same headers and query again from the request information of the SDK, without the connection.
  - A local request has no connection: a call in this process, MCP over stdio or a message port.
  - An SDK transport of the application (`sdkTransport` of `McpServerTransport`, for example the legacy SSE transport of the MCP SDK) gives no connection. The SDK gives only the headers and the URL of each request, not its socket.
  
  Notes:
  
  - The connection comes only from the socket. It does not come from `X-Forwarded-For` or `Forwarded`. Behind a proxy, the peer is the proxy. Thus a request hook that trusts the connection there sees the proxy.
  - The key of the idempotency cache has the principal (audit s21). When the principal comes from the connection, two callers behind one address can have one principal. Then a call of one caller can get the cached result of a call of the other caller with the same idempotency key.
  - The admitted credentials and their identity (CLI-2b) do not change. A copy of the admitted credentials still goes through the checks.

## 0.27.3

No changes in this release.

## 0.27.2

### Patch Changes

- 7bc4c6d: Fixes from the audit s21.
  
  PATCH: bug fixes. A caller that used the documented behavior sees no change.
  
  - A stream that its reader closes before the first item now ends. An async generator ignores a `return()` before its first `next()`, so no wrapper of the stream ran its end. Thus an HTTP request without `Accept: application/x-ndjson` for a stream without an end (`NOT_ACCEPTABLE`) stayed in flight, so `drain()` and `stop()` waited for their deadline. It also kept its storages in use, so `useStorage(..., { close })` waited for its grace. The subscription of `events.subscribe` kept its listeners on the bus. Now each wrapper on the path of the server (`ProcedureServer`, the invocation, the timeout and the tracing interceptors) gives the `return()` to its source and runs its end. The tests in `unbounded.test.ts`, `use-storage.test.ts` and `interceptors.test.ts` pin this.
  - The idempotency cache of `ProcedureServer` now keeps the results of each principal apart. Before, its key was the procedure and the idempotency key alone. Thus a caller with the idempotency key of another principal got the result of that call, and its own write did not run. A second try of one principal still gets its first result. The test in `idempotency.client.test.ts` pins this.
  - `server.start` of `@procedures/server` now starts only the `mark` CLI: `dist/bin.js` or `dist/cli.js` of `mark`. Before, it took each running script whose name ends in `cli.js`, so a start in `procedure-server` started `procedure-server`. The test in `procedures.test.ts` pins this.

## 0.27.1

### Patch Changes

- 146d38e: The kernel `@mark1russell7/coeval` goes from `^0.5.0` to `^0.6.3` in `@procedures/client` and `@procedures/compiler`.
  
  PATCH: a dependency update with no change that a caller can see.
  
  - Since coeval 0.6.3, the kernel gives a `Failure` of the host its own error value, without a cause. The client now keeps a `Failure` that a procedure throws as the cause of that error value. Thus `client.exec()`, `runProgram()`, `client.tryCatch` and `client.parallel` give the same `Failure` and the same message `<code> <reason>` as with coeval 0.5. The tests in `program.test.ts` pin this.
  - In coeval 0.6.3, an attribute of the standard tree that holds `undefined` no longer reads as `#N/A`. The world of a program has no standard tree, and its names are plain objects. Thus a `$ref` gives the same result as before.
  - In coeval 0.6.0, `mergeMachines` refuses a name that two machines define, unless the later machine names it in `replaces`. The client does not merge machines.
  - The declarations of `PROGRAM_WORLD`, `programMachine()`, `documentAt()` and `ProgramDocument` use the coeval types `World`, `Machine`, `Key` and `Json`. These types have no change. The types that `Machine` reaches get only new optional fields. The public API snapshot has no change.

## 0.27.0

### Minor Changes

- 7eac8b5: Each request of each face has one check of its Host header, one check of its origin and one check of its credentials (CLI-2b). Before, the MCP HTTP face compared the token itself, next to the token check of the server. The peer also kept its own token, host and origin functions.
  
  MINOR: a breaking change before 1.0. Some refusals of the MCP HTTP face change, and some options of the MCP face stop with an error (decision D13).
  
  Added:
  
  - `ProcedureServer.admission(credentials)` admits a network request one time. It uses the request hook (`principalOf`), the token check and the authenticate function. It gives the admitted credentials and the principal, or `UNAUTHORIZED` with a message.
  - A call with the admitted credentials gets the principal and the narrowing of the admission. The server does not do its checks again for it. A copy of the admitted credentials goes through the checks.
  - The optional method `admission()` of `RequestHandler`, and the type `Admission`. The handler of a face of `createProcedureHost()` gives `admission()`.
  
  Changed:
  
  - The MCP HTTP face admits each HTTP request one time with `admission()` of its server. This applies to `initialize`, a tool call, the GET stream and the DELETE of a session.
  - Each tool call of the request uses the admitted credentials.
  - A request that the request hook refuses gets 401 with `WWW-Authenticate` at once. Before, such a client opened a session and listed the tools. Only each tool call got `UNAUTHORIZED`.
  - The request hook operates for each HTTP request of the MCP face, also for a request without a tool call. A tool call adds no operation of the hook.
  - On the MCP HTTP face, the request hook and the authenticate function operate one time for each HTTP request. Their request has an empty method, the id `admission`, no payload and no metadata. Thus a hook must not use the method, the payload or the transport of the request.
  - `admits()` and `identify()` give the same shape of request, with the ids `connection` and `identify`. The doc comments of `PrincipalOf` and `authenticate` tell this.
  - An error of the request hook gives 401 with `UNAUTHORIZED`, as before. The code of the error, for example `UNAVAILABLE`, and its retry flag are not in the answer.
  - A refusal of the token stays 401 with `UNAUTHORIZED`, the same message and the same `WWW-Authenticate` header.
  - The token of `faces.http` of `createMcpHost()` becomes the token of the policy. The server checks it. Two different tokens in the policy and in `faces.http` stop the host with an error.
  - `McpServerTransport` refuses `httpOptions.token` with an error at `start()`. Give the token to the server.
  - `mcpFace({ token })` with a token that is not the token of the policy stops the factory with an error.
  - `mcpFace()` stops with an error for a handler without `admission()` when the policy has a token or a request hook. Thus no request gets to the tools without a check.
  - `guardMcpRequest` does only the browser checks. The option `token` is removed from `McpRequestGuardOptions`.
  - `guardMcpRequest` has no point of creation. Thus the first call with a `token` option throws a `TypeError` that names the migration. Each later call with it gives a refusal with the status 500 and the same message, without an error. Each request stays refused, and the log of the app gets one error.
  - `McpGuardResult.status` can also be 500, with the code `INTERNAL_ERROR`. Before, it was only 401, 403, 405 or 415. A caller that switches on `status` must handle 500.
  - The MCP face takes `browser.allowedOrigins` of the policy as it is: a list, `"*"` or a function. Before, the face took only a list, and it ignored `"*"` and a function.
  - With `"*"`, the MCP face sends no CORS header, as the HTTP face. A request with a cookie still needs a named origin (CSRF).
  - A server with a request hook trusts the cookies of each request by default (`ambientCredentials: "always"`). On such a server, `"*"` permits no other origin, also for a request without a cookie.
  - The peer has no request checks of its own. Its origin rule (a loopback origin, or an origin of the list) is data for the browser checks of the core. The internal file `peer/security.ts` is removed. It was not an export.
  
  Deprecated:
  
  - `HttpTransportOptions.token` of `@procedures/mcp-server`. Give the token in the policy: `policy.token` of `createMcpHost()`, or `hostPolicy({ token })`.
  - `McpFaceOptions.token`. Give the token only in the policy of the host.
  
  Migration:
  
  - A host with `faces: { http: { token } }`: no change. To prepare for the removal, move the token to `policy: { token }`.
  - A caller of `new McpServerTransport(server, { httpOptions: { token } })`: give the token to the server, `new ProcedureServer({ token })`. Remove `token` from `httpOptions`.
  - A caller of `guardMcpRequest(req, { token })` for a listener of its own: remove `token`. Then admit each request with `server.admission(credentials)`, and refuse it with 401 when `ok` is false. Until you do this, the first request throws a `TypeError`, and each later request gets 500.
  - A caller of `mcpFace({ token })`: remove `token`, and give it in `hostPolicy({ token })`.
  - A face of your own that gives `mcpFace()` a handler of its own: give the handler `admission: (credentials) => server.admission(credentials)`.
  - An MCP client that a request hook refuses gets 401 at `initialize`. Give it valid credentials for each HTTP request.
  - The site: no change. It has no MCP host, and it used no function of `peer/security.ts`.
  - An app: no change. Its dev host has only the HTTP and WebSocket faces of `createProcedureHost()`. Each request of these faces had one check before.
  - An app: its `mcpFace()` on the procedures host uses a session hook for each HTTP request. In the accounts mode, a request without a session gets `ANONYMOUS`. Thus an MCP client without a session gets no 401 at `initialize`.
  - An app: in the mode `on` (`AUTH_MODE=on`), a request without a tenant token gets 401 at `initialize`. Before, the client opened a session and listed the tools, and each tool call got `UNAUTHORIZED`.
  - An app: accounts that are not ready (the error `UNAVAILABLE` of the hook) give 401 at `initialize`, with `WWW-Authenticate: Bearer`. Before, `initialize` passed, and each tool call got `UNAUTHORIZED`. An MCP client can start its OAuth discovery on this 401.
  - An app: outside the accounts mode, the policy has `allowedOrigins: "*"`. The MCP face takes it, as the HTTP face does. A request with a cookie still needs a named origin. With the default `ambientCredentials: "always"` of its request hook, `"*"` permits no other origin.
  - An app: to keep only the own origin on the MCP face, give `mcpFace({ allowedOrigins: [] })`. Its MCP host over stdio has no change.
  - An app: no change. Its procedures host has only the HTTP face, and its MCP host has only stdio and SDK faces.
  - `mark mcp --http --token` and `@procedures/mcp-dev-tools`: no change for a client. The token is the token of the server, and the server checks each HTTP request one time.

## 0.26.2

No changes in this release.

## 0.26.1

No changes in this release.

## 0.26.0

### Minor Changes

- a16af64: Changed: a program runs on the kernel of coeval (`@mark1russell7/coeval` `^0.5.0`, roadmap item M14, coeval decision D13). The program format and its rules do not change.
  
  - The range `^0.5.0` of `@mark1russell7/coeval` has the kernel fixes of 0.4.1 to 0.4.3 (the narrowing of capabilities in `check()`, the place of a compile throw and of a waiting runner, the step parts after a failed `let`, `#DEPTH!` for an endless recursion, unknown `ops.*`/`ext.*` names in `check()`, `docEquals()` on dates and maps). The types of the client that name coeval types stay the same, with one addition: `Machine`, the type that `programMachine()` gives, has the new optional member `known` (coeval 0.4.3). `World`, `Key`, `Json` and `EvalError` do not change.
  
  - `desugarProgram()` changes the `$proc` form into a run document of coeval, and one run of the kernel runs it (`runProgram()`). `client.exec()`, `client.execStream()`, `hydrateInput()`, `prepareRootCall()`, `executeRef()`, the control-flow procedures and the body of a defined procedure use this run.
  - Each call of a program is an effect. The client does it with `client.call()`, so `invokeProcedure()` stays the authority for the admission, the validation, the interceptors and the exposure rules of each call. A failed call throws the same error as before, with its message and its code.
  - The logic of `client.chain`, `client.parallel`, `client.conditional`, `client.and`, `client.or`, `client.map`, `client.reduce` and `client.tryCatch` is a runner of the kernel. The procedures keep their registrations and their schemas.
  - The envelope form reads its envelopes with the helpers of coeval. Its literal stays `{ "type": "literal", "value": x }`, as in 0.23.0, and `toEnvelopeProgram()` writes this form. The type `"lit"` (the kind of the kernel, coeval D12) is an alias: `{ "type": "lit", "value": x }` is also a literal.
  - New exports: `runProgram`, `runDocument`, `runControl`, `runOperand`, `programMachine`, `PROGRAM_WORLD`, `desugarProgram`, `desugarInput`, `desugarControlValue`, `originOf`, `documentAt`, `namesOfScope`, `scopeOfNames`, `nameKey`, `nameOfKey` and their types.
  - `@procedures/compiler`: the name rules (`unknown-name`, `use-before-definition`) run through `check()` of the static kit of coeval on the run document. New exports `nameDiagnostics()` and `bindScopes()`. `resolveScopes()` gives the same diagnostics, with the same codes and messages, in a different order (see below).
  - PROGRAM-FORMAT.md revision 2: section 13 "Programs on the kernel of coeval".
  
  MINOR: before 1.0.0, a breaking change raises MINOR. These behaviors change:
  
  1. `client.parallel` with `failFast`: the first error comes at once, as before. The other tasks now stop at their next wait, so their later calls do not start. A call that started goes on in its procedure. Before, the other tasks went on in the background to their end.
  2. `HydrateOptions.parallel`: the refs that start at the same time now always operate with failFast. After the first error, the other refs stop at their next wait. Before, they went on in the background (`Promise.all`).
  3. A call or an operand that throws `undefined`: the caller now gets `new Error(<reason>)`, with the reason of the kernel. The error of a task of `client.parallel` and the name `error` of `client.tryCatch` get that reason. Before, the caller got `undefined`, and the error text was `"undefined"`. An `Error`, a text and the other values stay as they are.
  4. `resolveScopes()` of `@procedures/compiler` gives the warnings for the raw input first, and then the diagnostics of the names. Before, the diagnostics came in the order of the program tree.
  5. In the envelope form, the types `["ref"]` and `["lit"]` (arrays of one key) are the kinds `ref` and `lit` of the kernel. Before, they were calls of the procedures with the paths `["ref"]` and `["lit"]`. A ref into the world, `{ "type": "ref", "value": ["world", "ref"] }`, stays a call of the procedure, and `toEnvelopeProgram()` now writes this type for these two procedures.
  
  Migration:
  
  - For 1 and 2: when the later calls of the other tasks must run, wait for those tasks yourself (for example, start them in a separate program and join their results), or do not use `failFast` (for 1) or `parallel` (for 2).
  - For 3: throw an `Error`.
  - For 4: sort the diagnostics by `pointer` when the order matters.
  - For 5: for a call of a procedure with the path `["ref"]` or `["lit"]`, write a ref into the world as the type: `{ "type": { "type": "ref", "value": ["world", "ref"] }, "value": input }`. Or keep the program in the `$proc` form: `{ "$proc": ["ref"], "input": input }` is a call, as before.
  
  Speed: the property tests that run each program three ways (`equivalence.test.ts` of the compiler) are about 1.4 times slower on the CI runners: 29.4 s before and 40.0 s after, the sum of the Node 22, 24 and 26 jobs, the mean of 3 runs of main and 4 runs of this change. The program tests of the client (`src/procedures/`) take about the same time: 8.5 s and 8.8 s.

## 0.25.0

### Minor Changes

- 75bff3b: Breaking: an in-band end of a stream before its first item gets the default flag of its code (roadmap CLI-68, decision D25). The release before this one marked the old flag `false` as deprecated (D13).
  
  The new behavior:
  
  - A handler error without a `retryable` flag that ends a stream before its first item gets the flag of its code in `ERROR_CODES`. Thus `UNAVAILABLE`, `CONNECTION_CLOSED` and `RATE_LIMITED` are retryable there. The other codes stay `false`.
  - This applies on each face: the `error` line of NDJSON, the `error` frame of WebSocket and the `_meta.retryable` of the MCP stream result. The HTTP status of an NDJSON stream stays 200.
  - An error before the stream starts already got this default (CLI-48). Thus a streaming handler and a unary handler that throw the same error before their first item now give the same flag.
  - After the first item, an error without a flag still gets `false` (CLI-58). An error with its own flag keeps it, before and after the first item.
  - The retry middleware of the client retries while no item reached the reader. Thus it now retries a stream that fails with `UNAVAILABLE` before its first item. The caller gets the items of the retry, not the error.
  - A keyed call to a procedure that is not idempotent: a retryable end of its stream lets the next try with the same idempotency key run again. Before, the next try got `DUPLICATE`.
  - Without NDJSON (the last item as JSON), a stream error before the first item gets the flag and the HTTP status of its code, for example 503 for `UNAVAILABLE`. After an item, the flag is `false`, thus 500.
  
  What a caller sees:
  
  | Stream error without a `retryable` flag | Before | From this release |
  |---|---|---|
  | Before the first item, code `UNAVAILABLE` | `retryable: false`, no retry | `retryable: true`, the retry middleware sends the call again |
  | Before the first item, a code that is not retryable | `retryable: false` | `retryable: false` |
  | After the first item | `retryable: false` | `retryable: false` |
  | A handler gives `retryable: true` or `false` | that flag | that flag |
  
  The retry costs time and calls: each try waits for the backoff, and the server gets one more call for each try. A handler with an effect before its error does that effect again on each try.
  
  New exports and options:
  
  - `retryableOf(error, items)` of `@procedures/client` gives the flag of an error that ends a call, after `items` items. Each face uses it.
  - The `errorOf` option of `writeNdjsonStream` also gets the count of the item lines before the error. A function with one parameter still works.
  - `IdempotencyCache.forget(key, result)` removes the result of a key.
  
  The opt-out:
  
  - A handler that is not safe to run again gives `retryable: false` in its error. For example, `throw Object.assign(new Error("busy"), { code: "UNAVAILABLE", retryable: false })`.
  - Or the caller does not use the retry middleware for that call. For example, give `shouldRetry` that gives `false` for that method, or set `retry: { maxAttempts: 1 }` in the context of the call.
  
  Migration steps:
  
  - A streaming handler that throws `UNAVAILABLE`, `CONNECTION_CLOSED` or `RATE_LIMITED` without a flag before its first item: is a second run safe? If not, give `retryable: false`.
  - A test that expects `retryable: false` for such an end before the first item: expect the flag of the code.
  - A custom `errorOf` of `writeNdjsonStream`: read its second parameter to give the same rule.
  - The site: no change is necessary. The lab simulates its server with explicit flags. The streams of the journey do not fail.
  - An app: no change is necessary. Its browser client has the retry middleware, but its procedures throw no `UNAVAILABLE`, `CONNECTION_CLOSED` or `RATE_LIMITED` without a flag.
  - An app: no change is necessary. Its handlers give `UNAVAILABLE` with an explicit flag, and it serves no stream procedure of its own.
  - An app: no change is necessary. The cuts of its host have their own flag, and it uses no retry middleware.

### Patch Changes

- 16562ee: Deprecated: five behaviors of the programs (decision D13). The next MINOR (the programs on the kernel of coeval, roadmap item M14) changes them. This release changes no behavior and no API: it adds the notes "Deprecated behavior" to the doc comments, and the section "Deprecated behaviors" of PROGRAM-FORMAT.md. The functions and the options stay, so the notes are not `@deprecated` tags.
  
  - `failFast` of `client.parallel`: at this time, the other tasks go on in the background after the first error. From the next MINOR, they stop at their next wait, and their later calls do not start. When those calls must start, wait for the tasks yourself, or do not use `failFast`.
  - `HydrateOptions.parallel`: at this time, the other refs go on in the background after the first error (`Promise.all`). From the next MINOR, the refs always operate with failFast. When their calls must start, give `parallel: false`.
  - A call that throws `undefined`: at this time, the program fails with `undefined`, and the error text of `client.parallel` and `client.tryCatch` is `"undefined"`. From the next MINOR, the program fails with an `Error` that has the reason of the kernel. Throw an `Error`.
  - `resolveScopes()` of `@procedures/compiler`: at this time, the diagnostics come in the order of the program tree. From the next MINOR, the warnings for the raw input come first, and then the diagnostics of the names. Sort the diagnostics by `pointer` when the order matters.
  - The types `["ref"]` and `["lit"]` of the envelope form (arrays of one key): at this time, they are calls of the procedures with these paths. From the next MINOR, they are the kinds `ref` and `lit` of the kernel. For a call of these procedures, write a ref into the world as the type: `{ "type": { "type": "ref", "value": ["world", "ref"] }, "value": input }`. A ref into the world stays a call, and the `$proc` form does not change.
  
  PATCH: documentation only. No export, no type and no behavior changes.

## 0.24.1

### Patch Changes

- 2735505: Deprecated (D13): the flag `retryable: false` of an in-band end before the first item of a stream, for an error without a flag. The next MINOR of the client group changes it (roadmap CLI-68, decision D25). This release changes no behavior.
  
  - The in-band end is the `error` line of NDJSON, the `error` frame of WebSocket and the `_meta` of the MCP stream result.
  - Now, an error of a handler without a flag gets `retryable: false` there, also when the stream gave no item (CLI-58).
  - After the change, an in-band end without a flag before the first item gets the flag of its code in `ERROR_CODES`, as an error before the start of the stream does. Thus `UNAVAILABLE` is retryable there.
  - Then the retry middleware of the client sends such a stream again. This adds time and calls. A handler with an effect before its error does that effect again.
  - After the first item, the flag stays `false` without a flag. This part of the CLI-58 rule does not change.
  - To keep the flag `false` before the first item, give `retryable: false` in the error of the handler. Or do not use the retry middleware for that call.
  
  `WIRE-PROTOCOL.md` (section "Error codes") and the doc comments of `errorResponse`, `defaultNdjsonError`, `errorStatus` and `streamErrorMeta` have the deprecation notes.
  
  Apps: no change in this release.

## 0.24.0

No changes in this release.

## 0.23.0

### Patch Changes

- f20beb1: The task store of an MCP host gives each client a fair share of its tasks (CLI-69). Before, the sessions of one client could fill the store (CLI-51). Then each other client got `TASKS_FULL` until those tasks ended their time.
  
  MINOR: a breaking change before 1.0. Near the limit, the store refuses a client with its share or more, also when the store has free slots. Before, the store refused a task only when it was full (decision D13).
  
  Changed:
  
  - The key of a task (`shareKey`) tells its client. The default `mcpTaskShareKey` gives the principal of the request, else the session. The principal of the host token is the same for each caller, so a request with only the token gets the key of its session.
  - The share of a client is `maxStored / (k + 1)`. `k` is the number of clients with tasks in the store, the new client included.
  - When `reserve` slots or fewer are free, a client with its share or more gets no more tasks. Its new task replaces the oldest task of its session that ended. Without such a task, the request gets the error `-32600` with the code `TASKS_FULL`, as for a full store.
  - A client below its share gets a task while the store has a free slot. Thus one client keeps at most `maxStored - reserve` tasks, also with many sessions.
  - The total limit (`maxStored`, 1000 by default) and the limit of 100 tasks of a session stay as they are.
  
  Added:
  
  - The options `reserve`, `shareKey` and `clock` of `McpTaskStore`, and of `tasks` of `createMcpHost()` and `mcpFace()`. The default `reserve` is a tenth of `maxStored`, rounded down: 100 of 1000. `reserve: 0` turns the fair share off.
  - `mcpTaskShareKey`, and the types `McpTaskShareContext` and `McpTaskCaller`. `createTask` of the store takes the caller as its fifth argument.
  - `MCP_TASK_LIMITS.reserveDivisor`: 10.
  - `identify(credentials)` of `ProcedureServer`, and the optional `identify` of `RequestHandler`. It gives the principal of a request before a call, from the checks of each call. The face handler of the procedures host and the narrowed handler of `mcpFace()` give it too. The MCP face uses it for the key of a task. Thus the request hook and the authenticate function run one more time for each new task.
  
  Migration:
  
  - The site and an app: no change. They have no MCP host.
  - An app: no change. Its MCP hosts have no task store.
  - An app: no change. Its MCP host has no tasks.
  - polite-crawler-mcp: no change. Each request has the host token, so each session is one client. A session with 100 tasks gets fewer tasks only when ten or more sessions are near the limit. To keep the rule of CLI-51, give `new McpTaskStore({ reserve: 0 })`.
  - A host whose clients each have many sessions under one principal: each client keeps at most `maxStored - reserve` tasks. To keep the rule of CLI-51, give `reserve: 0` in `tasks` of the host or in `new McpTaskStore()`.
- 71091a5: Added: the envelope form of a program (coeval, decisions D6, D9 and D10, roadmap item M7). A call is `{ "type": ["client", "add"], "value": input }`, and a reference is `{ "type": "ref", "value": ["names", "sum"] }`. The `$proc` form does not change.
  
  - `fromEnvelopeProgram()` changes a program in the envelope form into the `$proc` form. `toEnvelopeProgram()` changes a `$proc` program into the envelope form. `isEnvelopeProgram()` tells which form a value has.
  - `client.exec()` and `client.execStream()` accept a program in the envelope form at the root. `client.exec(program, input)` puts the fields of `input` over the input, as for a `$proc` program.
  - The root decides the form. In an envelope program, a `$proc`, `$ref` or `$literal` object is data. In a `$proc` program, an envelope is data, as before.
  - A call with the value `null` has no input. The header `name` gives `$name`. A ref reads only the root `names`, and `["names", "last"]` reads the step before.
  - The envelope form has no `$when`. A program that needs `$when` keeps the `$proc` form.
  - The section "The envelope form" of `PROGRAM-FORMAT.md` gives the mapping and the rules. The section "Open questions and known differences" is now section 12.

## 0.22.1

### Patch Changes

- c931188: The publisher refuses a subscriber of a collection `a.b` with partitions and no storage when its resolver gives no partition and `a` has partitions. Before, that subscriber listened to the plain topic `collections.a.b`. That is also the topic of the partition `b` of `a`. Thus the subscriber got the events of the tenant `b` of `a`, a leak across tenants (roadmap CLI-70, decision D23).
  
  - The refusal is `FORBIDDEN` with the reason `partition-not-allowed`, as for the other refusals of a partition.
  - The publisher does the check at the start of the subscription, at each re-check and before each event. Thus partitions of `a` that come later also end an open subscription, before it gets an event of `a`.
  - The check is in the one route from the topic of a subscriber to the topic of the bus. Thus each subscriber over HTTP, WebSocket or MCP gets it.
  - The registration check of CLI-57 cannot find this pair, because the resolver gives the partition only at the call. The calls of `a.b` without a partition already failed, because `a.b` has no storage.
  - A subscriber of `a.b` whose resolver gives a partition does not change. A subscriber of `a` does not change. A collection `a.b` without the partitions of `a` does not change.
  
  PATCH (decision D23): the change refuses only a subscription that gets the events of another tenant. No correct subscriber can rely on it. Each other subscription behaves as before.
  
  Migration steps:
  
  - Does a subscriber of `a.b` get `FORBIDDEN` with the reason `partition-not-allowed`? Then make the resolver of `a.b` give a partition. Or rename `a.b` to a name without a dot, for example `a_b`.
  - The site: no change is necessary. It serves no collection.
  - An app: no change is necessary. Its server serves no collection.
  - An app: no change is necessary. Its one served collection, `examples`, has no dot in its name.
  - An app: no change is necessary. Its host serves no collection.

## 0.22.0

No changes in this release.

## 0.21.0

No changes in this release.

## 0.20.0

### Minor Changes

- 5f49860: The root of `@procedures/client` and the entry `@procedures/client/server` do not export the server transports (CLI-6 step 2). Thus the root imports no `http`, no `ws` and no `express`, and its declarations name none of them (CLI-61). This change is a break of the server stack, thus it is its own MINOR (decision D13). The PATCH 0.14.1 marked each removed name as `@deprecated`.
  
  - Removed from the root and from `./server`: `HttpServerTransport`, `HttpServerTransportOptions`, `HttpUrlStrategy`, `WebSocketServerTransport`, `WebSocketServerTransportOptions`, `WebSocketAuthHandler`, `WebSocketConnectionHandler` and `WebSocketMessage`. `@procedures/client/node` exports each of them, as before.
  - Changed: `HttpUrlStrategy` takes a structural request, `UrlStrategyRequest`, not the `Request` of Express. `UrlStrategyRequest` has `method`, `path`, `url` and `headers`, and the optional `query` and `body`. A `Request` of Express agrees with it, and so does the `UrlRequest` of `procedureHandler`. `HttpServerTransport` still gives the strategy the request of Express. `@procedures/client/node` exports `UrlStrategyRequest`.
  - Changed: the headers of `GuardedRequest` (the request of `checkBrowserRequest`) and of `hasAmbientCredentials` have the new structural type `GuardedHeaders`, not `IncomingHttpHeaders` of `node:http`. The headers of an `IncomingMessage` agree with it, so a call with a request of Node does not change.
  - New: the root exports the types `RoutedRequest` and `GuardedHeaders`. `./server` exports `RoutedRequest`.
  - New: the root is a browser entry (`client.browser`). The CI check bundles it for a browser, and a test examines the declarations of each entry other than `./node`. A project that checks the declarations of its libraries (`skipLibCheck: false`) and imports the root needs no `@types/express`.
  
  MINOR: before 1.0.0, a break of the public API raises the MINOR. The removal of exports and the new parameter type of `HttpUrlStrategy` break the API.
  
  Migration:
  
  - Import `HttpServerTransport`, `WebSocketServerTransport` and their types from `@procedures/client/node`.
  - A URL strategy whose parameter has the type `express.Request` does not compile as an `HttpUrlStrategy`. Give the parameter the type `UrlStrategyRequest` of `@procedures/client/node`, or give it no type: `HttpUrlStrategy` gives it the type.
  - A strategy that reads a part of the Express request outside `UrlStrategyRequest`, for example `req.params`, casts the request: `(req as express.Request).params`.
  - Code that reads a header of `GuardedHeaders` without a declared property, for example `accept`, gets `string | string[] | undefined`. Examine the value with `typeof` before use.
  - Before, an import of the root also loaded the types of Node (`@types/node`) into the program. A project that used `process`, `Buffer`, `URL`, `setTimeout` or a `node:` module without `@types/node` in its own configuration compiled only because of that. Such a project fails to compile after this release. Add `@types/node` to its development dependencies and `"types": ["node"]` to its `tsconfig.json`. In this repository, `@procedures/archive`, `@procedures/env`, `@procedures/gh`, `@procedures/http`, `@procedures/llm`, `@procedures/npm` and `@procedures/schedule` got the `node` feature of `cue-config` for this reason. Their APIs do not change.
  
  The migration steps of the known consumers:
  
  - The site: no change. It imports none of these names. It names `HttpServerTransport` and `WebSocketServerTransport` only in the text of its journey.
  - An app: no change. It imports none of these names, and its host uses `runProcedureHost`. Its `vite.config.ts` maps the root to `@procedures/client/browser`. The map can stay, because the root is also a browser entry.
  - An app: no change. It imports none of these names.
  - An app: no change. It imports none of these names.
  - The procedures image of the harness of `systems` (`packages/harness/image/procedures/server-ws.mjs`) imports `WebSocketServerTransport` from the root. It pins `@procedures/client` 0.7.0. When it moves to this MINOR or a later version, import `WebSocketServerTransport` from `@procedures/client/node`.
  - `headroom` (`packages/daemon/src/gateway.ts`) gives `checkBrowserRequest` of the root a request of `node:http`: no change.

## 0.19.0

### Minor Changes

- 5cb934d: Breaking: a `ProcedureServer` with a token or a request hook (`principalOf`) refuses a request without credentials (CLI-1). The error code is `UNAUTHORIZED`, and the hook does not run for it. Before, such a request skipped the token check and the request hook. Thus a face that set no credentials, for example a custom transport, went around the authentication.
  
  New: the local marker `LOCAL_CREDENTIALS`, with `isLocalCredentials()` and its key `LOCAL_MARKER`. A local face sets it. Only a local request skips the token and the request hook.
  
  The server examines a request in one of three ways:
  
  - A local request skips the token and the request hook.
  - A request without credentials gets `UNAUTHORIZED` when the server has a token or a request hook.
  - A request with credentials goes through the request hook and the token check, as before.
  
  - The local faces are MCP over stdio, an SDK transport of `McpServerTransport` and `PortTransport`. The peer of stdio is the parent process. Only the holder of the other end of a port can send to it.
  - A network face never sets the marker: HTTP, WebSocket and MCP over Streamable HTTP. The key of the marker is a symbol. JSON, structured clone, a header, a cookie and a query cannot carry it.
  - The calls of a WebSocket server to the `serve` handler of its client are not local. Their credentials are empty, so a `serve` server with a token refuses them.
  - `PortTransport` has the new option `credentials`. Give `{}` for a port that a part outside the application can reach, for example a `Window`.
  - The nested calls of a procedure do not go through the token check. They keep the principal of their caller.
  
  Migration:
  
  - A custom transport or face that sends no credentials to a server with a token or a request hook now gets `UNAUTHORIZED`. Set the credentials of its request (`requestCredentials()`), or `LOCAL_CREDENTIALS` for a face in this process.
  - Code that calls `server.handle()` of a server with a token or a request hook gives `credentials: LOCAL_CREDENTIALS`.
  - The site: no change. Its servers have no token and no request hook, and its workers serve over `PortTransport`, which sets the marker.
  - An app: no change. `scripts/dev.ts` starts a server without a token and without a request hook. Its HTTP and WebSocket faces set the credentials of each request.
  - An app: no change. Its procedure host has a request hook and no token. All its faces send credentials: HTTP, WebSocket and MCP over Streamable HTTP (`mcpFace`). No code of the app calls `handle()` directly. Its MCP host operates over stdio, which is local.
  - An app: no change. Its loopback server and its remote server have a request hook (`principalOf`), and the remote server has a token. `makeProcedureHandler` mounts `procedureHandler`, which sends the credentials of each request. A test that calls `handle()` of such a server gives `LOCAL_CREDENTIALS`, or credentials with the token.

## 0.18.1

### Patch Changes

- d69c8cb: A host that serves a plain collection `a.b` and a collection `a` with partitions fails at registration. To correct it, rename the plain collection. Before, the two had the same topic `collections.a.b`. Thus the readers of `a.b` got the events of the tenant `b` of `a`, a leak across tenants (roadmap CLI-57, decision D23).
  
  - The refusal is the new export `CollectionTopicCollisionError`. It names the two collections, the partition and the topic.
  - `useStorage`, `useStorages`, the option `collections` of a host and `usePartitions` do the check. The check finds the pair in each order, also when the registrations come at different times.
  - The check also refuses a deeper name, for example `a.b.c` next to `a` with partitions: `b.c` is a partition of `a`.
  - The check also refuses a storage of `a.b` for the calls without a partition while `a` has partitions, also when `a.b` has partitions. That storage publishes on `collections.a.b`.
  - A name without a dot does not change. A dotted name without a partitioned prefix does not change. Two collections with partitions, for example `a` and `a.b`, do not change, because the partitions of `a.b` encode its name.
  
  PATCH (decision D23): the change refuses only a configuration that leaks events across tenants, so no caller can rely on it. Each correct configuration behaves as before.
  
  Migration steps:
  
  - When a host fails with `CollectionTopicCollisionError`, rename the plain collection, for example `a.b` to `a_b`. A name without a dot has no topic of a partition.
  - The site: no change is necessary. It serves no collection.
  - An app: no change is necessary. Its server serves no collection.
  - An app: no change is necessary. Its host gives partitions to each served collection (`examples`), and no collection has a plain storage.
  - An app: no change is necessary. Its host serves no collection.
- 0379278: Docs and tests: the rule of the retryable flag of an in-band end (CLI-58). The behavior does not change, thus this change is a PATCH of the client group (decision D13).
  
  - Before the stream starts, an error of a handler without a retryable flag gets the flag of its code in `ERROR_CODES` (CLI-48). Thus `UNAVAILABLE` without a flag is retryable, and the HTTP face answers 503.
  - After the stream starts, an error ends the stream in-band. The in-band end is the `error` line of NDJSON, the `error` frame of WebSocket or the `_meta` of the MCP result.
  - An in-band end without a retryable flag gets `retryable: false`, also when the stream gave no item. The reader can have items, and a retry can send them again.
  - A handler gives `retryable: true` when a retry is safe. Then the in-band end is retryable too.
  - The retry middleware of the client does not retry after an item reached the reader. Thus after the first item, the flag only tells the application.
  - This rule agrees with the rule of a cut (CLI-48): the flag is false when the call can have had its effect.
  - `WIRE-PROTOCOL.md` gives the rule in the section "Error codes". Tests pin it on the wire of HTTP and WebSocket, and on the HTTP, WebSocket and MCP faces of the procedures host.
  
  Apps: no change.

## 0.18.0

### Minor Changes

- 5e68b6a: Each face gives only the error codes of wire v1 (server stack CLI-4). The stray codes fold into `UNAVAILABLE`, `FORBIDDEN` and `INTERNAL_ERROR`. This change is a break of the server stack, thus it is its own MINOR (decision D13).
  
  Before, `procedureHandler` gave the codes of wire v1, but other paths kept their former codes. `HttpServerTransport` answered `SERVER_STOPPED` after `stop()`. The browser checks gave `FORBIDDEN_HOST`, `FORBIDDEN_ORIGIN`, `METHOD_NOT_ALLOWED` (405) and `UNSUPPORTED_MEDIA_TYPE` (415). `Server` and `ServerError` gave the code `"500"`.
  
  The behavior that changes:
  
  | Former code | Former status | Code of wire v1 | Status | Reason |
  |---|---|---|---|---|
  | `SERVER_STOPPED` | 503 | `UNAVAILABLE` | 503 | — |
  | `FORBIDDEN_HOST` | 403 | `FORBIDDEN` | 403 | `host-header-not-allowed` |
  | `FORBIDDEN_ORIGIN` | 403 | `FORBIDDEN` | 403 | `origin-not-allowed` |
  | `METHOD_NOT_ALLOWED` | 405 | `FORBIDDEN` | 403 | `method-not-allowed` |
  | `UNSUPPORTED_MEDIA_TYPE` | 415 | `FORBIDDEN` | 403 | `media-type-not-allowed` |
  | `"500"` | 500 | `INTERNAL_ERROR` | 500 | — |
  
  - `HttpServerTransport` answers a request after `stop()` with `UNAVAILABLE` (503, retryable), as `procedureHandler` does. The message is "The server is stopping".
  - `HttpServerTransport` refuses a browser request with `FORBIDDEN` (403) and the field `reason` in the body, as `procedureHandler` does. A `GET` without `allowGet` and a body that is not JSON get 403, not 405 or 415.
  - `checkBrowserRequest()` gives `{ ok: false, status: 403, code: "FORBIDDEN", reason, message }`. The type `GuardResult` has the new field `reason`. The MCP endpoint of `@procedures/mcp-server` uses it, so its refusal has `data.code` `FORBIDDEN`.
  - `Server` answers an error outside a handler with `INTERNAL_ERROR`. `new ServerError(message)` has the default code `INTERNAL_ERROR`.
  - The message of the refusals of the method and of the body starts with "Forbidden:".
  
  For one release, the client reads the former codes of an older server:
  
  - `HttpTransport` and the WebSocket transports read `SERVER_STOPPED` as `UNAVAILABLE` and `"500"` as `INTERNAL_ERROR`.
  - `HttpTransport` reads `FORBIDDEN_HOST` and `FORBIDDEN_ORIGIN` as `FORBIDDEN`, and sets the metadata key `reason`.
  - `isAvailabilityFailure()` still counts `SERVER_STOPPED`.
  - The client keeps `METHOD_NOT_ALLOWED` and `UNSUPPORTED_MEDIA_TYPE`. They are also the codes of the HTTP statuses 405 and 415 of each server.
  - The next breaking release of the client group removes these aliases.
  
  Migration steps:
  
  - Code that matches `SERVER_STOPPED`: match `UNAVAILABLE`. The flag `retryable` stays true.
  - Code that matches `FORBIDDEN_HOST` or `FORBIDDEN_ORIGIN`: match `FORBIDDEN`, then read `reason` (the body field, or the metadata key `reason`).
  - Code that matches the status 405 or 415 of a procedure server: match the status 403 and the reasons `method-not-allowed` and `media-type-not-allowed`.
  - Code that reads `GuardResult.code` of `checkBrowserRequest()`: read `reason`.
  - Code that matches the code `"500"` or the default code of `ServerError`: match `INTERNAL_ERROR`.
  - Apps: no code of theirs matches a former code, so no change is necessary.
  - An app: its dev server uses `HttpServerTransport`, and its answers change only as the table says.
  - An app: its host uses `procedureHandler`, which gave the codes of wire v1 already.

## 0.17.4

No changes in this release.

## 0.17.3

No changes in this release.

## 0.17.2

### Patch Changes

- 8b7e20c: The Express shim `HttpServerTransport` sends no CORS header to an origin that it does not permit (CLI-59). A request without an origin also gets no CORS header. `procedureHandler` does this since 0.14.1 (CLI-56). A browser refuses such a response before and after the change, so no page can depend on the removed headers. Each response still gets `Vary: Origin` when `corsOptions.origin` is not `"*"`.

## 0.17.1

### Patch Changes

- 1ceb990: The guard of the writes of a collection closes the gap between its read and the write, and `find` with the rule of the rows gets a bound of its scan (roadmap CLI-55).
  
  PATCH: a correction of a race and a new optional option. Without the new options, nothing changes.
  
  - New option `admission.versionOf` of `createCollectionProcedures()`: the version of a stored item, the same function as the option `versionOf` of the storage. With it, each `set`, `delete`, `setBatch` and `patch` that the guard permits expects the version of the item that the guard examined (`expectedVersion`, `expectedVersions`, roadmap CLI-16). An id without an item expects `null`. An expected version of the caller stays.
  - A change for callers: before, a write of another writer between the read of the guard and the write was lost, and the guard did not examine the new item. With `admission.versionOf`, such a write now fails with `VERSION_CONFLICT`, and the storage does not change. A guarded `patch` writes the merged item that the guard examined with `set`, not with `patch()` of the storage. A storage without `versionOf` refuses each guarded write with `PRECONDITION_NOT_SUPPORTED`.
  - `deleteBatch`, `clear` and an item without a version get no precondition, because the storage cannot test one for them.
  - A `VERSION_CONFLICT` of a write through the procedures has no value for a current item that the rule `admit` refuses. Before, the conflict gave that item to the caller.
  - New option `admission.maxScanned`: the largest number of rows that one `find` examines with the rule `admit`. At the bound, `find` gives the admitted rows that it found, and that page can be shorter than the limit. The result has no other mark, because the output of `find` is a list and the protocol has no code for this case.

## 0.17.0

No changes in this release.

## 0.16.0

### Minor Changes

- deada4b: The name of a collection with partitions can have a dot (roadmap CLI-42). In the topic of a partition, the name encodes `%` and `.`, so the name and the partition of each topic stay apart. This change is a break of the server stack, thus it is its own MINOR (decision D13, decision D22). No earlier release marks it as deprecated, because no export moves. Only the topic form of these names changes.
  
  Before, `usePartitions` refused a name with a dot, because the topic `collections.<name>.<partition>` did not show where the name ends.
  
  - In the topic of a partition, the name encodes `%` as `%25` and `.` as `%2E`. The first dot after the name thus ends the name. The partition stays as it is, and it can have each character, also `.`, `/` and `%`.
  - `collectionChangeTopic()` makes each topic, and `collectionTopicPartition()` reads it back to the same name and the same partition.
  - Only the canonical form of a topic counts. The parse gives a collection and a partition only when `collectionChangeTopic()` gives the same topic again. Thus `collections.a%2eb.t1` names no collection.
  - `collectionTopicTarget()`, `collectionTopicReads()` and `EventPublisher` use the same parse. `collectionTopicReads(topic, repository)` takes the repository, as the default read check of the publisher does.
  - New `collectionTopicRule(name)`: the topic rule of a collection for the option `topics` of `EventPublisher`. It gives the plain topic and the pattern of the topics of the partitions, for example `["collections.graph.nodes", "collections.graph%2Enodes.*"]`.
  - The topic of a partition of a name without `%` and `.` does not change. The topic of a collection without a partition does not change.
  
  The behavior that changes:
  
  - A collection with partitions whose name has `%` gets a new topic for each partition. For example, the topic of the partition `t1` of `rate%` changes from `collections.rate%.t1` to `collections.rate%25.t1`.
  - A collection with partitions whose name has `.` is new. Its topics of a partition have the encoded name, for example `collections.graph%2Enodes.acme/space`. A topic or a rule that joins the raw name, for example `collections.graph.nodes.*`, matches none of them.
  - In a deployment with two versions, an old publisher and a new subscriber of such a name do not match. The reverse is also true.
  - `collectionTopicReads()` gives no read for a topic that names no collection, for example `collections.notes.` with an empty partition.
  
  Migration steps:
  
  - For each collection with partitions whose name has `%` or `.`, upgrade the publishers and the subscribers together.
  - Build each topic rule of a collection with `collectionTopicRule()`. Do not join the parts yourself.
  - The site: no change is necessary. It has no collection with partitions.
  - An app: no change is necessary. It has no collection with partitions.
  - An app: no change is necessary. The app has dotted names of collections, but no dotted name has partitions yet. When a dotted name gets partitions, build the rule of its host with `collectionTopicRule()`, not `collections.${c}.*`.
  - An app: no change is necessary. It has no collection with partitions.

## 0.15.1

### Patch Changes

- c78da2d: The procedures server can limit the calls of each principal, tenant or route (server stack CLI-40). This change is additive. Without the new option, nothing changes. Thus it is a PATCH of the client group (decision D13).
  
  The new behavior:
  
  - `hostPolicy()` and `ProcedureServer` of `@procedures/client` have the new option `limits`. Each limit has a name, a key over the call, the calls that it covers, a limit policy, a store and a bound on its keys.
  - The key is the principal, a claim of the principal (`{ claim: "tenant" }`), the route, a list of these, or a function of the call. A call without a value of its key is outside the limit.
  - The option `covers` takes `{ writes: true }` for only the calls that can change data, `{ routes: [...] }` for some procedures, or a function of the call.
  - Each limit is a keyed limiter of `@mark1russell7/service/limiter` (SYS-28) on the clock of the server. The option `limitStores` gives the stores that the replicas share.
  - The server takes one unit of each limit that covers a call, after the authentication and before the run. This is one step for each face: HTTP, WebSocket, MCP and the calls in the process.
  - A call above a limit gets the new error code `RATE_LIMITED` (retryable). Its metadata has the wait in `retry-after` (milliseconds) and the cause in `reason` (`limit`, `cap` or `store`). The call does not run.
  - HTTP gives 429 with `Retry-After` in whole seconds. WebSocket gives the same code and metadata. MCP gives the code, `reason` and `retryAfterMs` in `_meta`.
  - A circuit breaker does not count `RATE_LIMITED`, because the server is healthy.
  - `createProcedureHost()` of `@procedures/peer` declares each limiter on its service with `svc.limiter()`. Thus `describe()` and `lint()` see it. `host.limiters` gives the limiters, and `ProcedureServer.limiters()` gives them too.
  - The rate limit middleware of the client (`createRateLimitMiddleware`) uses the same keyed limiter. Its bucket, its queue and its statistics do not change. The new option `clock` gives the clock of the bucket and of the queue. The default is `Date.now()` and `setTimeout`, as before.
  - The `Retry-After` header of the HTTP face rounds the wait up to whole seconds with the rule of `@mark1russell7/service`. A wait above a whole second only by an error of floating point does not add a second.
  - The client packages use `@mark1russell7/service` 0.5.3 and `@mark1russell7/algebra` 0.7.2.
  
  An example for the writes of each tenant:
  
  ```ts
  hostPolicy({
    principalOf,
    limits: [
      {
        name: "app.writes",
        key: { claim: "tenant" },
        covers: { writes: true },
        policy: { type: "sliding-window", limit: { value: 120, unit: "count" }, window: { value: 1, unit: "min" } },
        store: { kind: "local" },
        evict: { maxKeys: { value: 10000, unit: "count" } },
      },
    ],
  });
  ```
- d99b2d5: New: an open subscription can get the checks of its admission again (roadmap CLI-44). Before, `EventPublisher` examined the rights of a subscriber only at the start of `events.subscribe`. A subscription of a collection change feed thus continued after the app revoked a right.
  
  `rightsChanged(change)` of `EventPublisher` starts a check of each open subscription that the change touches. The change is the id of a principal, a test of the principal, or no value for each subscription. The new option `recheck` of `EventPublisherOptions` has `maxAge`, a check after a time on the clock of the publisher. It also has `rightsChanges`, a source of the changes of the app.
  
  The check is the same function as at the start: the topic rule, the reads, `allow` and the partition. While it operates, the events of the subscription wait. A refusal ends the subscription with its error, for example `FORBIDDEN`. The events that waited do not reach the subscriber. The new option `clock` of `EventPublisherOptions` is the clock of `maxAge`, and a `ProcedureServer` gives its own clock. Without a call of `rightsChanged()` and without the option `recheck`, nothing changes.
- 534e4ea: Fixed: `bearerOf` also reads the scheme of an `Authorization` header in another case (CLI-60). RFC 7235 makes the scheme case-insensitive, with one or more spaces (`1*SP`) before the token. Before, `bearerOf` read only a header that starts with `Bearer ` and one space, so a correct `bearer <token>` got 401.
  
  Each header that `bearerOf` read before gives the same token. A correct header in another case passes too, also with more spaces before the token.
  
  - A header that starts with `Bearer ` gives the rest of the header, as before.
  - A header with the scheme in another case, for example `bearer` or `BEARER`, gives the token after one or more spaces. Spaces or tabs can come after the token. The token has no whitespace (`token68`).
  - A tab between the scheme and the token is not `1*SP`, so it gives no token.
  - `Basic x`, `Bearer` with no space and an empty header give no token, as before.
  - The token comparison (`tokenMatches`) does not change.
  
  Each user of `bearerOf` gets the change. These users are `credentialsOf`, `requestCredentials`, `procedureHandler` and the WebSocket server. The WebSocket admission of `createProcedureHost()`, `guardMcpRequest` and the credentials of the MCP face also get it.
- 44fdd60: `@types/ws` is a dependency of `@procedures/client`, not a development dependency (CLI-61). The published declarations of the WebSocket transports name the types of `ws`, which is a dependency. Before, a project that checks the declarations of its libraries (`skipLibCheck: false`) and had no `@types/ws` failed to compile. Now each install gets the types with `ws`.
  
  The types of `express` stay an optional part, as `express` is an optional peer dependency. A project that checks library declarations and imports the root of the client needs `@types/express` until the next breaking release of the server stack (CLI-6 step 2), which takes the Express types out of the root.
  
  PATCH: a dependency of the package changes, and no API changes.

## 0.15.0

### Minor Changes

- c7198ca: Breaking (roadmap CLI-16, decision D11): the collection writes take an optional expected version. This is its own MINOR of the client group (D13).
  
  New:
  
  - `collections.<name>.set` and `delete` take `expectedVersion`, and each item of `setBatch` takes `expectedVersion`. The value is the version of the current item that the write expects. `null` expects no item.
  - A conflict changes nothing. The call fails with the new protocol code `VERSION_CONFLICT` (HTTP 409, not retryable). The metadata key `conflicts` (and the field `conflicts` of the HTTP body) has the current item and its version for each id.
  - `StorageItemWriteOptions.expectedVersion` (`set`, `delete`) and `StorageBatchWriteOptions.expectedVersions` (`setBatch`) in both copies of `CollectionStorage`. `VersionConflictError`, `versionConflictsOf()` and the other helpers come from `@procedures/client/query`, `@procedures/client` and `@procedures/collections`.
  - The option `versionOf` of `InMemoryStorage`, `SqliteStorage` and `MongoDocumentStorage` gives the version of an item. The test and the write are one step: synchronous in memory, one transaction in SQLite, the transaction or a compare-and-set on `_seq` in MongoDB. `MongoStorage` refuses a precondition.
  - `ApiStorage` sends the expected versions to the collection procedures, and gives a `VERSION_CONFLICT` back as a `VersionConflictError`.
  - `HybridStorage` sends the base version of each queued write as its expected version. A conflict of the remote goes to `conflictResolution`, as a conflict of a pull. The new option `sendBaseVersions: false` stops it.
  - `ClientError.metadata` gives the metadata of the error response.
  - The contract suite `@procedures/collections/testing` has the cases of the preconditions, and the option `createWithVersions`.
  
  The changes of behavior:
  
  - A storage must test a precondition, or refuse the write. A storage without `versionOf` refuses a write with an expected version with a `TypeError` whose code is `PRECONDITION_NOT_SUPPORTED`. The contract suite tests it for each storage.
  - A `HybridStorage` with `versionOf` now sends the base version of each queued write. A queued write over a change of another writer got through before. Now the remote refuses it with `VERSION_CONFLICT`, and `conflictResolution` decides: `remote` drops the queued write, `merge` sends the merged item, `local` sends the write again over the current version, and `error` throws `ConflictError` and keeps the queue. The remote must test the precondition: a server storage without `versionOf` refuses each push.
  - `ApiStorage`: a write without an expected version writes as before, and gets no `VERSION_CONFLICT`. Only a caller that gives an expected version, or a `HybridStorage` with `versionOf` over it, can get one.
  - `HybridStorage` with `versionOf`: a queued write that won before can now get the conflict path. The opt-out is `new HybridStorage(remote, { versionOf, sendBaseVersions: false })`: the push sends no expected version, and the last write wins, as before. The default is the new behavior.
  - A write without an expected version writes as before: the last write wins.
  
  Migration:
  
  - **Site.** No change. The site does not write collections.
  - **An app with `HybridStorage`.** No change for a storage or a `HybridStorage` without `versionOf`. A `HybridStorage` with `versionOf` over `ApiStorage` needs a server storage with the same `versionOf` (for example `new InMemoryStorage({ versionOf })`), or the option `sendBaseVersions: false`.
  - **An app with last-write-wins.** It gives no expected version, so nothing changes. Its own storage must refuse a write with an expected version until it tests one. Add the guard to its `set`, `delete` and `setBatch`, and run the contract suite: its first case tests the refusal. To adopt the version later, stamp a version field on the server, give the storage a `versionOf` that tests it in the write, and give the same `versionOf` to the `HybridStorage` of the client. Then add `createWithVersions` to the contract run.
  - **An app without versions.** No change: it gives no expected version. A storage of the app that implements `CollectionStorage` must refuse a write with an expected version, as above.
  - **Other storages.** Each class that implements `CollectionStorage` reads the new options of `set`, `delete` and `setBatch`. It tests them in the write, or it rejects the write with `preconditionNotSupported()`. It never ignores them.

## 0.14.1

### Patch Changes

- 85999c1: MCP tasks and the guards of the HTTP face (CLI-35).
  
  - A procedure with `metadata.taskSupport` (`"optional"` or `"required"`) can run as an MCP task. `@procedures/mcp` gives it in the tool definition as `execution.taskSupport`, and exports `taskSupportOf`.
  - `createMcpHost` and `McpServerTransport` take the option `tasks`: a store (`McpTaskStore`), or the options of a new store (`maxRunning`, `ttl`). The host shares one store with each face, and `host.tasks` gives it. A task holds its place in the limit until its procedure returns, also after a cancel. A task above the limit starts and then fails at once with the reason, and the store keeps it for 1 minute. The time to keep a task starts when the task ends, and each session keeps at most 100 tasks. A cancel aborts `ctx.signal` of the procedure. The close of a session and the stop of the host cancel their tasks. Without the option `tasks`, the tools do not change.
  - The checks of a request to the Streamable HTTP face are in one function, `guardMcpRequest`, with the browser checks and `tokenMatches` of the core. A 401 now has a `WWW-Authenticate` header. The package also exports `assertLoopbackBind`, for the owner of a listener.
  - The HTTP face takes `allowedHosts`, `maxSessions` and `maxBodyBytes`. `createMcpHost` and `mcpFace` give the face `browser.allowedHosts` of the policy, so a host of that list can reach the endpoint. Before, the face refused it. Thus a policy with `allowedHosts: "*"` now also turns off the DNS-rebinding check of the face, as it does for the other faces.
  - `maxSessions` has no default: the sessions have no limit, as before. With it, a new session above the limit closes the session that was idle longest (no task in progress and no open response), and when each session is busy, the new session gets 503 with `Retry-After`.
  - `maxBodyBytes` (4 MiB by default, the limit of the SDK) applies to each request of the face.
  - The state of an HTTP face (`getState()`, and `host.state().faces`) gives `sessions`, the count of its open sessions.
  - `@procedures/client/node` exports `readJsonBody` and `BodyError`: the procedure handler and the MCP face read a JSON body with this one function.
  
  One default of the Streamable HTTP face changes: only an `initialize` request starts a session. Before, a POST without a session id made a new MCP server, and then the SDK refused the request with 400 ("Server not initialized"). Now the face refuses it with 400 before it makes a server, so a stray request uses no memory. This agrees with the MCP specification, and a caller sees the same status. When the SDK refuses an `initialize` (for example 406), the face now closes the server of that request.
- fc968f6: Fixed: `@procedures/geo`, `@procedures/ics` and `@procedures/splay` import `@procedures/client/browser`, not the root of `@procedures/client` (CLI-39). The root also exports `HttpServerTransport`, which imports `http`. Thus a browser build with Vite found `http` and gave a warning. The exports of the packages do not change.
  
  New: each package that operates in a browser names its browser entries in the field `client.browser` of its `package.json`. A CI check bundles each of these entries for a browser with esbuild. The check fails when an import reaches a Node built-in, with or without the prefix `node:`. The root of `@procedures/client` joins the check after CLI-6. `@procedures/splay` joins it when `splay.bridge.info` reads its version without `node:fs/promises`.
- dc7a462: New: the rules of the rows of a served collection (roadmap CLI-41). Before, the collection procedures checked only the partition of a call. A right that depends on the document, for example a `when` condition of an access list, had no place in a read or a write. The new option `admission` of `createCollectionProcedures()` gives two rules. `admit` examines each row `{ id, value }` of each read, and it has the shape of `AdmitItem`. `guard` examines each write `{ op, id, doc, prev }` before the storage changes, and a refused write gets `FORBIDDEN` with the reason `write-not-allowed`. The procedures apply the two rules in one place, the view of the storage of each call (`admittedStorage()`). A refused row is absent from `get`, `has`, `getAll`, `entries`, `ids`, `size`, `getBatch`, `find` and `changes`, and a delta of `changes` puts its id in `deleted`. The change events with values apply `admit` for each subscriber. The context of a call has its invocation (`ctx.invocation`). `@procedures/access` gets `accessWriteGuard()`, and `accessAdmitItem()` gets the option `docOf`. Without the option `admission`, nothing changes.
- e091108: New: credentialed CORS for the auth routes, from the trusted origins of the host (CLI-49). The handler of Better Auth sends no CORS headers, so a page on another origin got no session and failed POST requests. `betterAuthHandler(auth, { allowedOrigins })` gives the Node handler of the auth routes with credentialed CORS. `betterAuthFace(auth)` gives it as a face of a procedures host, with `browser.allowedOrigins` of the host policy. Thus one list of trusted origins drives `procedureHandler` and the auth routes. A response for a trusted origin names that one origin, with `Access-Control-Allow-Credentials: true` and `Vary: Origin`. The handler answers each preflight. An origin that is not trusted gets no CORS header. The CORS is `credentialedCors()` of `@procedures/client/node`, on the CORS code of `procedureHandler`. It refuses `"*"` (CSRF). The new option `crossSiteCookies` of the configuration (`AUTH_CROSS_SITE_COOKIES=1`) gives the cookies `SameSite=None` and `Secure` for a page on another site. Without the new functions and options, nothing changes.
- 073e4c3: Changed: `procedureHandler` sends no CORS header to an origin that its `cors` option does not permit (CLI-56). Before, the response for such an origin had no `Access-Control-Allow-Origin`, but it had `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`, `Access-Control-Allow-Credentials` and `Access-Control-Expose-Headers`, and a preflight also had `Access-Control-Max-Age`. A browser ignores these headers without `Access-Control-Allow-Origin`, so no client uses them. Now the response for that origin, and for a request without an `Origin` header, has none of them. With a list or a function of origins, each response still has `Vary: Origin`, so a shared cache keeps one answer for each origin. A permitted origin and the origin `"*"` get the same headers as before. A preflight still gets 204. `HttpServerTransport` does not change.
- 6969637: The server transports are in the Node entry (CLI-6 step 1). `@procedures/client/node` now exports `HttpServerTransport`, `HttpServerTransportOptions` and `HttpUrlStrategy`. It already exported `WebSocketServerTransport` and its types.
  
  The root `@procedures/client` and the entry `@procedures/client/server` still export these names, but each export is now a deprecated alias with the tag `@deprecated`. The deprecated names are `HttpServerTransport`, `HttpServerTransportOptions`, `HttpUrlStrategy`, `WebSocketServerTransport`, `WebSocketServerTransportOptions`, `WebSocketAuthHandler`, `WebSocketConnectionHandler` and `WebSocketMessage`. Each alias is the same class or type as the export of `./node`, so `new`, `instanceof` and `extends` work as before.
  
  The next MINOR removes them from the root (CLI-6 step 2). It also removes them from `./server`. Then the root imports no `http` and no `ws`. Migration: import them from `@procedures/client/node`.
  
  The migration steps of the known consumers:
  
  - The site: no change. It imports none of these names.
  - An app: no change. It imports none of these names. The server stub in `vite.config.ts` names `HttpServerTransport` and `WebSocketServerTransport`, and it can stay.
  - An app: no change. It imports none of these names.
  - An app: no change. It imports none of these names.
  - The procedures image of the harness of `systems` (`packages/harness/image/procedures/server-ws.mjs`) imports `WebSocketServerTransport` from the root. It pins `@procedures/client` 0.7.0. When it moves to a version after the next MINOR, import `WebSocketServerTransport` from `@procedures/client/node`.

## 0.14.0

### Minor Changes

- 217a90f: From 0.14.0, a call that the shutdown cuts ends with `UNAVAILABLE` and `retryable: false` when the call can have had its effect. Before, it ended with `INTERNAL_ERROR` (server stack CLI-48). This is true before and after the first item. This change is a break of the server stack, thus it is its own MINOR (decision D13). No 0.13 release marks the old code as deprecated, because no host relies on it.
  
  The error registry gives `INTERNAL_ERROR` to a bug of the server, with the severity `CRITICAL`. A cut is not a bug: the server stopped. Thus an alert on `INTERNAL_ERROR` does not fire at each deploy that cuts a write. The code tells why the call ended, and the flag `retryable` tells if a retry is safe.
  
  The behavior that changes:
  
  - `createProcedureHost()` of `@procedures/peer`: each cut has the code `UNAVAILABLE`. This is the same on HTTP, WebSocket and MCP.
  - A cut after the first item ends the stream in-band. A cut before the first item is the answer of the call. Before, a cut of a call that can have had its effect had the code `INTERNAL_ERROR` in the two cases.
  - The flag `retryable` of a cut comes from the operation of the call. It is false for a call that can have had its effect (the operation `once`), and true for a repeatable call.
  - `procedureHandler()` of `@procedures/client`: a handler error with `retryable: false` gets the HTTP status 500, not 503. A 503 invites a retry at the HTTP level (decision D3). Thus a cut before the first item of a call that can have had its effect is 500 with `UNAVAILABLE`, with no `Retry-After`. A retryable cut stays 503.
  - `ProcedureServer` of `@procedures/client`: a handler error without a retryable flag gets the flag of its code in `ERROR_CODES`. Before, it got false. Thus `UNAVAILABLE` without a flag is retryable, and it keeps the HTTP status 503.
  - The close of each face and of each listener of the host first waits until each answer that a face ended has gone out. It waits for the event `finish` of each ended response, and for the write callback of each upgraded socket. Thus the close of the transports does not lose the answer of a call that the deadline of the drain cuts. An open stream that is not ended does not hold the close.
  - The WebSocket face keeps its connections open after the cooperative abort of the drain, until each cut call ends in-band. Before, the connections closed at the abort, and a cut call lost its end.
  - `@procedures/mcp-server`: the error result of a failed stream has `_meta` with `code` and `retryable`. The error result of a failed call also has `retryable` in `_meta`. These fields are new.
  
  The behavior that does not change:
  
  - A real failure of a handler keeps its own code, for example `INTERNAL_ERROR` or `HANDLER_ERROR`.
  - A refusal at the stop of the intake stays `UNAVAILABLE`, 503 and retryable.
  - The retry middleware reads the flag `retryable`, not the code. Thus it does not retry a cut of a call that can have had its effect.
  
  Migration steps:
  
  - A caller that finds a cut by the code `INTERNAL_ERROR`: look for `UNAVAILABLE` in its place. Do not retry the call when `retryable` is false.
  - A handler that throws `UNAVAILABLE` with `retryable: false`: its HTTP status is 500 in place of 503. Without the flag, the error is retryable and gets 503. A retry middleware then sends the call again, so give `retryable: false` when the call can have had its effect.
  - The site: no change is necessary. Its code does not read the code of a cut, or the HTTP status 503.
  - An app: no change is necessary. Its code does not read `INTERNAL_ERROR`, `UNAVAILABLE` or the severity of an error.
  - The procedures host of an app: no change is necessary. Its code does not read `INTERNAL_ERROR`. Its error "the server has no AGENT_TOKEN" is `UNAVAILABLE` with `retryable: false`, so its HTTP status is 500 in place of 503. No code of the app reads that status.
  - An app: no change is necessary. Its drain test already expects `UNAVAILABLE` with `retryable: false` for a cut procedure call (S6 A12). Its code reads only `NOT_FOUND` and `FORBIDDEN`.
  - The `mark` CLI and `procedure-server`: no change is necessary. The lifecycle test of CI-2 expects `UNAVAILABLE` for the cut of `lifecycle.ticksOnce`.

## 0.13.2

### Patch Changes

- 3a235b9: New: the patch operations `$remove` and `$insert`. `$remove` takes an element out of an array, and the next elements move down by one, as the operation `remove` of JSON Patch (RFC 6902). For a field of an object, it is the same as `$unset`. `$insert` adds an element to an array at an index, as the operation `add` of JSON Patch. Each index of one patch refers to the item before the patch. A patch that removes and inserts elements of the same array is refused, and so is an `$insert` past the end of an array. `$unset` keeps the rule of MongoDB: an element of an array becomes `null`. The storage contract has a case for the two operations, so each storage gets them through `applyPatch`.

## 0.13.1

No changes in this release.

## 0.13.0

### Minor Changes

- e2fe006: The expose rule of a server applies to each procedure that it serves, also to each procedure that it pins (server stack CLI-47). Only an explicit `alwaysOn` pin is outside the rule. This change is a break of the server stack, thus it is its own MINOR (decision D13). No 0.12 release marks the old behavior as deprecated, because no host relies on it. A deprecation release keeps the bypass open for one more release.
  
  Before, `ProcedureServer` examined the expose rule only for a procedure of its registry. A procedure that `registerProcedure()` or `registerProcedures()` pinned was outside the rule. The collection procedures of `registerCollectionProcedures()` and of the option `collections` of `createProcedureHost()` are pins, so the rule did not hide them. For example, `hostPolicy({ exclude: ["collections.examples.clear"] })` had no effect on a call of `collections.examples.clear`.
  
  - New option `alwaysOn` of `ProcedureServer.registerProcedure(procedure, options)`, `registerProcedures(procedures, options)` and `registerModule(module, options)`, with the new type `RegisterProcedureOptions`. True: the server serves the pin, also when its expose rule does not match the path. The default is false.
  - Only the procedures of the host set it. `createProcedureHost()` pins `host.health`, `host.info` and `host.metrics` with `{ alwaysOn: true }`. The server pins `events.subscribe` with `{ alwaysOn: true }`, because the topic rule is its expose rule.
  - Each other pin passes the same expose rule as a procedure of the registry: the lookup of each call (HTTP, WebSocket and MCP), `hasProcedure()`, `procedureOf()` and `procedureCount`. The manifests, the discovery and the MCP tool list already used the rule. The rule of the nested calls is the same as before.
  - `createProcedureHost()`: the option `expose` wins over the rule of the policy, for the server and now also for each face. `host.policy` has this rule. Before, the MCP face listed the tools of the rule of the policy.
  
  The behavior that changes:
  
  - A server with an expose rule does not serve a pin that its rule does not match. A call gets `NOT_FOUND`, as for a procedure of the registry that the rule hides.
  - A host with an expose rule serves only the collection procedures that its rule lists. An `exclude` of the policy hides one of them.
  - `host.health`, `host.info`, `host.metrics` and `events.subscribe` stay on, whatever the expose rule says.
  - A server or a host without an expose rule changes nothing.
  
  Migration steps:
  
  - A host with an `expose` rule must list the collection procedures that it serves, for example `collections.notes.*`. `host.*` and `events.subscribe` stay always on.
  - An app that pins its own procedures with `registerProcedures()` on a server with an expose rule: list them in the rule. Give `{ alwaysOn: true }` only to a procedure of the host itself.
  - The site: no change is necessary. Its servers have no expose rule.
  - An app: no change is necessary. Its server has an expose rule, but it pins no procedure and serves no collection.
  - The `mark` CLI and `procedure-server`: no change is necessary. They serve no collection, and `--expose` keeps `host.*` and `events.subscribe` on.
  - An app: no change is necessary. Its host has no expose rule.
  - The procedures host of an app: no change is necessary. Its rule `["collections.*", "app.*"]` lists the collection procedures. To hide `clear`, an `exclude` of the policy now has an effect.

## 0.12.2

No changes in this release.

## 0.12.1

### Patch Changes

- b89e3fe: The field `partition` reaches each collection procedure again (CLI-46). `withPartition()` gave the whole input to the schema of the operation, and the schemas of `find`, `patch` and `changes` check each field, so they refused `partition`. Thus `find` could not run on a collection with partitions. The schema of the operation now gets the input without the field, and the parsed input gets it back.

## 0.12.0

No changes in this release.

## 0.11.0

### Minor Changes

- 37c96a3: `createProcedureHost()` of `@procedures/peer` is one factory for each procedures server in Node. It gives the parts of a service of `@mark1russell7/service`, and `createPeer()` is a thin wrapper over it (server stack CLI-7, decisions D2, D3 and D4). This change is a break of the server stack, thus it is its own MINOR (decision D13).
  
  - New `createProcedureHost({ registry, policy, faces: { http, ws, mcp }, listen, collections })`. It gives `{ handler, upgrade, parts, dependencies, checks, controllers, info }` and `declare(svc)`. It starts nothing and installs no signal handler.
  - The parts: the procedure server (its stop parts of CLI-5), the stop parts of each face, and an `httpTransport` of `@mark1russell7/service/http` for each listener that the host owns. The faces of a listener mount on its mount list, so they share one port.
  - Without a listener, the app mounts `host.handler` and `host.upgrade` on its own listener.
  - The request tracking: each call goes through `life.request`, with the route `<face> <procedure>`. One route pattern for each face (`http *`, `ws *`, `mcp *`) matches each call. The function of the pattern gives the idempotency of each call: `repeatable`, `keyed` (an idempotency key) or `once` (decision D3).
  - Each call is a stream (decision D4). A stream stays in flight until its last item. A cut after the first item ends the stream with an error line, and the line tells the count of the items.
  - The faces are factories: `httpFace()` and `wsFace()` of `@procedures/peer`, and the new `mcpFace()` of `@procedures/mcp-server`. A face of another package has the same shape.
  - The collections come from the option `collections`. The host serves `collections.<name>.*`, and each storage is a dependency handle of the service.
  - `createPeer()` is for a process that has no service of its own. It declares the parts of its host in a service of its own, and starts `run()` of `@mark1russell7/service` on `embeddedProcess()`, a process port that installs no signal handler and never ends the process. `stop()` asks that lifecycle for its shutdown. The new option `profile` gives the profile of that service, and the default is `PEER_PROFILE`.
  - The WebSocket face refuses an upgrade that the server does not admit, with the path of each call: 401 without the token or for a refusal of the request hook, and 403 for a failed browser check. A request hook that admits a request without credentials lets the connection open.
  - New exports of `@procedures/peer`: `createProcedureHost`, `httpFace`, `wsFace`, `LOCAL_LISTENER_KNOBS`, `peerHostOptions`, `PEER_PROFILE`, `faceHandler`, `callOperations`, `operationOfCall`, and their types. `Peer.getHost()` gives the host of a peer.
  - `@procedures/mcp-server`: new `mcpFace()`. New option `httpOptions.mount` and method `McpServerTransport.handleHttp()`: a Streamable HTTP endpoint on a listener of another part. `McpServerTransport` takes each `RequestHandler`, not only a `Server`.
  - `@procedures/client`: new `ProcedureServer.procedureOf(method)`, and `ProcedureServer.admits(credentials)`: the request hook, the token check and the authenticate function of a call, for a connection before its first call.
  - `@procedures/peer` depends on `@mark1russell7/service` `^0.5.2`, for `embeddedProcess()` (SYS-27), and no longer on Express.
  
  The behavior that changes:
  
  - A peer has no `/health` and no `/api/health` route. The probes come from the runner. `checkServer()` of `@procedures/peer/lockfile` calls `host.info` with the token of the lockfile (a part of CLI-9).
  - A peer has one token: the token of its transports, or else the token of its policy. Two different tokens throw at `createPeer()`. The token applies to each face.
  - The token of a peer applies to the upgrade of each WebSocket connection, also for a transport with no token of its own.
  - `peer.stop({ grace })`: the grace has no effect, and the option is deprecated. The profile of the peer gives the drain, and `PEER_PROFILE` aborts the calls in flight at the start of the drain, as `stop()` without a grace did.
  - A refused browser request gets the error of wire v1: `FORBIDDEN` with a `reason`. Before, the peer sent its own JSON.
  - A peer starts one time. A `start()` after `stop()` throws: create a new peer.
  - A listener that the peer cannot use gives `The HTTP server cannot listen on <host>:<port>` or `The WebSocket server cannot listen on <host>:<port>`.
  - `HttpTransportConfig.cors: true` gives the CORS of `procedureHandler`: each origin, without credentials.
  
  Migration steps:
  
  - The site and an app: no change is necessary, unless they read `/health` of a peer. Then call `host.info` with the token.
  - The MCP host of an app: no change is necessary. To share the port of its procedures host, mount `mcpFace()` on its listener.
  - Apps under `run()`: build the procedures with `createProcedureHost()`, and call `host.declare(svc)` in the service of the process. Give `listen` for a port of the host, or mount `host.handler` and `host.upgrade` on the listener of the app.
  - A caller of `createPeer()` with a different token for each transport: give one token.
  - A Docker `HEALTHCHECK` or a probe of Kubernetes that read `/health` of a peer: use the probes of the service. Give the service `probeServer({ port, server_retry_after })` on a port of its own, or mount `probeHandler(health, { prefix: "/health" })` on the port of the app. Both come from `@mark1russell7/service/http`, and they answer `/health/startup`, `/health/readiness` and `/health/liveness`. The lockfile check of a client calls `host.info` with the token of the lockfile.
  - A test that read `/health` of a peer: call `host.info` with the token, or check the status 404.

## 0.10.0

### Minor Changes

- 254ee7b: `ProcedureServer` has stop parts in the shape of the runner of `@mark1russell7/service`, and its storages are dependency handles (server stack CLI-5, decision D2). This change is a break of the server stack, thus it is its own MINOR (decision D13).
  
  - New methods of `ProcedureServer`: `stopIntake()`, `drain(deadline, signal)`, `inFlight()` and `close()`. The server is a `TransportImpl` of the runner by its shape, and the types are structural: the root and `./browser` import no code of the runner.
  - `stopIntake()` refuses each new call with a retryable `UNAVAILABLE`, and ends each subscription of `events.subscribe`. The calls in flight continue.
  - `drain(deadline, signal)` waits until no call is in flight, or until the deadline on the clock of the server. When the signal aborts, each call that still runs gets the abort. The drain uses only the clock of the server, with no timer of its own.
  - `close()` aborts each call that still runs and stops the transports of the server. The intake stays stopped until the next `start()`, and a second close gives the same promise. `close()` does not close the storages.
  - New `storageHandles()`: one `StorageHandle` for each storage, also for a storage of two collections. A handle is a `DependencyHandle` of the runner by its shape: `connect` does nothing, and `close` closes the storage and removes its collections. The runner closes the handles after the transports close.
  - `start()` opens the intake again after `close()`, and the next calls get a new signal.
  - `stop({ grace })` is the parts in the sequence of the stages: `stopIntake()`, `drain()` for the grace, `close()`, and then `closeStorages()`. The server can start again, as before.
  - New exported types: `StopParts` and `StorageHandle`, from the root, `./browser` and `./server`.
  - `callsInFlight` is deprecated. Use `inFlight()`, which gives the same count.
  
  The behavior that changes:
  
  - The grace of `stop({ grace })` waits on the option `clock` of the server. Before, it waited on `setTimeout`. A test that gives a fake clock and stops with a grace must advance the clock.
  - During `stop()`, the intake stays stopped until the storages close. Before, a call that came while the transports stopped could start, and then find a closed storage.
  
  Migration steps:
  
  - The site, an app and the MCP host of another app: no change is necessary. `stop({ grace })` keeps its result. Change `server.callsInFlight` to `server.inFlight()`.
  - Apps under `run()`: declare the parts in the service of the process. Do not call `stop()`. Declare `svc.server("procedures", {}, server)`, and declare each handle of `server.storageHandles()` with `svc.dependency(handle.name, spec, handle)`. Give the server and `run()` the same clock, with the option `clock` of each.
  - A test with a fake clock that calls `stop({ grace })` with calls in flight: advance the clock by the grace, or stop without a grace.

## 0.9.2

No changes in this release.

## 0.9.1

### Patch Changes

- 61d60c6: Procedure paths of each length on each face (server stack CLI-28). A path has one segment or more. Each change is additive: each path of two segments or more keeps its method, its URL and its tool name.
  
  - `pathToMethod()` takes a path of one segment, for example `["morning"]`: its method has the empty service, `{ service: "", operation: "morning" }`. An empty path still throws. New `methodName(method)` gives the name with dots (`morning`, `docker.compose.up`).
  - HTTP: the URL of a path of one segment is `{base}/{operation}`, for example `/api/morning`. `procedureHandler`, `HttpServerTransport` and `rpcServerUrlStrategy` (`/rpc/morning`) read it, and `bodyPathAddressing()` takes a path of one segment too. A URL with one segment under the base path names a procedure now: an unknown one gets `NOT_FOUND`, not `INVALID_REQUEST`.
  - The version of the URL keeps its old form `{base}/{version}/{service}/{operation}`. Only the version makes three URL segments, so the forms do not collide. A path of one segment has no version in the URL, because `{base}/{version}/{operation}` reads as a service and an operation. The server ignores the version (wire protocol v1).
  - `defaultUrlPattern` URI-encodes each URL segment and decodes it again. Thus a segment with `/`, `?` or a space round-trips, and a segment never makes a URL separator. A segment of letters, digits, `-`, `.`, `_` and `~` keeps its URL.
  - `methodToPath()` keeps each empty segment but the empty service. Thus a method with `..` or a stray dot names no procedure and gets `NOT_FOUND`. Before, the empty segments fell away, so `/api/notes/..` could reach the procedure `notes`.
  - WebSocket, the message port and `LocalTransport` call a path of one segment. A handler of `LocalTransport` with the key `morning` answers it.
  - MCP: a path of one segment has a tool name, for example `morning`. When two procedures have one tool name after the join of the segments (`["a_b", "c"]` and `["a", "b_c"]` with `path.join("_")`), the face leaves out the two tools and writes the reason to stderr. Before, the face kept the last one, so a call could reach the wrong procedure. `host.tools()` gives the same list.
  - `WIRE-PROTOCOL.md` states the rule.
- 79f750a: A narrowing key on the wire, and an addressing hook for HTTP (server stack CLI-30 and CLI-31). Each change is additive: without the new key or the new option, the behavior stays the same.
  
  - A call can ask for a narrower capability than its principal holds, with the narrowing key `procedure-narrowing`. Its value is a `CapabilityRequest` as JSON (`clearance`, `effects` and `timeoutMs`), or a list of them.
  - Each face carries the key. HTTP has each line of the header `Procedure-Narrowing` (raw or URI-encoded JSON), the key in `X-Metadata` and a query parameter. WebSocket has the key in the metadata of a `request` frame. MCP has the key in the `_meta` of `tools/call` and the header of Streamable HTTP. In the process, the key of the metadata of `ProcedureServer.handle()`, `LocalTransport`, `invokeProcedure()` and `Client.exec()` applies.
  - No source replaces another: a gateway's header and the client's key of `X-Metadata` both apply. `invokeProcedure()` is the one place that applies the sources, for the call of a host, with the narrowing of `principalOf` and the new option `narrow`. The clearance is the meet of the clearance order, the effects are the intersection, and the deadline is the earliest. Each source can only narrow, in each sequence.
  - A valid part that asks for more has no effect: the meet removes it. A part that is not valid refuses the call, so a typo of a gateway does not leave the call wider. A part that is not well formed (not JSON, an unknown field, a time that is not a number) gives `INVALID_REQUEST`. A clearance outside the order, or two different clearances without a clearance order, give `FORBIDDEN` (reason `clearance`).
  - New option `debug` of `ProcedureServer`: `true` writes each report with `console.debug`, and a function gets each `ServerDebugReport`. The server reports each part of the narrowing that has no effect, and each refusal.
  - New options of `invokeProcedure()` and `invokePath()`: `narrow` (one more source) and `onNarrowingNotes` (the notes of the narrowing). New option `metadata` of `Client.exec()` and `Client.execStream()`: a local procedure gets it as `ctx.metadata`, and a remote call sends it.
  - New exports: `NARROWING_METADATA_KEY`, `NARROWING_HEADER`, `narrowingOf()` (the decoder of the key), `addNarrowing()` (adds a source to the key) and `narrowWithin()` (a narrowing of many sources that does not throw and gives notes). New types: `NarrowingNote`, `WireNarrowing`, `NarrowedCapability` and `ServerDebugReport`.
  - The default CORS headers include `Procedure-Narrowing`.
  - `procedureHandler` and `HttpServerTransport` copy each key of the query as an own property, so a `__proto__` key changes no prototype.
  - `@procedures/client/node`: new option `addressing` of `procedureHandler`. The hook gets the request and its body, and it gives `{ method, payload }`. `urlAddressing()` is the default, the URL format of `HttpTransport`. `bodyPathAddressing()` reads the path and the input from the body of a single endpoint, for example `POST /api/proc` with `{"path": ["notes", "list"], "input": {}}`. With it, the handler also takes the base path itself.
  - `HttpServerTransport` takes the same option `addressing`. With `bodyPathAddressing()`, its route also takes the base path itself.
  - New types of `@procedures/client/node`: `Addressing`, `CallAddress`, `UrlAddressingOptions` and `BodyPathAddressingOptions`.
  - `WIRE-PROTOCOL.md` specifies the narrowing key and its sources, the addressing hook, `procedureHandler`, the credentials of a request and the reasons of `FORBIDDEN`, with the four reasons of the browser checks.
- d0c9856: The partitions of a collection (roadmap CLI-17), two follow-ups of the review. A collection without partitions can have a dot in its name, and its topic `collections.<name>` stays a plain topic. `usePartitions` refuses a name with a dot, because the topic names the partition after the first dot. The documentation of `PartitionResolver` gives its contract: a partition of the caller or `null`, and not the partition of another tenant. One rule, `collectionTopicTarget(topic, repository)`, gives the collection of a topic to the read check and to the listener of the publisher. So a reader of `a` does not hear the collection `a.b`.
- b5db4d8: Under the root of the files of a host, the `git.*` procedures are confined, not refused (roadmap R33, tracker item O35). Without a root, nothing changes. PATCH: a procedure that the root refused now works in the root.
  
  - The core: `ProcedureContext.fsRoot` is the root of a confined call. `confineToRoot()` of `@procedures/fs` gives it to the handler of each confined procedure and of each program procedure.
  - The working folder `cwd` of each `git.*` procedure must be in the root, and its default is the root. The pathspecs, the `path` of `git.blame` and of the worktree procedures, and the `dest` of `git.clone` must be in the root too.
  - Under a root, git runs with `GIT_CEILING_DIRECTORIES` at the parent of the root, so it finds no repository above the root. The configuration of the system does not apply. The global configuration has only `user.name`, `user.email` and `init.defaultBranch` of the host.
  - The `-c` options turn off the hooks (an empty `core.hooksPath`) and `core.fsmonitor`. Only the transports https, http, ssh and git are permitted. Git does not go into a submodule.
  - Before the first command in a folder, git examines the repository. A repository outside the root (through a `.git` file or an alternate object folder), a repository with submodules, and a configuration key that starts a program are refused: `filter.*`, `diff.external`, `core.sshCommand`, `credential.helper`, `include.path` and the others. The error names each key.
  - `git.clone` and `git.remote.set` refuse a URL with `::` under a root.
  - `@procedures/git` now depends on `@procedures/fs` (for the rules of `@procedures/fs/root`).

## 0.9.0

### Minor Changes

- dc03903: The WebSocket client ignores a raw frame of the type `event`, as a frame of an unknown type. Before, it gave such a frame to `onEvent`, for a server outside this repository. No side of wire protocol v1 sends that frame (the type is reserved). `onEvent` now gets only the events of the subscriptions of the transport (`events.subscribe`). MINOR: a breaking change of behavior (the API is before 1.0.0).
  
  Migration: a server that sends raw `event` frames sends its events through `events.subscribe` instead (EVENTS.md). The client then gets them in `onEvent`, with the id of the subscription.

### Patch Changes

- 8bb469c: The partitions of a collection (roadmap CLI-17). One `collections.<name>.*` surface serves several partitions, for example one for each tenant. `ProcedureServer.usePartitions(name, { storageOf, resolve })` registers the storage of each partition and the resolver. The resolver gives the partition of each call from its context, so the tenant comes from `ctx.principal`. The input can ask for a partition, and the resolver can refuse the call (`FORBIDDEN`, reason `partition-not-allowed`).
  
  `RepositoryProvider` has the new optional methods `getPartitionStorage`, `hasPartitions` and `resolvePartition`. A repository without them refuses a partition. The events of a partition go to `collections.<name>.<partition>`.
  
  A subscriber of `EventPublisher` names the partition that it asks for, and the publisher resolves it with the same resolver. So a subscriber cannot name the topic of another tenant. A change of behavior for safety: a topic `collections.<name>.<partition>` of a collection without partitions is refused. Before, each subscriber with the read of the collection got it. New exports: `PARTITION_PATTERN`, `collectionTopicPartition`, `CollectionPartitions`, `PartitionInput` and `PartitionResolver`.
- dca28c1: The packages accept `@mark1russell7/service` 0.5.1 and later 0.5 versions, and `@procedures/client` accepts `@mark1russell7/algebra` 0.7.1. Before, the range `^0.4.1` stopped below 0.5. An application on service 0.5 then got a second copy of service inside the client.
  
  - The client uses only the `/backoff`, `/heartbeat` and `/testing` entries of service. The code of `/backoff`, `/heartbeat` and the clock is the same in 0.4.1 and 0.5.1. `/testing` only gets new exports.
  - The public API of the client does not change.

## 0.8.1

### Patch Changes

- 2d3f235: The procedure faces of Node without a framework, a request hook for credentials, and the credentials mode of `fetch`. Each change is additive: the old behavior stays.
  
  - `@procedures/client/node`: new `procedureHandler(server, options)` gives a request handler of `node:http`, `(req, res) => boolean`. It takes each request under `basePath` (default `/api`) and gives `false` for each other request, so the routes of the application share the listener. It speaks the wire of `HttpServerTransport` with the error codes of wire v1, and has CORS, `secretHeaders`, `secretQuery`, a Connect middleware and the stop parts `start`, `stopIntake`, `drain`, `inFlight` and `close`.
  - `@procedures/client/node`: new `upgradeHandler(server, options)` gives an upgrade handler for the "no server" mode of `ws`. Two endpoints of different paths share one listener. The entry also exports `WebSocketServerTransport`, `defaultServerUrlStrategy` and `rpcServerUrlStrategy`.
  - `HttpServerTransport` is a thin Express shim over `procedureHandler`, and keeps its former codes. `WebSocketServerTransport` takes only the upgrades of its path: two transports on one server now both work, and the option `server` is optional.
  - New option `principalOf` of `ProcedureServer` and `hostPolicy`: a request hook that reads the cookies, the headers and the query of a network request. It gives a bearer token for the token check, a principal and a narrowing of the capability. The procedure reads the principal as `ctx.principal`. New `requestCredentials` and `cookiesOf`.
  - A `Cookie` or `Proxy-Authorization` header no longer goes into the root of the metadata of an HTTP request. The secret headers stay in the credentials only.
  - CSRF: ambient credentials (cookies) are trusted only from a named origin. With `principalOf`, a face accepts a browser request only from its own origin or a named origin. On `procedureHandler` and `upgradeHandler`, a request with a `Cookie` header gets the same check: `"*"` does not permit another origin for it. `principalOf` with the origin `"*"` and no named `allowedOrigins` is refused at construction. `HttpServerTransport` and `WebSocketServerTransport` keep their former checks for a server that reads no cookies. With an `authenticate` function, a request with a cookie needs a named origin. The new server option `ambientCredentials` (and `ProcedureServer.ambientCredentials`) tells the faces how the server reads cookies. New `hasAmbientCredentials(headers)`, and `checkBrowserRequest` takes an optional `ambient` flag. A server whose `authenticate` reads no cookie keeps the former check with `ambientCredentials: false`.
  - `HttpTransport`: new options `credentials` (for example `"include"` for a cookie session on another origin), `requestInit` and `fetch`.
- 1aa9ef7: The collection storages get a JSON query language with a query policy, change batches and patches in one step, and the sync of `@procedures/store` runs on the service clock and backoff (server stack CLI-20, CLI-14, CLI-13, CLI-34).
  
  - The query language is in the core, in the new entry `@procedures/client/query`, which imports nothing else. It is the one copy (CLI-34). `@procedures/collections` now depends on `@procedures/client` for it, and exports the same names again.
  - The selector is JSON: a subset of the query selectors of MongoDB. `queryEntries()` is the reference, and `selectorProblems()`, `queryOptionsProblems()`, `compileSelector()`, `matchesSelector()` and `compareStorageValues()` are exported.
  - A query policy (`StorageQueryPolicy`) limits the operators, the length and the flags of a `$regex`, the clauses and the depth of a selector, the lists of `$in`, `$nin` and `$all`, and the limit. The default policy does not permit `$regex`. A pattern that repeats a repetition, for example `(a+)+`, is always an error.
  - `CollectionStorage` of `@procedures/collections` has the optional `query(selector, { sort, skip, limit }, policy)`, `observe(observer)` and `patch(id, fields)`. A caller tests for each one. A storage without them still follows the contract.
  - `observe()` gives one batch of `set`, `delete` and `clear` changes for each write that changes the storage, before the write resolves. The write methods take `{ origin }`, and each change has it.
  - `patch()` takes a JSON Merge Patch (RFC 7386), or the operations `{ $set, $unset }`, which can set `null` and nested field paths. A patch that mixes the two forms is an error. `applyPatch()`, `mergePatch()` and `patchProblems()` are exported.
  - `InMemoryStorage` has the three methods, and the options `queryPolicy` and `onObserverError`. `StorageListeners` is the set of listeners that the storages share.
  - The contract suite of `@procedures/collections/testing` tests the selectors against `queryEntries()`, with fixed and random selectors, the refusal of `$regex` by default, and, with `createWithQueryPolicy`, the opt-in of `$regex` and each limit of a policy. It also tests the two forms of a patch, the patches at the same time, and the batches with their origins.
  - The core collection procedures have `collections.<name>.find` (it reads) and `collections.<name>.patch` (it reads and writes, idempotent). `find` refuses a selector or a limit that the policy does not permit with `VALIDATION_ERROR` and the reason, and a `find` without a limit gets at most `DEFAULT_FIND_LIMIT` (1000) items. It gives the selector and the policy to `query()` of the storage, or runs it on the entries. `patch` uses `patch()` of the storage, or a read and a write, one patch of an id at a time.
  - `createCollectionProcedures(name, { queryPolicy })` and `ProcedureServer.registerCollectionProcedures(name, { queryPolicy })` take the policy of the host.
  - The `CollectionStorage` of the core has the same optional methods and the write options. Its new types are exported from the root, `./browser` and `./procedures`.
  - `ApiStorage` has `query()` (the procedure `find`, or the entries of an older server) and `patch()` (the procedure `patch`). Its option `queryPolicy` adds limits of the client.
  - `ApiStorage` waits `backoffDelay` of `@mark1russell7/service/backoff` between its tries, with full jitter, on the option `clock`. The timeout uses the clock too. The new options are `retryFactor`, `maxRetryDelay`, `retryJitter`, `clock` and `random`. An error with `retryAfterMs` gets at least that wait.
  - `HybridStorage` has `query()` and the option `queryPolicy`. Its timers run on the option `clock`, and the delay after a failure grows with the option `backoff`. `getStatus()` and `onStatus()` give the state of the sync and its failures. The storage writes nothing to the console.
  - `SyncedProcedureRegistry` takes the option `clock` for its auto-sync. Its status has the failures of the auto-sync and of the write-through writes, and `onStatus()` sends them.
  - `SqliteStorage` has `query()`, `patch()` and the option `queryPolicy`. A patch runs in one transaction.
  - `@procedures/store` depends on `@mark1russell7/service`, and `@procedures/collections` depends on `@procedures/client`.
- 2523b1b: One MCP host factory, `createMcpHost()`, and the questions of a procedure to the person at the caller (CLI-10, CLI-12). PATCH: new exports and new optional options before 1.0.0. The old exports and their behavior stay.
  
  - `@procedures/mcp-server`: `createMcpHost(options)` builds the registry (or the modules), the tool surface, the read-only narrowing, the host policy, the `ProcedureServer` and one `McpServerTransport` for each face (stdio, Streamable HTTP, SDK transports). The stdio face stops the host when its input ends, and `host.closed` resolves. `mcp.serve` and the dev-tools server use the factory. Thus `mcp.serve` gets its options from `hostPolicy()`, and it takes `readOnly` and `instructions`.
  - `@procedures/client`: `ctx.elicit` asks the person at the caller for input or a confirmation. The helpers `elicitInput()` and `elicitConfirmation()` give the action `unavailable` with a reason when no one can answer. `elicitWithPolicy()` adds the consents of the operator (`operatorConsent`), and `ask: false` turns the questions off. The operator answers only when the face cannot ask. A failed question of a face that can ask (a timeout, a lost connection) gives `unavailable`, and an abort gives `cancel`. `ServerRequest` and `InvokeOptions` get `elicit` and `progress`.
  - `@procedures/client`: `ctx.progress` tells the caller the progress of the call of the host. `metadata.untrusted` declares the output fields with text from outside the host, and `metadata.title` gives the title of a tool. `metadata.toolHints` can make a tool look more dangerous than its effects (`readOnlyHint: false`, `idempotentHint: false`, `destructiveHint: true`, `openWorldHint: true`). The registry refuses each other value, and `toolHintsOf()` gives the hints with the override.
  - `@procedures/mcp-server`: `McpServerTransport` answers `ctx.elicit` with MCP elicitation (form and URL), over stdio and Streamable HTTP. It sends `ctx.progress` as `notifications/progress`, and it gives the instructions of the server. An untrusted field goes in envelopes with a random id, and its text cannot close its envelope. The option `content` can give other text blocks for a result. The option `json: "compact"` gives the JSON of the default blocks on one line. The option `toolName` gives the name of each tool, so a server that moves to the host keeps its tool names. A call finds its procedure by the tool, not by the decoded name. Each tool call over Streamable HTTP carries the credentials of its HTTP request, so the request hook `principalOf` and the token check of the server apply to it. A server that reads cookies gets the CSRF rule on this face too.
  - `@procedures/mcp`: a tool gets `title` from `metadata.title`. In the output schema, each untrusted field is a string.
  - `@procedures/mcp-dev-tools`: `createDevToolsHost()` gives the MCP host as `mcp`. `dist/server.js` ends its process when the client closes the input of stdio. The tool list stays the same.
- c559b00: `HybridStorage` captures the writes of the application to its local copy, keeps its sync state after a reload and takes a push feed of the remote changes. Each write of the core collection procedures publishes a change event (server stack CLI-21, CLI-15, decision D9).
  
  - `HybridStorage.observe(observer)` gives one batch of changes for each change of the storage. A write of the storage gives its batch with the origin of its options. A pull and a delta of the feed give their changes with the origin of the option `syncOrigin` (`"sync"` by default). In `remote-only` mode, the batches tell the writes of the storage to the remote.
  - The option `origin` of `HybridStorage` is the tag of the storage (a random `hybrid-…` tag by default). Each write of the storage to the local copy and to the remote has it. The write methods of `HybridStorage` and `ApiStorage` take `{ origin }`.
  - `capture: "observe"`: the storage observes the local copy and queues each change with another origin. Thus an application can write to the local copy directly, for example with the synchronous writes of a SignalDB collection. In `write-through` and `remote-only` mode, the storage sends a captured change at once.
  - The option `syncState` takes a `SyncStateStore`: `MemorySyncStateStore`, or `IndexedDbSyncStateStore` of `@procedures/store/indexeddb`. The store keeps the cursor and the base versions. A new storage with the same store and a durable local copy asks only for the changes since the cursor, and it finds the conflicts of the base versions. A failure of the store goes to the status (`operation: "store"`, `SyncStateError`), and the storage goes on.
  - The option `feed` takes a `RemoteChangeFeed`. A delta whose `since` is the cursor applies without a read of the remote. A gap, a lost event, a new subscription or another delta makes one pull. A delta that comes during a pull applies after the pull, so the pull does not erase it.
  - In `write-through` mode, a pull or a delta does not write over an own write that waits for the remote, a set or a delete. The storage keeps the remote value of the id, and after the write it reads the id again: then the rules of a pull decide. A read of a missing id does not bring back an item whose own delete waits.
  - With `versionOf`, the storage keeps the versions of its own writes until their echoes come (option `echoWindow`, 30 seconds by default). The echo of an older own write does not write over a newer local write.
  - `EventsChangeFeed` of `@procedures/store` is the feed of the change events. Its source is a `Client`, a `WebSocketTransport` or another transport. It treats the events as hints: a gap of the numbers, a lost event, a hint and each confirmation of the subscription call `onGap()`.
  - The core collection procedures publish `CollectionChangeEvent` `{ since, version, changed, deleted, origin }` on `ctx.bus`, under the topic `collections.<name>` (`collectionChangeTopic()`), while a subscriber listens. The changes come from `getChangesSince()` of the storage, and the events of one storage make a chain of versions. The option `changeEvents` of `createCollectionProcedures()` turns them off, or gives the topic of each call: the partition of CLI-17 goes there.
  - A value reaches a subscriber only through the checks of a read. By default, an event has the ids and the versions only, and `EventsChangeFeed` gives it to `onHint()`: `HybridStorage` reads the values with `changes`, and a hint with only deletes applies without a read. With `changeEvents: { values: true }`, an event also has `values`: each row `{ id, value }` passes the output filter of the host (`admitItem`) for each subscriber, and a refused id goes in `withheld`, so the storage pulls it.
  - `EventPublisher` refuses a topic whose reads the capability of the call does not permit (`FORBIDDEN`, `effects-exceeded`). Its new option `reads` gives the reads of a topic. The default, `collectionTopicReads()`, gives `collection:<name>` for `collections.<name>` and `collections.<name>.<partition>`. `ctx.admit` gives a procedure the output filter of its host for the data that it sends later.
  - The syncs of one `HybridStorage` run one at a time: the deltas and the hints of the feed, the pulls, the pushes, the reads after an own write and the mode switches. A remote delta and a full sync never run at the same time.
  - The write inputs of the collection procedures take an optional `origin` (1 to 256 characters). The procedure gives it to the storage and to the event. A server before this change ignores the field.
  - `Client.subscribe()` and `Client.events()` subscribe to the topics of the bus of the server through the middleware and the context of the client. A subscription has no deadline: the timeouts of the client do not apply to it, and only `metadata: { timeout }` in its options gives one.
  - New exports: `collectionChangeTopic`, `CollectionChangeEvent` and `CollectionChangeEventsOptions` from `@procedures/client`, `./browser` and `./procedures`. `EventsChangeFeed`, `MemorySyncStateStore`, `SyncStateError` and the types `RemoteChangeFeed`, `RemoteChangeListener`, `RemoteChanges`, `EventSubscriber`, `ChangeEventSource`, `EventsChangeFeedOptions`, `SyncState`, `SyncStateChange` and `SyncStateStore` from `@procedures/store`. `IndexedDbSyncStateStore` and `MemorySyncStateStore` from `@procedures/store/indexeddb`.

## 0.8.0

### Minor Changes

- 4b09a03: `debounceChannel()` and `throttleChannel()` take a `Duration`, as every other time of the client does since 0.3.0. A plain number of milliseconds throws a `TypeError`. A new option `clock` gives the clock of their timers, for example a fake clock in a test. MINOR: a breaking change of a signature (the API is before 1.0.0).
  
  Migration: `debounceChannel(bus, "in", "out", 300)` becomes `debounceChannel(bus, "in", "out", ms(300))`.
- 698e24d: Three gaps of the remote events (`documentation/EVENTS.md`) are closed. The option `backoff` of a subscription changes, so this release is breaking for a caller that gives it.
  
  - **Shared subscriptions.** The subscribers of the same topics with the same options on one transport share one call: one `request` on the wire, with a count of its subscribers. Only the last unsubscribe sends the `cancel`. Before, each `subscribeRemote()`, `remoteEvents()` or `transport.subscribe()` made its own call. Each subscriber keeps its own id, its own `ready` and its own queue of at most 1024 events. A late subscriber gets no replay: its `ready` resolves at once, and its `seq` starts at 1. An error or an end of the shared call goes to each subscriber. `WebSocketServerTransport` shares the subscriptions of one connection.
  - **The end at `clear()`.** `clear()` and `clearAll()` of the bus of the publisher end each subscription of a cleared topic. The subscriber first gets the events of the queue, then the error `TOPIC_CLEARED` (new protocol code, HTTP 410, not retryable) through `onError`, `ready` or the iterator. Before, the listeners went, and the subscriber saw no end. The new option `onClear` of `EventBus.on(channel, handler, { onClear })` (type `EventListenOptions`) gives the same notice to a local handler.
  - **The limit of the resubscribe.** The new option `maxAttempts` (default 10) is the number of resubscribe tries without a confirmation. When the tries run out, the subscription ends with a `SubscriptionError` that has the code of the last failure. Before, a subscription over HTTP resubscribed forever. The WebSocket transport uses `reconnect.maxAttempts` (default `Infinity`), so its behavior stays. The new option `clock` is the clock of the backoff, for a fake clock in a test. `SubscriptionHooks` has the new fields `maxAttempts` and `clock`.
  
  Migration: the option `backoff` is an object of durations (type `ResubscribeBackoff`), with the names of the `reconnect` options of `WebSocketTransport`: `initialDelay` (default `ms(250)`), `maxDelay` (default `seconds(30)`), `backoffMultiplier` (default 2) and `jitter` (default 1). Before, it was a function of milliseconds. A function or a plain number throws a `TypeError` at the call. For the old behavior over HTTP, give `maxAttempts: Infinity`.
  
  ```ts
  // Before
  subscribeRemote(transport, "orders.created", handler, { backoff: (attempt) => Math.min(30_000, 500 * 2 ** (attempt - 1)) });
  // Now
  subscribeRemote(transport, "orders.created", handler, { backoff: { initialDelay: ms(500), maxDelay: seconds(30), jitter: 0 }, maxAttempts: Infinity });
  ```
- d25805a: `ProcedureServer.useStorage` with `close` waits for the calls on the old storage before it closes it. Before, it closed the old storage at once, and a call that started on it could fail as closed.
  
  MINOR: the call of `useStorage` with `close` can now take up to 30 seconds to resolve. That is a change of behaviour that a caller can see. Give `grace: ms(0)` for the old behaviour.
  
  - The new calls use the new storage at once. The server waits only for the calls that took the old storage. A stream holds its storage until its end.
  - The new option `grace` of `UseStorageOptions` is the longest wait, a `Duration`. A plain number throws a `TypeError`. The default is 30 seconds, `TIMER_DEFAULTS.server.storageGraceMs`. 0 closes at once.
  - When the time ends, the server closes the old storage. A call that still uses it then fails with the error of a closed storage.
  - The new option `clock` of `ProcedureServerOptions` is the clock of this wait. A test gives a fake clock.

### Patch Changes

- 4b09a03: New `callerOf(...modules)` in the root and the browser entry. It gives a function that runs the procedures of the modules and gives one value. It makes the registry of the modules at the first call and does not use the global registry. An app wrote the three steps itself before: `createRegistry`, `invokePath` and `outputValue`. PATCH: a new export (the API is before 1.0.0).
- aa6e3aa: `ApiStorage` has `getIds()`. A full pull through it does not read each entry for the ids.
  
  - The collections have the procedure `collections.<name>.ids`. It gives the ids in the order of the entries, without the values. Its effects read the collection and write nothing. A storage without `getIds()` gives the ids of its entries.
  - The `CollectionStorage` of the core has the optional method `getIds()`, as the `CollectionStorage` of `@procedures/collections` has.
  - `ApiStorage.getIds()` uses the procedure `ids`. An older server without it answers `NOT_FOUND`. Then the storage reads the ids from the entries, and it does not ask for `ids` again.
  - `ApiStorageOptions.operations` takes `ids`, the name of the operation. The default is `ids`.
- 4b09a03: `bus.once()` rejects with an `AbortError` when `clear()` or `clearAll()` removes its channel. Before, its promise never settled.
- 600c497: A server on port 0 tells its real port.
  
  - New `HttpServerTransport.port()` returns the port that the server listens on. With the option `port` 0, the system gives a free port, and the function returns that port.
  - `peer.getEndpoints()` gives the real port of each HTTP and WebSocket endpoint. Before, a peer on port 0 gave the address `:0`.
  - The tests of the body and the stop of the peer listen on port 0. Before, a helper found a free port and closed it before the peer took it, so one CI run failed with `EADDRINUSE`.
- 7c2e7f7: The `onAfterRetry` hook of `createRetryMiddleware` hears of a failure when the reader stops at the error item. A `Client` with `throwOnError` (the default) stops there. Before, the hook ran after the yield of that item, so it ran only for a success. Now it runs when the call ends: after the last item, or when the reader stops. A thrown error and an abort still do not call it. PATCH: a bug fix.
- 90ea741: A procedure can declare its rules under a root of the files in `metadata.fsRoot` (the new type `FsRootRules`): the inputs that name a path, or the reason that a root cannot confine it. A handler gets `ctx.caller`, the procedure whose handler made the nested call. The framework sets it from the invocation, so an input cannot change it (roadmap R33).
- c4cfa34: `ProcedureServer.useStorage` with `close` keeps an old storage open while another collection still uses it. The server closes it when the last collection leaves it. Before, the close broke the calls of the other collection.

## 0.7.0

### Minor Changes

- 841d083: An NDJSON stream over HTTP gets keep-alive lines. Before, a proxy or a client with an idle timeout (for example 300 s) closed a long procedure that was quiet for that time.
  
  - `HttpServerTransport` writes a keep-alive line, a blank line, after each quiet time of the new option `keepAlive` (default `seconds(15)`, `TIMER_DEFAULTS.httpServer.keepAliveMs`). Each line starts the time again. No keep-alive line comes after the `done` line, an `error` line, an abort or a closed connection. `keepAlive: false` turns it off.
  - The new option `clock` of `HttpServerTransport` is the clock of the keep-alive timers. A test gives the `fakeClock` of `@mark1russell7/service/testing`.
  - A keep-alive line has no `seq`, so the sequence check of the reader sees no gap. `WIRE-PROTOCOL.md` specifies the line: it is an additive change of protocol v1, because each reader skipped a blank line before.
  - New `writeNdjsonStream(res, items, options?)` in `@procedures/client/node`. It writes the NDJSON stream response of protocol v1 for a `ServerResponse` of `node:http`, without Express. It writes the headers, the `item`, `done` and `error` lines with `seq`, and the keep-alive lines. It waits for `drain` when the buffer is full, and it stops when the connection closes or `signal` aborts. Its options are `signal`, `keepAlive`, `errorOf` and `clock`. `HttpServerTransport` uses it, so the two write the same bytes.
  - `HttpTransport` gives each item of an NDJSON stream the metadata key `stream` with the value `true` (the new constant `STREAM_ITEM_METADATA_KEY`). The error item that ends the stream has it too. The key does not cross the wire, and the client removes a key `stream` that the peer sent.
  - When the client goes away while the handler is quiet, the writer of the stream stops at once. Before, it waited for the next item of a handler that ignores its signal.

### Patch Changes

- 389b054: A token check no longer tells the length of the token through its time. The peer compares the SHA-256 digests of the two tokens with `timingSafeEqual`. The `tokenMatches` of the client, which runs in a browser too, compares each character of the expected token for each presented token. Before, a token of another length returned at once. A re-audit found it.

## 0.6.0

No changes in this release.

## 0.5.0

### Minor Changes

- 09e5566: Remote events (`documentation/EVENTS.md`): a peer subscribes to the topics of the event bus of another peer. A subscription is a streaming call of the procedure `events.subscribe`, so it uses the frames of each call: credit is the backpressure, and a cancel is the unsubscribe. It works over WebSocket in the two directions, HTTP with NDJSON, a message port and the local transport. The protocol stays v1.
  
  - `WebSocketTransport.subscribe(topics, handler)` gives the unsubscribe function, with the `ready` promise of the first confirmation. `WebSocketTransport.events(topics)` gives an async iterator. After a drop, the transport resubscribes on the new connection.
  - `subscribeRemote()` and `remoteEvents()` do the same over each transport. After a failure that a retry can repair, they resubscribe with a backoff.
  - `ProcedureServer` has the option `events`: a bus, a topic rule (`topics`), an `allow` function and a `buffer`. The server pins `events.subscribe` outside its registry, so it is not an MCP tool. `ProcedureServer.publish()` emits on the bus. `stop()` ends each subscription with `UNAVAILABLE`.
  - `WebSocketServerTransport.subscribe(connectionId, topics, handler)` and `events(connectionId, topics)` subscribe to the bus of a client. `LocalTransport` takes an `EventPublisher` with its option `events`.
  - The delivery is at most once, in the order of `emit()`. When the queue of a slow subscriber is full, the publisher drops the oldest event, and the next event tells the loss (`dropped`).
  - The new error code `TOPIC_NOT_FOUND` (404) is for a topic outside the topic rule. A topic that `allow` refuses gives `FORBIDDEN` with the reason `topic-not-allowed`.
  - The `onEvent` option of `WebSocketTransport` is now a wrapper: it gets each event of each subscription of the transport. A raw `event` frame still goes to it.
  - The WebSocket client does not warn about a `stream` frame of a call that it cancelled. The WebSocket server ignores a late `stream`, `response` or `error` frame of a call that it stopped. Before, it answered such a frame with an `error` frame.
- ab77f75: Sequence numbers of the stream frames (`documentation/WIRE-PROTOCOL.md`). Before, a duplicate `stream` frame gave a duplicate item. The change is additive, and the protocol stays v1.
  
  - Each `stream` frame has the field `seq`: 1 in the first frame of a call, and one more in each next frame. The end frame has a number too. Each NDJSON line `item` or `done` has the same field.
  - The receiver drops a frame whose `seq` is not above the last one. Thus a duplicate frame or a late frame gives no item.
  - A gap does not end the stream, because the delivery is at most once. The next item has the number of lost frames in the metadata key `stream-gap` (`STREAM_GAP_METADATA_KEY`), and the console gets a warning. The receiver gives back the credit of the lost frames.
  - A frame without `seq` comes from an older peer. The receiver takes it as before.
  - The rules apply to WebSocket in the two directions, the message port and HTTP with NDJSON. The local transport has no frames.
  - `WebSocketMessage` has the optional field `seq`.
- a47bee6: The hosts serve the remote events (`documentation/EVENTS.md`).
  
  - `hostPolicy()` takes the option `events`: the topic rule, with an optional bus, `allow` function and buffer. `procedureServerOptions()` gives it to the `ProcedureServer`, which pins `events.subscribe`. `HostPolicy` has the new field `events`.
  - `procedure-server` and `mark serve` have the option `--events <patterns>`. The option is repeatable, and it takes comma-separated patterns: exact names, prefixes (`orders.*`) or `*`. `parseTopicPatterns()` checks them.
  - `mark --server` has the same option `--events`.
  - These hosts always serve `events.subscribe`. Without `--events`, they serve no topic, and each subscription gets `TOPIC_NOT_FOUND`. The bus is the global bus, which is also the `ctx.bus` of their procedures.
  - The MCP server serves no events, because its transport carries only MCP.
  - `mark --port`, `--host`, `--transport` and `--events` without `--server` are an error now, also before `serve` and `mcp`. Before, `mark --port 4000 serve` ignored `--port`.
- bc74091: Two changes for the contract of `CollectionStorage`:
  
  - The collection procedure `collections.<name>.get` takes the input `found: true`. Then its output is `{ found, value }`, so a stored `null` and a missing id give different outputs in one call. Without `found`, the output is the item, as before.
  - `ProcedureServer.stop()` and `closeStorages()` close each storage one time, also a storage of two collections, and remove the storages from the server. Before, a server that started again used the closed storages.

### Patch Changes

- 0f75644: The dependencies go to `@mark1russell7/algebra` `^0.7.0` and `@mark1russell7/service` `^0.4.1`. A host that uses algebra 0.7.0 gets one copy of it. Algebra 0.7.0 only adds to 0.6.0.

## 0.4.0

### Minor Changes

- d919678: `ERROR_REGISTRY` agrees with `ERROR_CODES` of the wire protocol. `ERROR_CODES` is the source: the registry has an entry for each code of the protocol, and that entry takes its HTTP status and its retry flag from `ERROR_CODES`. Changes that a caller sees:
  
  - `TIMEOUT` has the status 504 and is not retryable (before: 408, retryable).
  - `INTERNAL_ERROR` is not retryable (before: retryable).
  - `ABORTED` has the status 499 (before: none).
  - The codes of the protocol that the registry did not have (`HANDLER_ERROR`, `VALIDATION_ERROR`, `UNAVAILABLE` and the others) have entries, with the meaning of the protocol as their texts.
  - `errorCodeToHTTPStatus` gives the status of `ERROR_CODES` for a code of the protocol, for example 504 for `TIMEOUT`.
- b2a1a1e: A handler error keeps its own code on each face, as `WIRE-PROTOCOL.md` says. `errorResponse` (the server, and through it HTTP, WebSocket and MCP) and `LocalTransport` give the code of the thrown error when it is a string. Before, they changed it to `HANDLER_ERROR` for a value, and `LocalTransport` also for a stream. An error without a code is still `HANDLER_ERROR`.
  
  The HTTP status follows the code: a code of `ERROR_CODES` gets its status, another code of `ERROR_REGISTRY` gets the status of the registry, and each other code gets 500. For example, a handler error with the code `UNAVAILABLE` now gives 503.
- 057d69a: `client.import` gives `success: true` only for a procedure reference: an object whose `$proc` is a list of texts. Other JSON, for example `42`, an object without `$proc` or a list of calls, gives `success: false` and an error. Before, each JSON value gave `success: true`.
- 057d69a: `client.isObject` gives true only for a plain object: an object literal, or an object without a prototype. A `Date`, a `Map` or another class instance gives false. Before, each object that is not an array gave true.
- 057d69a: `client.stringifyJson` and `client.export` refuse a missing value (undefined) with `VALIDATION_ERROR`, because undefined has no JSON text. Before, the call failed with `OUTPUT_VALIDATION_ERROR`. The `value` field of `client.stringifyJson` and the `procedure` field of `client.export` are now required. A value without JSON text, for example a function, gives an error from `client.stringifyJson` and an error result from `client.export`.
- 057d69a: `client.mod` refuses `b = 0` with the error `Division by zero`, as `client.divide` does. Before, it gave `NaN`.
- afd6a19: The `client-registry` command is removed. `mark` finds the packages, and the `/register` entries register them.
- 057d69a: `client.unique` compares the items by value: two equal JSON values are duplicates. An array compares by its items in order, and a plain object by its fields in any order. With `key`, the values of the field compare by value too. The result keeps the first item of each value, in the order of the input. Before, objects and arrays compared by reference, so two equal objects both stayed.
- 4e751da: The new entry `@procedures/client/node` exports a `WebSocketTransport` whose sockets are of the `WebSocket` class of the `ws` package. A Node application gets `terminate()` without the option `webSocket`: a drop by the heartbeat or by the time limit of the handshake ends the socket at once. The option `webSocket` still gives another class. The other entries keep the global `WebSocket`, and the browser entry does not import `ws`.
  
  A socket of the `ws` package that closes during its handshake emits an error. Before, the transport removed its error handler first, so a handshake timeout or a `close()` during the handshake ended the process with an uncaught error. The transport now keeps a handler that ignores that error.

### Patch Changes

- 057d69a: The description of the `match` field of `client.filter` lists all 11 modes. Before, it did not name `gt`, `gte`, `lt` and `lte`.
- 057d69a: The input schemas of `client.not`, `client.all`, `client.any` and `client.none` say "values", not "values or calls". These procedures do not run a call in their operands: a call is an object, thus truthy. In a program, the calls of their input run first, as for each procedure that is not control flow. `client.and` and `client.or` run calls. The behavior does not change.

## 0.3.0

### Minor Changes

- b2a3e3a: The bidirectional peer (roadmap R24). The calls over one WebSocket go in the two directions with the same frames: a request, then a response, an error or a stream with credit, and a cancel. The client serves the calls of the server with the new `serve` option of `WebSocketTransport` (for example a `ProcedureServer` with its registry), so a call gets validation, the expose rule, the capability, streaming, cancel, the signal and the deadline. The server sends them with `callConnection()`, or with a `Client` over `transportFor(connectionId)`, and a peer has `connections()` and `clientFor(connectionId)`. `callClient()` and `onServerRequest` stay as wrappers of the new calls, and the old `server-request` frames are no longer sent. The shared code of the two sides (`OutgoingCalls`, `IncomingCalls`) serves the calls of the client too.
- a8c47f1: The cache (roadmap R13). Two calls with the same key at the same time make one request: the second one waits for the first and gets a copy. With the new option `effects` (for example `effectsIn(registry)`), a write that succeeds deletes the cached entries of the methods that read one of its resources. `invalidateCache(middleware, matches?)` deletes entries by method. A response whose key changed during the call is not stored, so an auth layer inside the cache cannot give the response of one user to another. The idempotency key and the remaining time of a call are not part of the key.
- 381ce3a: Cancellation scopes and a graceful stop (roadmap R14). `ProcedureServer.stop({ grace })` refuses new calls with a retryable `UNAVAILABLE` and lets the calls in flight end until the grace time ends, then aborts them (`peer.stop({ grace })` passes it; `mark --server` and the `server` bin give 5 seconds). The signal of each call joins its request and the server, and `callsInFlight` counts the calls, streams included. `exec()` and `execStream()` take a `signal`. `LocalTransport` takes `interceptors`, `capability` and `clearanceOrder`, and gives a call the deadline that its client sends, so a client timeout ends a local handler too. `mark` aborts a command in its own process on the first Ctrl+C. A remote leaf of `route()` and `server.call` send the deadline of their caller, and `server.call` relays the signal.
- ae7f05f: The clock of the timers, and the state machines as data (roadmap R35). The retry, the circuit breaker and the WebSocket client take a `clock` option: a `Clock` gives the monotonic time and starts the timers, and `realClock` is the default. The shape is the `Clock` of `@mark1russell7/service`, so its `fakeClock` fits, and a test gets exact times. `WEBSOCKET_CONNECTION_MACHINE` and `CIRCUIT_BREAKER_MACHINE` are `mark1russell7.machine/1` documents with their knobs, events and timers. The WebSocket client and the circuit breaker report each change of their state to `onTransition`, and `replayTransitions()` replays the reports against a document. The heartbeat of the WebSocket client uses one timer for each interval in place of `setInterval`.
- 7873940: The collection mode switch (roadmap R28). `HybridStorage` has four modes: `local-only` (no remote call, each write waits in the queue), `write-through`, `write-back` and `remote-only` (no local copy). The option `mode` gives the first mode, and `writeStrategy` stays as a deprecated name of it. `setMode()` changes the mode while the storage operates. The switch waits for the operations that run, sends the queue to the remote first, and syncs the local copy when it leaves `local-only` or `remote-only`. A switch to `remote-only` drops the local copy only after the flush. When the remote fails, the mode stays and `setMode()` throws `ModeSwitchError`. A switch to `local-only` makes no remote call.
  
  The queue is durable: the option `queueStore` takes a `QueueStore` (`load`, `append`, `replace`, `clear`). `MemoryQueueStore` is the default, and `FileQueueStore` of the new entry `@procedures/store/file-queue` keeps the queue in a JSON Lines file. A write ends only after the store kept it (`QueueStoreError` when it cannot). A new storage with the same store loads the queue, shows its writes and sends them. The modes `write-back` and `local-only` always use the queue: before, `write-back` with `offlineQueue: false` never sent a write.
  
  A sync asks for the changes since the version of the last sync. Storages get the optional `getChangesSince(version)` (`InMemoryStorage` keeps a change log with tombstones, `ApiStorage` calls the new collection procedure `collections.<name>.changes`), and a remote without it gives all its entries. The option `versionOf` gives the version of an item: with versions, a conflict is a queued local write of an id whose remote version changed, and `conflictResolution` decides (`error` throws `ConflictError`). The option `pullInterval` starts a periodic pull. Storages get the optional `flush()`, and `ProcedureServer.useStorage(name, storage, { drain, close })` flushes the old storage before the change. `createSyncedRegistry({ type: "hybrid", mode })` takes the mode, and the synced registry has `setMode()` and `getMode()`.
- a70d445: `procedure.define` keeps the effects of its body (roadmap R22). `programCheckInterceptor()` checks the body of each definition, refuses a body with an error, and gives its effects to `procedure.define` in the internal metadata key `__inferredEffects`. Each transport removes `__` keys from a request, so a remote caller cannot claim effects. The defined procedure keeps them as `metadata.inferredEffects`, and `toolHints()` uses them: before, a defined procedure had no hints. The admission still examines each nested call. New exports: `INFERRED_EFFECTS_METADATA_KEY`, `inferredEffectsOf()`, `effectsValue()`.
- bc70357: The file procedures can have a root (roadmap R33). `createFsModule({ root })` gives the procedures of `fsModule`, and each path of each input must be in the root folder. A relative path starts at the root. Without a root, the procedures operate as before.
  
  The procedures refuse a path that goes up with `..`, an absolute path outside the root and another drive. They also refuse a symlink or a junction that goes out of the root. The error has the code `FORBIDDEN` and the new reason `outside-root` (the type `ForbiddenReason` of `@procedures/client`). For a path that does not exist, the check uses the real path of the nearest existing folder. `registerFsProcedures(registry, { root })` takes the root too.
- 07cc998: The procedures of a host (roadmap R19). `hostProcedures(source)` gives `host.health` (the state, the uptime, the procedures and the calls in flight), `host.info` (the id, the start time, the endpoints and the runtime) and `host.metrics` (the counts of `metricsInterceptor` for each procedure). A peer pins them on its server, so the registry of its caller does not change, and counts its calls (option `metrics`, default true). `ProcedureServer.stopping` tells when a graceful stop runs.
- a6b01a9: The new package `@procedures/http` (roadmap R38) has four procedures: `http.request` (each method, a body of text, JSON or base64, and a response as text, JSON or base64), `http.json` (a GET or a POST of JSON), `http.ndjson` (a stream of the JSON values of the lines) and `http.sse` (a stream of server-sent events). `http.request` and `http.json` declare `reads: ["network"]` and `writes: ["network"]`. The two streams send only a GET, so they declare `writes: []`, and they declare `stream: { unbounded: true }`.
  
  The default module reaches each public host and refuses loopback, private, link-local, shared, multicast and reserved addresses. `createHttpModule({ allow, publicHosts, maxRequestBytes, maxResponseBytes, resolve })` gives the procedures with more hosts: host names, wildcards, IP addresses and CIDR ranges, each with an optional port. The check resolves the host name, and the connection uses only the addresses that passed the check. Each redirect gets the same check. A refusal has the code `FORBIDDEN` and the new reason `host-not-allowed` (the type `ForbiddenReason` of `@procedures/client`).
  
  A call stops at the earliest of its deadline, the abort of the caller and `timeoutMs`. A stream also stops after `idleTimeoutMs` without data. The body of a response has a limit of 10 MiB by default, and the limit counts the decoded bytes of a compressed body.
- c799cdd: `HybridStorage` cannot lose data (roadmap R2). A sync gets the ids of the remote items from the new `getEntries()` of a storage (the collection procedure `collections.<name>.entries`), or else from `keyOf`. A remote item without a key stops the sync with `MissingKeysError` before any change: before, such a list emptied the local cache. A write-through that the remote cannot take waits in the queue and throws `PendingWriteError`, and a timer sends the queue. A write that the remote refuses is undone in the local cache. A full queue refuses a write with `QueueFullError`: before, it dropped the oldest operation. A second try of a write replaces its queued operation. A write-through sends the older queued operations first. The reads wait for the first sync.
- 5b9264e: One deadline model (roadmap R10, REV-6). The overall timeout and the remaining time that a caller gives (`procedure-timeout`) set the deadline of a call, and each try sends its remaining time as `procedure-timeout`. So the server stops the handler when the client stops waiting: before, the timeouts of the client middleware did not reach the server. The timeout of one try is at most the remaining time. The client no longer sends `X-Timeout`, which the server ignored. The new preset `resilience({ overall, perAttempt, retry, breaker, cache, rateLimit })` puts the layers in the correct order, and `createCombinedTimeoutMiddleware` is now that preset (deprecated).
- 956e88b: One manifest type (roadmap R17). `describeRegistry(registry, { expose })` and `describeProcedure` (exported as `describeProcedureEntry`) describe each procedure: the path, the description, the tags, the effects, the JSON Schemas of the input and the output, the calls, an unbounded stream, the command-line metadata, and a hash of the manifest (`procedures.manifest/1`). The new procedure `procedure.manifest` gives it, and it is an MCP tool of the dev tools (63 tools). `procedure.get` gives the JSON Schemas and the effects. The context of a handler has the expose rule of its host (`ctx.expose`), and `procedure.get`, `procedure.list`, `procedure.manifest`, `procedure.export`, `client.lookup`, `mcp.list-tools`, `manifest.generate` and `_discovery.announce` show only the exposed procedures: before, an MCP tool could list the procedures that the host hides. `_discovery.announce` gives the JSON Schemas, and `manifest.generate`, `getProcedureInfos` and the manifest of `mark` use the one description.
- ff62281: One trace from the client to the handler (roadmap R16). The tracing middleware makes W3C ids by default and sends a W3C `traceparent` in the metadata (and as the HTTP header `traceparent`). The tracing interceptor of a server continues that trace: the span of a call of the host has the trace of the client and the span of the client as its parent (`remoteParent: true`). The nested calls of a handler carry its span, also to a remote server. The spans of the interceptor have W3C ids. Before, the client and the server made two traces that nothing joined.
- d81d0ed: The transport over a message port (roadmap R27). `PortTransport` sends calls over a Web Worker, a `MessageChannel` or a `worker_threads` port, in the two directions, with the frames of the WebSocket transport: streams with credit, cancel and errors. Its `serve` option takes a `RequestHandler`, for example a `ProcedureServer`. The site uses it for its two workers in place of two protocols of its own.
- 061fa22: The timers of the client come from `@mark1russell7/service` 0.4.0 and `@mark1russell7/algebra` 0.5.0 (roadmap R37). The two packages are dependencies of the client now.
  
  - The clock is `platformClock()` of `@mark1russell7/service/clock`. The types `Clock` and `Cancel` come from there too, and `Cancel.unref` is read-only.
  - The heartbeat of the WebSocket client is `heartbeat` of `@mark1russell7/service/heartbeat`. A ping whose send throws is a miss. Before, the error left the timer.
  - `reconnectDelay` and the retry middleware use `backoffDelay` of `@mark1russell7/service/backoff`. The delays are the same.
  - `replayTransitions` uses `replay` of `@mark1russell7/algebra/replay`. A jump message says "the runtime left", not "the code left".
  
  The four entries import nothing else, and together they have 1.3 kB of gzip.
- cfb9d69: Retry obeys the effects (roadmap R1). After a try with an indeterminate outcome (a reset, a closed WebSocket, the timeout of one try), the retry middleware sends the call again only when it is idempotent: the `idempotent` option (`true`, or a function such as `idempotentIn(registry)`), or `retry: { idempotent: true }` in the context of the call. A refused connection and a retryable error of the server still go again. Each try of one call sends the same `idempotency-key`, and `ProcedureServer` runs a keyed call to a procedure that is not idempotent one time (option `idempotency`). The error items of the transports tell the delivery of a failed try (`deliveryOf`).
- 43f7de5: Retry and the circuit breaker (roadmap R12). The retry middleware has a retry budget (`budget`, default: 0.2 of the calls and at least 10 retries a second), so a failing service gets a fraction more requests and not `maxRetries` times more. The delay has full jitter by default (`jitter: 1`: a random time from 0 to the backoff, before ±10 percent). A server that asks for a wait gets it: `retryAfterMs` of a thrown error becomes the `Retry-After` header and the `retry-after` metadata, and the retry waits at least that long. `maxAttempts` in a context counts the tries, as its name says (before, it counted the retries). The circuit breaker counts only the failures of availability (`isAvailabilityFailure`: UNAVAILABLE, TIMEOUT, a stopped server, a gateway error, network errors): an abort or a validation error no longer opens it. Its windows use a monotonic clock. `ApiStorage` asks a retry middleware of its client for one try, so the two loops cannot multiply.
- b07bb50: The server-transport contract (roadmap R18). `RequestHandler` (`handle(request)`) is the contract of a server transport, and the HTTP and WebSocket transports take one. A `ServerRequest` has `credentials` (the bearer token of `Authorization`, or of the `token` query of a WebSocket) and `principal`. `ProcedureServer` takes `token` (a host policy gives its token) and examines it for each network request, and `authenticate` gives the principal. Before, only the Express middleware of the peer examined the token. The secret headers (`Authorization`, `Cookie`, `Proxy-Authorization`, `X-Api-Key`) no longer go into the metadata of a request, so a handler and a nested call do not see them. `LocalTransport` answers `ABORTED` at once when its caller aborts, as HTTP and WebSocket do. A conformance suite runs the same calls through Local, `handle()`, HTTP, WebSocket and MCP.
- 4a3bfa1: The timer law of systems for the client (roadmap R34). The new package `@procedures/systems` binds the times of the middleware, the transports and the server to the symbols of the law of `@mark1russell7/service`, and examines six rules of the client: `lintTimers()`, `bindingOf()`, `CLIENT_RULES` and the procedure `systems.timers`. The core exports its default times as data: `TIMER_DEFAULTS`. The middleware, the transports and the server read them. The law found two defaults that broke it, and they change: the WebSocket client pings each 20 s, not 30 s, so it finds a dead connection before a call on it times out. The WebSocket server pings each 15 s, not 30 s, so it finds a dead client before its call to the client times out.
- fb30718: Typed durations (roadmap R11). This change breaks the API. Each public option that is a time takes a `Duration` of `@mark1russell7/quantity`, made with `ms()`, `seconds()`, `minutes()` or `hours()` of `@procedures/client`. A plain number is a type error, and at run time the option throws a `TypeError` that names it. This covers the timeouts and `resilience()`, the retry delays, the cache, the circuit breaker, the rate limit, the HTTP, WebSocket and mock transports, the WebSocket server heartbeat, `timeoutInterceptor({ limit })` (was `ms`), `hostPolicy({ timeout })` (was `timeoutMs`), the idempotency cache (`ttl`, was `ttlMs`), `ApiStorage`, `HybridStorage`, the synced registry and `connect()` of the peer. The per-call overrides in a context (`timeout`, `retry.delay`, `cache.ttl`) and the `route()` overrides (`timeout.overall`, was `timeout.ms`) take durations too. The wire and the inputs of procedures keep milliseconds.
  
  Migration: `createOverallTimeoutMiddleware({ overall: 5000 })` becomes `createOverallTimeoutMiddleware({ overall: seconds(5) })`.
- c5528e4: Streams that can run without an end (roadmap R15). A procedure declares `stream: { unbounded: true }` in its metadata (`docker.logs`, for `follow`, and `shell.stream` do). `ProcedureServer` marks its stream response, and the faces that collect a stream obey the mark: HTTP without NDJSON answers 406 `NOT_ACCEPTABLE` at once (before, the request waited until a timeout), and the MCP transport stops the stream at its `streamLimits` (default 100 items or 30 seconds) and says so in the result (before, `docker.logs` with `follow` ended only at the time limit of 10 minutes).
- fee5d9c: WebSocket time limits (roadmap R3). The handshake of the client has a time limit (`connectionTimeout`): an address that never answers no longer keeps the socket in `CONNECTING`. The reconnect delay has full jitter by default (`reconnect.jitter`), so the clients of a server that restarted do not come back at the same moments. The client drops a connection after `heartbeat.misses` pings without a pong (default 1, as before). The server pings each connection and closes one that misses 2 pongs (`WebSocketServerTransport` option `heartbeat`), so it finds a client that went silent.
- 21f7743: Wire protocol v1 (roadmap R25). `WIRE-PROTOCOL.md` specifies the HTTP and WebSocket formats. A WebSocket connection starts with a `hello` frame of each side (`getServerProtocol()` on the client), and HTTP sends the header `Procedures-Protocol: 1` on each request and response. A side refuses a newer version with `PROTOCOL_VERSION`. `ERROR_CODES` is the one list of error codes and HTTP statuses of all faces. The reason of a `FORBIDDEN` error travels on each face: in the HTTP error body, in the item metadata of the HTTP and local transports, and in the `_meta` of an MCP error result. `Method.version` is deprecated: the server ignores it. Golden tests in `packages/client/test/wire/` pin the frames.
- 31a0b46: The WebSocket client has the option `webSocket`: the class of its sockets. In Node, give the `WebSocket` of the `ws` package. A drop by the heartbeat or by the time limit of the handshake then ends the socket at once with `terminate()`.
  
  The global `WebSocket` has only `close()`, which waits for the answer of the peer. The harness cells of roadmap R36 showed that a socket to a dead peer then stays open until the kernel stops it: 924.6 seconds with the default settings of Linux.

### Patch Changes

- ddea529: The array procedures read only the own fields of an item (roadmap R29, as R6 for the object procedures). Before, a key such as `toString` read the function of the prototype: `client.count` counted each item, and `client.pluck` gave functions. This applies to `sort`, `unique`, `groupBy`, `filter`, `where`, `pluck`, `partition` and `count`.
- 0c627f8: The catalog test of the core procedures found four defects (roadmap R29). `client.replace` gives the replacement as text: before, the replacement of the first match changed `$$` to `$` and `$&` to the match. `client.groupBy` accepts a group with the name of a field of `Object.prototype`: before, a group `constructor` or `toString` failed. `client.arrPick` picks only own fields, as `client.pick` does: before, `toString` picked a function of the prototype. The input schema of `client.template` describes its `{{name}}` placeholders: before, it described `{name}`.
- 540f8d9: A `$never` operand of a control-flow procedure is data (roadmap R4). Before, only a step of `client.chain` obeyed `$never`: a `$never` branch of `client.conditional`, a try of `client.tryCatch`, a task of `client.parallel` and the `fn` of `client.map` started. A `fn` of `client.map` or `client.reduce` that is not one call is an error: before, it was ignored.
- b6daaec: The object procedures do not reach a prototype (roadmap R6). `client.set`, `client.get` and `client.has` refuse a path segment `__proto__`, `constructor` or `prototype`: before, `client.set` with the path `__proto__.x` changed the prototype of its result. `client.get`, `client.has` and `client.pick` read only own fields: before, `toString` gave a function of the prototype. `client.merge` and `client.omit` set own data properties.
- aa67cc7: The client uses `@mark1russell7/quantity` 0.2.0. Its root entry does not import zod. The entries of the client that use zod for their schemas still have it, but a bundle that takes only the Durations no longer gets zod.
- bd0b626: Four fixes that the tests of roadmap R30 found.
  
  - An abort of the caller ends the wait of the timeout middlewares at once, also when the transport ignores the signal. The caller gets `ABORTED`. Before, the caller waited for the timeout and got `TIMEOUT`, and the circuit breaker counted a failure.
  - `WebSocketTransport` starts its reconnects at once when a handshake fails on Node 22. The WebSocket of Node 22 gives an error event and no close event, so before, each try waited for `connectionTimeout`.
  - `createErrorFromException` gives `TIMEOUT` for the reason of `AbortSignal.timeout()`, and `SERIALIZE_ERROR` for a circular structure. Before, it gave `ABORTED` and `PARSE_ERROR`.
  - `isAvailabilityFailure` is true for `CONNECTION_CLOSED`, so the circuit breaker counts a closed connection.
- a6be873: The timeout middleware keeps the reason of an abort when the platform has no `AbortSignal.any`. Its own composition of the signals now gives the transport the reason of the signal that aborted, as `AbortSignal.any` does. Before, the transport got a new `AbortError` in place of the reason of the caller.

## 0.2.3

### Patch Changes

- 15e48cf: Three fixes of the architecture review (2026-10-16). A `timeoutMs` that is not a finite number of zero or more asks for nothing: before, `NaN` removed the deadline. A procedure of `procedure.define` declares no effects of its own, so a read-only capability runs it and examines each nested call. `mcp.list-tools`, `mcp.serve`, `_discovery.announce`, `manifest.generate`, `server.create`, `procedure.export` and `lib.audit` read the registry of the call, not the global registry. `getProcedureInfos` and `watchProcedures` take a registry.

## 0.2.2

### Patch Changes

- 370b51a: A validation message gives the messages inside an issue: the message of a record key schema, of a map or set element, and of each branch of a union. Before, `Invalid key in record` hid the message of the key schema. Now: `portions.cups: Invalid key in record (write cup, not cups)`.

## 0.2.1

### Patch Changes

- a9dc8c8: `admitItem`, the output filter of a capability, can give a promise: a filter that looks up the clearance of a record waits for it. The type is `AdmitItem`.

## 0.2.0

### Minor Changes

- 0cf4bea: **Invocation capabilities** (packages/documentation/CAPABILITIES-2026-10.md, the guide is client/docs/CAPABILITIES.md). Each call operates with a capability: a clearance, permitted effects and a deadline. A nested call gets the same capability or a narrower one.
  
  - Procedures declare `metadata.effects` (`reads`, `writes`, `destructive`, `idempotent`). Each procedure of these packages declares them.
  - `hostPolicy({ capability, readOnly, clearanceOrder, resources, admitItem })`, and `new Client({ capability })`. A refused call gives `FORBIDDEN` (HTTP 403) with a reason.
  - `ctx.capability` and `ctx.resources` are new required fields of `ProcedureContext`. A test that makes a context by hand adds `capability: {}` and `resources: {}`.
  - An application gives its clearance and resource types by augmenting `Register`.
  - The timeout interceptor sets the deadline of the capability, and a remote call sends the remaining time.
  - The MCP tools have hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`) from the effects. `mark mcp --read-only` (or `MCP_READ_ONLY=1`) serves only the tools that change nothing.
  - **Breaking:** `git.remote` only reads the URL. `git.remote.set` sets it (before: `git.remote` with `url`).
- 76d0d64: **Breaking:** an import of a package registers nothing. The `./register` entry of a package registers its procedures, and the procedures of the modules that they need, in the global registry (ARCHITECTURE-PROPOSALS-2026-10, P9).
  
  - `import "@procedures/git"` gives the exports and registers nothing. Use `import "@procedures/git/register"`, or give `gitModule` (`@procedures/git/module`) to `createRegistry()`.
  - `import "@procedures/client/register"` registers the control flow (`client.chain` and the others) and `procedure.define`/`get`/`list`/`delete`. `createRegistry()` adds them to each new registry, as before. The new `registerClientProcedures(registry?)` does the same for any registry.
  - Each `register<Name>Procedures(registry?)` function is in the module of its package, takes a registry (the global one by default) and registers the modules that the package requires. `registerBridge` (splay) and `register` (store) are now `registerSplayProcedures` and `registerStoreProcedures`. The old names stay for one version.
  - `sideEffects` names only `./dist/register.js`, so a bundler can drop the rest of a package.
  - The bundles require `clientModule`, so `@procedures/bundle-mcp/register` gives the whole tool surface.
  - `lib new` makes `src/module.ts` and a root without side effects, and `procedure new` adds procedures to the module.

### Patch Changes

- 44d3e30: `mark --version` and `client-registry version` show the version of the package. Before, they showed `1.0.0`. The help of `client-registry` links to the site, not to a placeholder repository.

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.

### Breaking changes (from the versions on GitHub)

- `procedure.get` gives `{ found: false }` for a path that has no procedure. Before, it gave `null`. For a procedure, it gives `found: true` with the description.
- `procedure.list` lists the registry of the caller. It takes `namespace` and `includeMetadata`, and it marks the procedures of `procedure.define` with `runtime: true`.
- The core depends on no other package of the repository (roadmap 3.3, 3.2, 3.4):
  - The storage layer moved to `@procedures/store`: `ApiStorage`, `HybridStorage`, the synced registry (`createSyncedRegistry`, `SyncedProcedureRegistry`), the serialization, `createDynamicHandlerLoader` and the procedures `procedure.store`, `load`, `sync`, `remote` and `register`. The core no longer registers them.
  - The entry point `@procedures/client/collections` is gone. Import the data structures from `@procedures/collections`, and `ApiStorage`/`HybridStorage` from `@procedures/store`.
  - The procedure components moved to `@procedures/splay`. The entry point `@procedures/client/components` and the component exports of the root are gone.
  - The core declares `CollectionStorage` and `StorageMetadata` itself, with the shape of the interface of `client-collections`.
- New: `runtimeProgramOf(procedure)` gives the program of a procedure that `procedure.define` made. `isAsyncIterable` is exported.
