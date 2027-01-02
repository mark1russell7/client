# @procedures/llm

## 0.77.2

### Patch Changes

- Updated dependencies [8222ce9]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/http@0.77.4
  - @procedures/json@0.78.0
  - @procedures/client@0.77.7

## 0.77.1

### Patch Changes

- 5a300f7: The dependency `polite-crawler` is `^0.8.0`. Its transport reads at most 64 MiB of an answer, so an endless answer of an embedding server cannot fill the memory. PATCH: the public API does not change.
- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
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
  - @procedures/json@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/http@0.76.6
  - @procedures/json@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/http@0.76.5
  - @procedures/json@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/http@0.76.4
  - @procedures/json@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/http@0.76.3
  - @procedures/json@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/http@0.76.2
  - @procedures/json@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/http@0.76.1
  - @procedures/json@0.76.1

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
  - @procedures/http@0.76.0
  - @procedures/json@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/http@0.75.1
  - @procedures/json@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: `llm.embed` checks the length of the vectors against `dimensions` of the input. A server that ignores the field now gives the error `BAD_RESPONSE` after the first batch. Before, the call gave vectors of a different length.
  
  PATCH: a bug fix. An input with no `dimensions` gives the same output as before.
- a631fca: `llm.embed` gets prefix rules, a pace, base64 vectors and the telemetry of each request. The defaults do not change the texts or the vectors.
  
  The option `embeddings.prefixes` of `createLlmModule()` gives the prefix of each model and role, and `DEFAULT_EMBED_PREFIXES` has the rules of known models. The options `embeddings.minIntervalMs` and `embeddings.pace` send one request at a time to the host through `polite-crawler/api`. The input `encoding: "base64"` asks for a smaller answer.
  
  Each request now has a client span, a point of `http.client.request.duration`, a point of `gen_ai.client.token.usage` and the `traceparent` header. A failed request gives a log record. A failure of `llm.embed` no longer puts the message of the server on the span of the call, because that message can quote a text. The key also goes out of a message in its URL form. A patch, as the rule for 0.x gives for a new feature.
- 401947d: `llm.embed` gets back three parts that an earlier join of two versions did not keep.
  
  The duration histograms of the package now have buckets in seconds, from 0.01 s to 81.92 s. The default buckets of the SDK are for milliseconds, so each run below 5 s was in one bucket. `createLlmModule()` now throws a `TypeError` when `embeddings.model` is not a model ID, and not only at the server. The log record of a failed request has `procedure.llm.error.code` and `procedure.llm.error.retryable`. A patch, as the rule for 0.x gives for a fix.
- a631fca: `megabytes()` prints its text with `formatOnScale` of `@mark1russell7/quantity`. The texts stay the same. A size of 1,000 MB or more now has a comma, for example `1,250.0 MB`.
  
  A patch: a fix of a text before 1.0.0.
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
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/json@0.75.0
  - @procedures/http@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/http@0.74.1
  - @procedures/json@0.74.1

## 0.74.0

### Patch Changes

- 3850c2e: Three wraps of outside APIs.
  
  - `llm.embed` gives one vector for each text, from the embeddings route of an OpenAI-shape API (the OpenAI API or `llama-server`). It sends the texts in batches. A module with another server sends no OpenAI key.
  - `geo.weatherAlerts` gives the active alerts of the US National Weather Service at a point.
  - `geo.earthquakes` gives the earthquakes around a point from the U.S. Geological Survey.
  - The two `geo` procedures are tools of the assistant bundle.
  - The new error code `NO_MODEL` of `LlmError` tells that `llm.embed` has no model.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 20898a9: A host can call the Anthropic API with no API key, through workload identity federation.
  
  - The new entry `@procedures/llm/federation` has `federatedCredential`, `googleIdentityToken` and `federationRuleFromEnv`. The credential exchanges the identity token of the host for an access token with a short life, and keeps it until one minute before its end.
  - `createLlmModule` gets the option `credential`. With it, a request sends `authorization: Bearer` and reads no key. After an answer 401, it gets a new token one time.
  - Each exchange gives a span and a duration. No attribute and no error message holds a token.
  
  A PATCH, as the rule for 0.x gives for a compatible feature. Without a `credential`, the requests do not change.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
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
  - @procedures/json@0.74.0
  - @procedures/http@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/http@0.73.0
  - @procedures/json@0.73.0

## 0.72.0

### Patch Changes

- 6459685: The new entry `@procedures/llm/browser` runs a local model on the device of the reader, with no server. It has the records of two models: the search model (25.0 MB, a vector for each text) and the answer model (491.4 MB, a short answer). `fetchStep` gives the next step of a model file from the facts of the connection. The search model comes with no tap. The answer model comes only after a tap. No model file comes on mobile data or with the save-data wish.
  
  `keptFile` gets a file one time and checks its size and its SHA-256 as the bytes come. Then it keeps the file in the private file store of the origin. `loadEmbedder` and `loadChat` run a model with wllama, which the host gives. Each keep, load and run gives a span and a duration histogram through `@opentelemetry/api`.
  
  The new procedures `llm.localModels` and `llm.fetchStep` give the records and the step. They read nothing and write nothing. The root also exports the records, the rule and `LocalModelError`. The package needs `@opentelemetry/api` and `@mark1russell7/rigor-generators`. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
  - @procedures/json@0.72.0
  - @procedures/http@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/http@0.71.5
  - @procedures/json@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/http@0.71.4
  - @procedures/json@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/http@0.71.3
  - @procedures/json@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/http@0.71.2
  - @procedures/json@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/http@0.71.1
  - @procedures/json@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/http@0.71.0
  - @procedures/json@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/http@0.70.11
  - @procedures/json@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/http@0.70.10
  - @procedures/json@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/http@0.70.9
  - @procedures/json@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/http@0.70.8
  - @procedures/json@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/http@0.70.7
  - @procedures/json@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/http@0.70.6
  - @procedures/json@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/http@0.70.5
  - @procedures/json@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/http@0.70.4
  - @procedures/json@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/http@0.70.3
  - @procedures/json@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/http@0.70.2
  - @procedures/json@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/http@0.70.1
  - @procedures/json@0.70.1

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

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/http@0.70.0
  - @procedures/json@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/http@0.69.10
  - @procedures/json@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/http@0.69.9
  - @procedures/json@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/http@0.69.8
  - @procedures/json@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/http@0.69.7
  - @procedures/json@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/http@0.69.6
  - @procedures/json@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/http@0.69.5
  - @procedures/json@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/http@0.69.4
  - @procedures/json@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [2db33f1]
  - @procedures/http@0.69.3
  - @procedures/client@0.69.3
  - @procedures/json@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/http@0.69.2
  - @procedures/json@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/http@0.69.1
  - @procedures/json@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/http@0.69.0
  - @procedures/json@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/http@0.68.19
  - @procedures/json@0.68.19

## 0.68.18

### Patch Changes

- bbef7ce: `parseLlamaBench(output)` reads the output of `llama-bench -o json` of llama.cpp: one record for each test, with the speed in tokens per second. The README tells how the procedures call a local model through `llama-server`, which serves the Messages API.
- @procedures/client@0.68.18
  - @procedures/http@0.68.18
  - @procedures/json@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/http@0.68.17
  - @procedures/json@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/http@0.68.16
  - @procedures/json@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/http@0.68.15
  - @procedures/json@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/http@0.68.14
  - @procedures/json@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/http@0.68.13
  - @procedures/json@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/http@0.68.12
  - @procedures/json@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/http@0.68.11
  - @procedures/json@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [a47f3df]
  - @procedures/http@0.68.10
  - @procedures/client@0.68.10
  - @procedures/json@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/http@0.68.9
  - @procedures/json@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/http@0.68.8
  - @procedures/json@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/http@0.68.7
  - @procedures/json@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/http@0.68.6
  - @procedures/json@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/http@0.68.5
  - @procedures/json@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/http@0.68.4
  - @procedures/json@0.68.4

## 0.68.3

### Patch Changes

- Updated dependencies [5d65da9]
  - @procedures/json@0.68.3
  - @procedures/client@0.68.3
  - @procedures/http@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/http@0.68.2
  - @procedures/json@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/http@0.68.1
  - @procedures/json@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/http@0.68.0
  - @procedures/json@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/http@0.67.0
  - @procedures/json@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/http@0.66.0
  - @procedures/json@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/json@0.65.0
  - @procedures/http@0.65.0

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

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/http@0.64.0
  - @procedures/json@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/http@0.63.0
  - @procedures/json@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/json@0.62.1
  - @procedures/http@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0
  - @procedures/json@0.62.0
  - @procedures/http@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/http@0.61.0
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
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/http@0.60.1
  - @procedures/json@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/http@0.60.0
  - @procedures/json@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/http@0.59.1
  - @procedures/json@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/http@0.59.0
  - @procedures/json@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/http@0.58.2
  - @procedures/json@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/http@0.58.1
  - @procedures/json@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/http@0.58.0
  - @procedures/json@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/http@0.57.0
  - @procedures/json@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [7498bc1]
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/http@0.56.0
  - @procedures/json@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- Updated dependencies [a86b44f]
- Updated dependencies [12ececd]
  - @procedures/http@0.55.2
  - @procedures/json@0.55.2
  - @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/http@0.55.1
  - @procedures/json@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0
  - @procedures/http@0.55.0
  - @procedures/json@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/http@0.54.1
  - @procedures/json@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/http@0.54.0
  - @procedures/json@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/http@0.53.1
  - @procedures/json@0.53.1

## 0.53.0

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.
- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [5072370]
- Updated dependencies [d84a98c]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/http@0.53.0
  - @procedures/json@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [f39708c]
- Updated dependencies [25a5f44]
  - @procedures/json@0.52.5
  - @procedures/client@0.52.5
  - @procedures/http@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/http@0.52.4
  - @procedures/json@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/http@0.52.3
  - @procedures/json@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/http@0.52.2
  - @procedures/json@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/http@0.52.1
  - @procedures/json@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/http@0.52.0
  - @procedures/json@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/http@0.51.0
  - @procedures/json@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/http@0.50.0
  - @procedures/json@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/http@0.49.1
  - @procedures/json@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/http@0.49.0
  - @procedures/json@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [05b1c13]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/json@0.48.2
  - @procedures/http@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/http@0.48.1
  - @procedures/json@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/http@0.48.0
  - @procedures/json@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/http@0.47.2
  - @procedures/json@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/http@0.47.1
  - @procedures/json@0.47.1

## 0.47.0

### Patch Changes

- d987202: A call of `mark` loads only the packages of its path (roadmap O93). `ProcedureRegistry` gets an optional resolver, `resolve(path)` and `loadAll()`. `createLazyRegistry()` makes a registry that loads a package at the first lookup of one of its paths. A procedure that reads or writes the registry gets each package first. The manifest of `mark` (version 3) has the packages of each command. The packages `ws` and `cli-table3` load at their first use. The sync methods of the registry and the eager registries do not change.
- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0
  - @procedures/http@0.47.0
  - @procedures/json@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/http@0.46.0
  - @procedures/json@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/http@0.45.0
  - @procedures/json@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/http@0.44.0
  - @procedures/json@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/http@0.43.0
  - @procedures/json@0.43.0

## 0.42.0

### Minor Changes

- e4cb0cf: The release train: the ranges of @mark1russell7/algebra, @mark1russell7/service change to a version outside the old range.

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/http@0.42.0
  - @procedures/json@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/http@0.41.1
  - @procedures/json@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/http@0.41.0
  - @procedures/json@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/http@0.40.0
  - @procedures/json@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/http@0.39.0
  - @procedures/json@0.39.0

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
- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/http@0.38.0
  - @procedures/json@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/http@0.37.0
  - @procedures/json@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/http@0.36.0
  - @procedures/json@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
  - @procedures/client@0.35.1
  - @procedures/json@0.35.1
  - @procedures/http@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/http@0.35.0
  - @procedures/json@0.35.0

## 0.34.0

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
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0
  - @procedures/http@0.34.0
  - @procedures/json@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/http@0.33.0
  - @procedures/json@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/http@0.32.0
  - @procedures/json@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/http@0.31.0
  - @procedures/json@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/http@0.30.0
  - @procedures/json@0.30.0

## 0.29.0

### Patch Changes

- Updated dependencies [fa26063]
  - @procedures/http@0.29.0
  - @procedures/client@0.29.0
  - @procedures/json@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/http@0.28.1
  - @procedures/json@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/http@0.28.0
  - @procedures/json@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8
  - @procedures/http@0.27.8
  - @procedures/json@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/http@0.27.7
  - @procedures/json@0.27.7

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
- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/http@0.27.6
  - @procedures/json@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5
  - @procedures/http@0.27.5
  - @procedures/json@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/http@0.27.4
  - @procedures/json@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3
  - @procedures/http@0.27.3
  - @procedures/json@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/http@0.27.2
  - @procedures/json@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/http@0.27.1
  - @procedures/json@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/http@0.27.0
  - @procedures/json@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/http@0.26.2
  - @procedures/json@0.26.2

## 0.26.1

### Patch Changes

- Updated dependencies [63035b0]
  - @procedures/json@0.26.1
  - @procedures/client@0.26.1
  - @procedures/http@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/http@0.26.0
  - @procedures/json@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/http@0.25.0
  - @procedures/json@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/http@0.24.1
  - @procedures/json@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/http@0.24.0
  - @procedures/json@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/http@0.23.0
  - @procedures/json@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/http@0.22.1
  - @procedures/json@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/http@0.22.0
  - @procedures/json@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/http@0.21.0
  - @procedures/json@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/http@0.20.0
  - @procedures/json@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/http@0.19.0
  - @procedures/json@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/http@0.18.1
  - @procedures/json@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/http@0.18.0
  - @procedures/json@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/http@0.17.4
  - @procedures/json@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/http@0.17.3
  - @procedures/json@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/http@0.17.2
  - @procedures/json@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/http@0.17.1
  - @procedures/json@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/http@0.17.0
  - @procedures/json@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/http@0.16.0
  - @procedures/json@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/http@0.15.1
  - @procedures/json@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/http@0.15.0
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
  - @procedures/http@0.14.1
  - @procedures/json@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/http@0.14.0
  - @procedures/json@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/http@0.13.2
  - @procedures/json@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/http@0.13.1
  - @procedures/json@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/http@0.13.0
  - @procedures/json@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/http@0.12.2
  - @procedures/json@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/http@0.12.1
  - @procedures/json@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/http@0.12.0
  - @procedures/json@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/http@0.11.0
  - @procedures/json@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/http@0.10.0
  - @procedures/json@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/http@0.9.2
  - @procedures/json@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/http@0.9.1
  - @procedures/json@0.9.1

## 0.9.0

### Patch Changes

- dca28c1: The packages accept `@mark1russell7/service` 0.5.1 and later 0.5 versions, and `@procedures/client` accepts `@mark1russell7/algebra` 0.7.1. Before, the range `^0.4.1` stopped below 0.5. An application on service 0.5 then got a second copy of service inside the client.
  
  - The client uses only the `/backoff`, `/heartbeat` and `/testing` entries of service. The code of `/backoff`, `/heartbeat` and the clock is the same in 0.4.1 and 0.5.1. `/testing` only gets new exports.
  - The public API of the client does not change.
- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/http@0.9.0
  - @procedures/json@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/http@0.8.1
  - @procedures/json@0.8.1

## 0.8.0

### Patch Changes

- a9f5420: The tool loop of `llm.complete` and `llm.stream` follows the rules of the API after a server-side fallback in the middle of an answer. The next request drops the blocks of the model that declined before the final `fallback` block: the thinking, the `connector_text`, the client `tool_use` blocks and each server tool use without a result. The loop runs only the tool uses after that block. Before, the loop sent the answer back unchanged, and the next request could fail.
- ed71c8b: `llm.stream` starts procedures as tools, as `llm.complete` does (O12). The release is a patch: the input gets new optional fields, and the new stream items come only with them. A reader that does not give `procedures` gets the same items as before.
  
  - `llm.stream` takes `procedures` and `maxRounds`, with the rules of `llm.complete`: the tools that a procedure can be, the admission and the capability of the host, a forced `toolChoice` for the first request only, the cap of 200000 characters for a tool result, and the default of 8 requests.
  - When an answer stops for its procedure tools, the stream gives a `tool_call` item and a `tool_result` item for each tool. Then the next answer streams in the same output, with its own `start` item.
  - The `stop` item comes once, at the end. Its `usage` is the sum of all the requests, and its `text` has the text of all the answers. With `procedures`, it also has `toolCalls`, `rounds` and `roundLimit`.
  - The next request has each content block of a streamed answer, with the thinking signatures and the citations.
  - `llm.stream` is data-driven (`markDataDriven`), as `llm.complete` is. The host examines each nested call with its capability and its expose rule.
  - The two procedures use one loop, `toolLoop` of `src/loop.ts`. Each request of the loop gets the automatic retry.
  - Fix for `llm.complete` and `llm.stream`: the abort of the signal stops the wait for a tool at once, with `ABORTED`. Before, the call waited for a tool that did not read the signal.
  - The new types are `LlmStreamToolCall` and `LlmStreamToolResult`. `LlmToolInput` has `procedures` and `maxRounds`.
- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/http@0.8.0
  - @procedures/json@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/http@0.7.0
  - @procedures/json@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [f3e23e3]
  - @procedures/json@0.6.0
  - @procedures/client@0.6.0
  - @procedures/http@0.6.0

## 0.5.0

### Minor Changes

- 11f9aa9: Streaming, tool use and an automatic retry for the procedures of `@procedures/llm`:
  
  - The new procedure `llm.stream` sends the request with `"stream": true`. It gives the server-sent events of the Messages API as stream items: `start`, `text`, `tool_use` and `stop`. The `stop` item has the stop reason, the usage and the full text. `sseEvents` of `@procedures/http` parses the stream. The procedure declares `streaming: true` and `stream: { unbounded: false }`.
  - `llm.complete` and `llm.stream` take `tools` (name, description, input schema, strict) and `toolChoice`. The output gives each `tool_use` block.
  - With `procedures`, `llm.complete` gives the model the named procedures as tools. It calls each one through `ctx.client`, sends the `tool_result` back, and asks again until the model stops. `maxRounds` (default 8) ends the loop. The output has `toolCalls`, `rounds` and `roundLimit`.
  - `llm.complete` is data-driven (`markDataDriven`), so the host examines each nested call with its capability and its expose rule. A refused procedure gives `FORBIDDEN` or `NOT_EXPOSED` before a request goes out.
  - A request that fails with `retryable: true` (408, 409, 429, 529 and the other 5xx statuses, a connection error, an early error event of a stream) gets new tries. The wait is the `retry-after-ms` or `retry-after` header, or `backoffDelay` of `@mark1russell7/service/backoff`. The deadline stops the retry, and a stream tries again only before its first item.
  - The input `retries` (0 to 10, default 2) of `llm.complete` and `llm.stream` sets the new tries. `retries: 0` turns them off. `llm.structured` keeps `retries` for the answers that are not valid, and gets `requestRetries`.
  - `createLlmModule()` takes `retries` and `backoff`. `LlmError` has `retryAfterMs` and the new code `BAD_TOOL`.
  - `timeoutMs` limits each request to the API.

### Patch Changes

- 0f75644: The dependencies go to `@mark1russell7/algebra` `^0.7.0` and `@mark1russell7/service` `^0.4.1`. A host that uses algebra 0.7.0 gets one copy of it. Algebra 0.7.0 only adds to 0.6.0.
- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/http@0.5.0
  - @procedures/json@0.5.0

## 0.4.0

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
- Updated dependencies [b2a1a1e]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/json@0.4.0

## 0.3.0

### Minor Changes

- b2175e8: The new package `@procedures/llm` (roadmap R46) has two procedures on the Anthropic Messages API: `llm.complete` (a prompt and a system text, the model, the token limit, the temperature and the effort, and it gives the text and the usage) and `llm.structured` (a prompt and a JSON Schema, and it gives a value that the schema accepts). Each one declares `reads: ["network"]` and `writes: ["network"]`, because a call sends data out and costs money.
  
  The API key comes from the environment variable that the module names (default `ANTHROPIC_API_KEY`), not from the input. The default model is `claude-sonnet-5-5`. A call stops at the earliest of `timeoutMs`, the deadline of its capability and the abort of the caller.
  
  `llm.structured` uses the structured outputs of the API by default, without the keywords that the API does not support, and examines the value against the full schema with `validateJson` of `@procedures/json`. An answer that is not JSON, or that the schema refuses, gets at most 2 new tries. `createLlmModule({ apiKeyEnv, defaultModel, baseUrl, fallback, fetch, env })` gives the procedures with other settings.

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [a6b01a9]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/json@0.3.0
