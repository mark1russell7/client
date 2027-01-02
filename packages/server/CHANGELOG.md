# @procedures/server

## 0.77.5

### Patch Changes

- Updated dependencies [cfec49f]
- Updated dependencies [f6b75ec]
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/fs@0.79.1
  - @procedures/client@0.77.7
  - @procedures/peer@0.77.1
  - @procedures/shell@0.79.0

## 0.77.4

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.77.3

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.77.2

### Patch Changes

- Updated dependencies
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/shell@0.78.0

## 0.77.1

### Patch Changes

- 28ba78a: The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.
  
  - `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
  - A close of the temporary file that fails does not close the same descriptor two times.
  - The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
  - An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/peer@0.77.0
  - @procedures/client@0.77.0
  - @procedures/fs@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/peer@0.76.6
  - @procedures/shell@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/fs@0.76.5
  - @procedures/peer@0.76.5
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4
  - @procedures/peer@0.76.4
  - @procedures/fs@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/peer@0.76.3
  - @procedures/shell@0.76.3
  - @procedures/fs@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/peer@0.76.2
  - @procedures/shell@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/peer@0.76.1
  - @procedures/shell@0.76.1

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
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/peer@0.76.0
  - @procedures/shell@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/peer@0.75.1
  - @procedures/shell@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The diagnostics of these packages are log records with the trace context, and they do not go to the console.
  
  - `@procedures/shell`, `@procedures/peer`, `@procedures/mcp`, `@procedures/mcp-server`, `@procedures/lib` and `@procedures/better-auth` give their diagnostics to `diagnostics()` of `@mark1russell7/otel-ts/log`. A program with no logger provider gets no line.
  - The default of `warn` of `SessionPrincipals` is a log record of the severity WARN.
  - `lib.rename` gives its progress as log records. The first and the last record have the severity INFO.
  - The servers and `mark` write their lines for a person through the printer of `@mark1russell7/text/print`. The printer hides each known form of a token.
  - `mark --verbose` writes its lines about the load of the packages to stderr. Before, some lines went to stdout.
  - The debug line of the MCP server with its configuration does not show the token of the HTTP endpoint.
  
  A patch: no export and no type changes.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0
  - @procedures/peer@0.75.0
  - @procedures/fs@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/peer@0.74.1
  - @procedures/client@0.74.1
  - @procedures/fs@0.74.1

## 0.74.0

### Patch Changes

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
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/peer@0.74.0
  - @procedures/shell@0.74.0
  - @procedures/fs@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/peer@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0
  - @procedures/peer@0.72.0
  - @procedures/fs@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/peer@0.71.5
  - @procedures/shell@0.71.5

## 0.71.4

### Patch Changes

- @procedures/peer@0.71.4
  - @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/shell@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/peer@0.71.3
  - @procedures/shell@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/peer@0.71.2
  - @procedures/shell@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/peer@0.71.1
  - @procedures/shell@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/peer@0.71.0
  - @procedures/shell@0.71.0
  - @procedures/fs@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/peer@0.70.11
  - @procedures/shell@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/peer@0.70.10
  - @procedures/shell@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/peer@0.70.9
  - @procedures/shell@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/peer@0.70.8
  - @procedures/shell@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/peer@0.70.7
  - @procedures/shell@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/peer@0.70.6
  - @procedures/shell@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/peer@0.70.5
  - @procedures/shell@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/peer@0.70.4
  - @procedures/shell@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/peer@0.70.3
  - @procedures/shell@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/peer@0.70.2
  - @procedures/shell@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/client@0.70.1
  - @procedures/fs@0.70.1
  - @procedures/peer@0.70.1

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
  - @procedures/peer@0.70.0
  - @procedures/fs@0.70.0
  - @procedures/shell@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/client@0.69.10
  - @procedures/fs@0.69.10
  - @procedures/peer@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/peer@0.69.9
  - @procedures/shell@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/peer@0.69.8
  - @procedures/shell@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/peer@0.69.7
  - @procedures/shell@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/peer@0.69.6
  - @procedures/shell@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/peer@0.69.5
  - @procedures/shell@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/peer@0.69.4
  - @procedures/shell@0.69.4

## 0.69.3

### Patch Changes

- @procedures/peer@0.69.3
  - @procedures/client@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/peer@0.69.2
  - @procedures/shell@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/peer@0.69.1
  - @procedures/shell@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/peer@0.69.0
  - @procedures/shell@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/peer@0.68.19
  - @procedures/shell@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/fs@0.68.18
  - @procedures/peer@0.68.18
  - @procedures/shell@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/fs@0.68.17
  - @procedures/peer@0.68.17
  - @procedures/shell@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/fs@0.68.16
  - @procedures/peer@0.68.16
  - @procedures/shell@0.68.16

## 0.68.15

### Patch Changes

- Updated dependencies [2734f37]
- Updated dependencies [2734f37]
  - @procedures/peer@0.68.15
  - @procedures/client@0.68.15
  - @procedures/fs@0.68.15
  - @procedures/shell@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/fs@0.68.14
  - @procedures/peer@0.68.14
  - @procedures/shell@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/fs@0.68.13
  - @procedures/peer@0.68.13
  - @procedures/shell@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/client@0.68.12
  - @procedures/fs@0.68.12
  - @procedures/peer@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/fs@0.68.11
  - @procedures/peer@0.68.11
  - @procedures/shell@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [c2899fe]
  - @procedures/shell@0.68.10
  - @procedures/peer@0.68.10
  - @procedures/client@0.68.10
  - @procedures/fs@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/fs@0.68.9
  - @procedures/peer@0.68.9
  - @procedures/shell@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/fs@0.68.8
  - @procedures/peer@0.68.8
  - @procedures/shell@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/fs@0.68.7
  - @procedures/peer@0.68.7
  - @procedures/shell@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/fs@0.68.6
  - @procedures/peer@0.68.6
  - @procedures/shell@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/fs@0.68.5
  - @procedures/peer@0.68.5
  - @procedures/shell@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/fs@0.68.4
  - @procedures/peer@0.68.4
  - @procedures/shell@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/fs@0.68.3
  - @procedures/peer@0.68.3
  - @procedures/shell@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/fs@0.68.2
  - @procedures/peer@0.68.2
  - @procedures/shell@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/fs@0.68.1
  - @procedures/peer@0.68.1
  - @procedures/shell@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/fs@0.68.0
  - @procedures/peer@0.68.0
  - @procedures/shell@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/fs@0.67.0
  - @procedures/peer@0.67.0
  - @procedures/shell@0.67.0

## 0.66.0

### Minor Changes

- 030d2e5: Breaking change: `@mark1russell7/service` `^0.11.0` is a peer dependency of `@procedures/peer`, `@procedures/server` and `@procedures/mcp-dev-tools` (CLI-117). Before this version, each of these packages had service `^0.10.0` as a plain dependency.
  
  Each app that uses one of these packages does one step: add `@mark1russell7/service` `^0.11.0` as its own dependency.
  
  ```sh
  pnpm add @mark1russell7/service@^0.11.0
  ```
  
  Service 0.11.0 is a breaking version of service. These types of the public API of the three packages change with it:
  
  - `Lifecycle` has the new member `scope`, the service scope. Code that only reads a lifecycle does not change. Code that makes its own `Lifecycle` object adds `scope`.
  - `RunOptions` has the new option `scope`, the process scope. The option is optional.
  - The context of a `RequestHandler`, and thus of a `FaceHandler` of `@procedures/peer`, is a `MountContext`. In 0.11.0, a `MountContext` extends `Scope`. A handler that only reads `signal` or `life` does not change. Code that calls a handler with its own context gives a scope.
  - A `PhaseContext` is a `Scope`. Its `deadline`, `signal` and `clock` stay. Code that makes its own phase context gives a scope.
  - A `RequestFn` gets a second argument, the scope of the request. A function with one parameter does not change.
  
  The change log of `@mark1russell7/service` 0.11.0 gives each other change of service.
  
  Each version in the range `^0.11.0` exports `IDENTITY_TYPES`, the list of the identity types of service. The new check below reads this list.
  
  Service keeps some state for each copy of the package, keyed by an object. A lifecycle keys its drains, and an HTTP answer keys its owner. The public API of these three packages takes or gives such values. With two copies of service, a builder of one copy does not find the drains of the other copy. The peer gives the app and these packages one copy.
  
  The packages that pass only plain shapes (a clock, a backoff) keep service as a plain dependency. A new check (`scripts/check-identity-peers.ts`) examines each package. It fails when a package passes an identity value of service and service is not its peer.
  
  Notes for the step:
  
  - npm 7 and later and pnpm 8 and later install a missing peer. The step makes the version of service in the app explicit.
  - An app that links service from its own workspace gets the linked copy in these packages too. No other change is necessary.
  - The `npx procedure-server` and `npx mcp-dev-tools` commands work as before: npm installs the peer.

### Patch Changes

- Updated dependencies [030d2e5]
  - @procedures/peer@0.66.0
  - @procedures/client@0.66.0
  - @procedures/fs@0.66.0
  - @procedures/shell@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0
  - @procedures/peer@0.65.0
  - @procedures/shell@0.65.0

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
  - @procedures/fs@0.64.0
  - @procedures/peer@0.64.0
  - @procedures/shell@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/fs@0.63.0
  - @procedures/peer@0.63.0
  - @procedures/shell@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/fs@0.62.1
  - @procedures/peer@0.62.1
  - @procedures/shell@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
- Updated dependencies [fdb89bc]
  - @procedures/client@0.62.0
  - @procedures/fs@0.62.0
  - @procedures/peer@0.62.0
  - @procedures/shell@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/fs@0.61.0
  - @procedures/peer@0.61.0
  - @procedures/shell@0.61.0

## 0.60.1

### Patch Changes

- ce78260: `server.start`, `mark --server`, `mark serve`, `procedure-server` and `runProcedureHost()` accept the port 0. The server listens on a free port, and its lockfile gives the port that the listener got.
  
  - `mark --server --port 0` starts each listener on a free port. With `--transport both`, the WebSocket listener gets a free port of its own.
  - `procedure-server --port 0` and `mark serve --port 0` start the first transport on a free port. The endpoint lines of the output give the port that the listener got. `--probe-port 0` gives the probe server a free port.
  - `runProcedureHost()` with a lockfile on the port 0 writes the lockfile at the end of the startup. The lockfile takes the port of the listener with the scheme and the path of its endpoint. When no listener matches, the host stops with the code 1.
  - `server.start` with `{ port: 0 }` finds the lockfile of the new server by the PID of its child process. Its result gives the port. At the timeout, the result gives the port when the lockfile has one.
  - The other ports work as before.
  - The default ports do not change. This change adds an accepted value, so it is a feature, and before 1.0.0 a feature is a PATCH.
  - A test that starts a server in a child process gives it the port 0 and reads the port from the lockfile or from the output of the child. Then no other process can take the port between a pick and the listen.
- Updated dependencies [beca782]
- Updated dependencies [d472a8b]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [264e6a1]
- Updated dependencies [11fcffb]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [e8e88ac]
- Updated dependencies [a87cdda]
- Updated dependencies [a6fd4f3]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/shell@0.60.1
  - @procedures/fs@0.60.1
  - @procedures/peer@0.60.1

## 0.60.0

### Patch Changes

- 7250ac5: Only the shell package starts a program. On Windows, each start finds a program name with no folder only in the folders of `PATH`, not in the working folder.
  
  - `@procedures/shell/command` has two new helpers. `spawnProgram(command, args, options)` starts a program that the caller keeps, for example a detached process. `spawnProgramSync(command, args, options)` starts a program and waits for its end. They take the options of `spawn` and `spawnSync` of Node, without `shell`: the option `shell` is always `false`. The default of `windowsHide` is `true`. The error of a failed start names the command.
  - `@procedures/server`: the background `mark --server` starts with `spawnProgram`. Before, on Windows, a start of `mark` by its name looked first in the working folder of the call.
  - `@procedures/claude-cli`: `startTurn()` starts `claude` with `spawnProgram`. Before, on Windows, a start of a name with no folder (from the option `executable` or from the environment variable) looked first in the working folder.
  - `@procedures/node`: the fresh bundle starts its build with `spawnProgramSync`. It starts `process.execPath`, so its behavior does not change.
  - A Windows caller that put a program in the working folder, and not in a folder of `PATH`, gets ENOENT after this change. Such a caller gives the path of the program, for example `.\mark.exe`.
- Updated dependencies [7250ac5]
- Updated dependencies [3075d86]
  - @procedures/shell@0.60.0
  - @procedures/client@0.60.0
  - @procedures/fs@0.60.0
  - @procedures/peer@0.60.0

## 0.59.1

### Patch Changes

- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [c0ecfe0]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/fs@0.59.1
  - @procedures/peer@0.59.1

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

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/fs@0.59.0
  - @procedures/peer@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/fs@0.58.2
  - @procedures/peer@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/fs@0.58.1
  - @procedures/peer@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/fs@0.58.0
  - @procedures/peer@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/fs@0.57.0
  - @procedures/peer@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/fs@0.56.0
  - @procedures/client@0.56.0
  - @procedures/peer@0.56.0

## 0.55.2

### Patch Changes

- @procedures/peer@0.55.2
  - @procedures/client@0.55.2
  - @procedures/fs@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/fs@0.55.1
  - @procedures/peer@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/fs@0.55.0
  - @procedures/peer@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/fs@0.54.1
  - @procedures/peer@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/fs@0.54.0
  - @procedures/peer@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/fs@0.53.1
  - @procedures/peer@0.53.1

## 0.53.0

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.
- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies [0da2c6d]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/peer@0.53.0
  - @procedures/fs@0.53.0

## 0.52.5

### Patch Changes

- 36adc69: `runProcedureHost()` takes the option `telemetry`: a function that starts the telemetry SDK of the app. The host starts it before the dependencies and the listeners, and gives `{ stopOnSignals: false }`. The phase `flush the output` stops it last. The cap of the phase limits the wait. The new exports are `TELEMETRY_FLUSH_PHASE`, `HostTelemetry` and `HostTelemetryOptions`.
- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/fs@0.52.5
  - @procedures/peer@0.52.5

## 0.52.4

### Patch Changes

- 79cd1ee: The procedures `server.start` and `server.status` get the folder `~/.mark` and the folder of the lockfiles from `getMarkDir()` and `getServersDir()` of `@procedures/peer/lockfile`. Before, each of the two files made its own copy of the path. The paths do not change.
- @procedures/client@0.52.4
  - @procedures/fs@0.52.4
  - @procedures/peer@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/fs@0.52.3
  - @procedures/peer@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/fs@0.52.2
  - @procedures/peer@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/fs@0.52.1
  - @procedures/peer@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/fs@0.52.0
  - @procedures/peer@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/fs@0.51.0
  - @procedures/peer@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/fs@0.50.0
  - @procedures/peer@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/fs@0.49.1
  - @procedures/peer@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/fs@0.49.0
  - @procedures/peer@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/fs@0.48.2
  - @procedures/peer@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/peer@0.48.1
  - @procedures/fs@0.48.1

## 0.48.0

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/fs@0.48.0
  - @procedures/peer@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/fs@0.47.2
  - @procedures/peer@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/fs@0.47.1
  - @procedures/peer@0.47.1

## 0.47.0

### Patch Changes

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
  - @procedures/fs@0.47.0
  - @procedures/peer@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/fs@0.46.0
  - @procedures/peer@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/peer@0.45.0
  - @procedures/client@0.45.0
  - @procedures/fs@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/peer@0.44.0
  - @procedures/fs@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/fs@0.43.0
  - @procedures/peer@0.43.0

## 0.42.0

### Minor Changes

- e4cb0cf: The release train: the ranges of @mark1russell7/algebra, @mark1russell7/service change to a version outside the old range.

### Patch Changes

- 10d58a3: A procedures host can stop by itself after a time with no call (CLI-27).
  
  - `runProcedureHost()` has the new option `idle`: `{ after, poll? }`. Without it, the host has no idle stop, as before.
  - The host stops through `life.shutdown()`, as an exit signal does. The runner keeps the stop in stages, and the exit code is 0.
  - Each call starts the full time again. An open stream is a call until its end.
  - The new export `spawnMarkServer()` starts `mark --server` as a detached, unref'd process. `server.start` uses it, with no change of its behavior.
  - The new exports `HostIdle`, `IDLE_POLL_MS`, `MarkServerSpawn`, `ServerSpawner` and `SpawnedMarkServer` are the types and the default of these options.
- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/peer@0.42.0
  - @procedures/fs@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/fs@0.41.1
  - @procedures/peer@0.41.1

## 0.41.0

### Patch Changes

- 37deb07: `@procedures/server` declares `@procedures/fs` as an optional peer dependency (roadmap O70). The option `--fs-root` imports it. Before, only the devDependencies had it, so a strict install did not show the need. An install without `--fs-root` does not need it.
- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/peer@0.41.0
  - @procedures/fs@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/peer@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/peer@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/peer@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/peer@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/peer@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
  - @procedures/client@0.35.1
  - @procedures/peer@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/peer@0.35.0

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
  - @procedures/peer@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/peer@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/peer@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/peer@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/peer@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/peer@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [2572f41]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/peer@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/peer@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/peer@0.27.8
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/peer@0.27.7
  - @procedures/client@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/peer@0.27.6

## 0.27.5

### Patch Changes

- @procedures/peer@0.27.5
  - @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/peer@0.27.4

## 0.27.3

### Patch Changes

- @procedures/peer@0.27.3
  - @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- 7bc4c6d: Fixes from the audit s21.
  
  PATCH: bug fixes. A caller that used the documented behavior sees no change.
  
  - A stream that its reader closes before the first item now ends. An async generator ignores a `return()` before its first `next()`, so no wrapper of the stream ran its end. Thus an HTTP request without `Accept: application/x-ndjson` for a stream without an end (`NOT_ACCEPTABLE`) stayed in flight, so `drain()` and `stop()` waited for their deadline. It also kept its storages in use, so `useStorage(..., { close })` waited for its grace. The subscription of `events.subscribe` kept its listeners on the bus. Now each wrapper on the path of the server (`ProcedureServer`, the invocation, the timeout and the tracing interceptors) gives the `return()` to its source and runs its end. The tests in `unbounded.test.ts`, `use-storage.test.ts` and `interceptors.test.ts` pin this.
  - The idempotency cache of `ProcedureServer` now keeps the results of each principal apart. Before, its key was the procedure and the idempotency key alone. Thus a caller with the idempotency key of another principal got the result of that call, and its own write did not run. A second try of one principal still gets its first result. The test in `idempotency.client.test.ts` pins this.
  - `server.start` of `@procedures/server` now starts only the `mark` CLI: `dist/bin.js` or `dist/cli.js` of `mark`. Before, it took each running script whose name ends in `cli.js`, so a start in `procedure-server` started `procedure-server`. The test in `procedures.test.ts` pins this.
- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/peer@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/peer@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/peer@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/peer@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/peer@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/peer@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/peer@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/peer@0.24.1

## 0.24.0

### Patch Changes

- 4261f65: Breaking: each `mark` command starts under `run()` of `@mark1russell7/service` (CLI-26, decision D17). The cold mode runs the procedures host of the CLI server in its own process. The runner owns the signals, the stop in stages and the exit. Thus the exit codes of a signal change. The release before this one marked the old behaviors as deprecated.
  
  The new behavior:
  
  - Each `mark` command that runs a procedure is a service of one request, with the profile `ephemeral`. `mark` has no signal handler and no `process.exit` of its own in this path. `interruptSignal()` is gone.
  - The cold mode (no CLI server in this folder, or `--local`): the host has the same registry and policy as `mark --server` (`markHostOptions()`), and no listener, port, token or lockfile. The client sends each call through the local face of the host.
  - `localFace()` of `@procedures/peer` is new. It gives a face factory and a transport of `@procedures/client`. A `Client` on the transport sends its calls to the host of the same process, through the request tracking of the service, with `LOCAL_CREDENTIALS`.
  - A first Ctrl-C starts the stop, and the drain aborts the call at once.
  - The warm mode: the call to the CLI server gets the abort signal. A Ctrl-C aborts the call on the server too. Before, the signal ended `mark`, and the server continued the call.
  - After the command, the runner ends the process with the exit code of the command. A timer or a socket that a procedure left open does not keep the process alive.
  - `run()` and `main()` of `@procedures/mark` get the optional options `run` (the options of `run()`: the process port and the clock) and `ownsProcess`. The bin gives `ownsProcess: true`. Without it, a program keeps its process: no signal handler, and the exit code goes to `process.exitCode`.
  - `CliContext` gets the optional field `registry`. `executeArgs()` does not use `ctx.client` for a command any more.
  - A program that calls `run()` or `executeArgs()` without a port, and the REPL (`mark -i`), get no signal handler for a command.
  
  The exit codes, in the cold mode and in the warm mode:
  
  | Event | Before | From this release |
  |---|---|---|
  | The command ends without a failure | 0 | 0 |
  | The command fails | 1 | 1 |
  | The first Ctrl-C, cold mode | 1 | 130 |
  | The first Ctrl-C, warm mode | the signal ended the process (the shell showed 130) | 130 |
  | `SIGTERM` | the signal ended the process (the shell showed 143) | 143 |
  | A second signal during the stop, cold mode | 130 | 1 |
  
  A cold `mark server create` keeps its peer only until the end of the command. Before, the peer kept the process alive after the command.
  
  Migration:
  
  - A script that reads the exit code of an interrupted `mark` command: read 130 for a Ctrl-C, also in the cold mode. Read 1 for a second signal.
  - A script that starts `mark server create` as a server in the foreground: start `mark --server` or `procedure-server` in its place.
  - A program that calls `run()`, `main()` or `executeArgs()` of `@procedures/mark`: no change. It keeps its process. Give `ownsProcess: true` to give the process to the runner, as the bin does.
  - The site: no change. It does not start `mark`.
  - An app: no change. Its dev host starts through `runProcedureHost()`, not through `mark`.
  - An app: no change. It does not start `mark`.
  - An app: no change, unless one of its scripts reads the exit code of an interrupted `mark` command. Then apply the first step.
- Updated dependencies [4261f65]
  - @procedures/peer@0.24.0
  - @procedures/client@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/peer@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/peer@0.22.1

## 0.22.0

### Patch Changes

- @procedures/peer@0.22.0
  - @procedures/client@0.22.0

## 0.21.0

### Minor Changes

- 4e496ba: Breaking: `server.start` waits for the readiness of the server, and a start that is not ready at the timeout gives `success: false` (CLI-9). Before, the procedure read the lockfile and `host.info` each 500 ms for 15 s, and at the timeout it gave `success: true` with the message "still loading" while the process still started. CLI-9 step 1, a PATCH before this release, marked that result as deprecated.
  
  The new behavior:
  
  - `server.start` reads the readiness probe of the new listener (`/_probes/readiness`, from CLI-9 step 1) until it answers 200.
  - The probe has no identity: another server on the port can answer it. Thus the procedure also needs the new lockfile of the port, and `host.info` must answer its token with its peer id.
  - A listener without probes (a build of `mark` before CLI-9, for example an older `mark` in `PATH`) answers 404. Then `host.info` alone tells the readiness, because the service refuses each call until its startup ends.
  - The wait stops as soon as the server is ready, or as soon as its process exits. Before, it read each 500 ms and found an exit only at the next read.
  - An exit before the readiness gives `success: false`, the PID, the log file and the exit code or the signal of the process. A spawn that fails (no `mark` in `PATH`) gives the same result. Before, its error event was not handled.
  - At the timeout, the result is `success: false`, with the PID of the process that still starts, the port and the log file. The procedure does not stop that process.
  - The new optional input `timeout` sets the limit in milliseconds (1 to 600000). The default stays 15000.
  
  Migration:
  
  - A script that runs `mark server start` and reads `success` now gets `false` when the server is not ready at the timeout. Give a longer `timeout` (`mark server start --timeout 60000`), or read `mark server status` later. The `pid` of the result is the process that still starts.
  - The site: no change. It does not start `server.start`.
  - An app: no change. Its dev host starts through `runProcedureHost()`, not through `server.start`.
  - An app: no change. Its hosts do not start `server.start`.
  - An app: no change. It does not start `server.start`.

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/peer@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/peer@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/peer@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/peer@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/peer@0.18.0

## 0.17.4

### Patch Changes

- 8281370: The probes use the option `kinds` of `@mark1russell7/service` 0.5.8 (SYS-30).
  
  - Each listener of `createProcedureHost()` asks `probeHandler()` for the kinds `startup`, `readiness` and `liveness`. The host has no filter of its own for `/_probes/report`. The answers do not change: the report path goes on to the next handler, as before.
  - The probe port of `runProcedureHost()` takes the new option `probes.kinds`. The default is all four kinds, as in 0.17.3. Leave out `report` on a port that is not private.
  - The packages of the group use `@mark1russell7/service` `^0.5.8`, so a host has one copy of the service.
- Updated dependencies [8281370]
  - @procedures/peer@0.17.4
  - @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- 636f098: New: the procedures host answers the health probes of its service (CLI-9, decision D5). The probes come from `probeHandler()` and `probeServer()` of `@mark1russell7/service/http`. This change is additive, thus it is a PATCH of the client group (decision D13).
  
  - Each listener of `createProcedureHost()` answers `GET /_probes/startup`, `/_probes/readiness` and `/_probes/liveness` from the health of the service. The answer is 200, or 503 with `Retry-After` during the startup and the shutdown. `/_probes/readiness/<controller>` gives the readiness of one controller.
  - The probes need no token and pass no browser check. They give only the status. They mount before the faces, thus a probe path never reaches a procedure. Each other path goes to the faces with the token and the browser checks, as before.
  - A listener does not answer the report of the service (`/_probes/report`), because it names the checks and the dependencies. The procedure `host.health` gives the details with the token.
  - The probes of a listener stop when the intake stops. Thus the listener still closes at the stop of the intake, and a new connection is refused, as before. `probes: { until: "close transports" }` keeps the listener open through the drain: the probes answer 503, and each other request gets 503 with `Retry-After`.
  - The new option `probes` of `createProcedureHost()`: `{ prefix, until }` changes the prefix and the last stage, and `false` turns the probes off. `HOST_PROBE_PREFIX` is `/_probes`. `host.info.probes()` gives the base URL of the probes on each listener.
  - The new option `probes` of `runProcedureHost()`: `{ port, host, prefix, retryAfter }` declares a probe server on a port of its own (`svc.healthServer(probeServer(...))`). It starts first and closes last, thus its probes answer through the whole drain. It also answers `/report`. The listeners of the host then answer no probes, unless the host options give `probes`. `probes()` of the result gives the base URL of each place that answers the probes.
  - The new flag `--probe-port <port>` of `procedure-server`, `mark serve` and `mark --server` gives the probe server, on the address of `--host`. `mark` refuses it without `--server` before a command, as it refuses `--port`. The startup prints the URL of the probes.
  
  Deprecated: at the timeout of 15 s, `server.start` gives `success: true` with the message "still loading" while the process still starts. From the next MINOR of the client group, a start that is not ready at the timeout gives `success: false`, with the PID of the process that still starts. Read the readiness probe or `mark server status` for the state.
  
  Apps: no change. A host with a listener now also answers the paths under `/_probes`. Before, these paths got 404.
- Updated dependencies [636f098]
  - @procedures/peer@0.17.3
  - @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/peer@0.17.2

## 0.17.1

### Patch Changes

- b805a48: New: the option `declare` of `runProcedureHost()` adds the parts and the dependencies of an app to the service of the process (CLI-62). Before, an app had no hook to declare its own parts. One app gave its Vite dev server to the host as a face with stop parts only, and its Mongo connection had no part.
  
  - `declare(svc, host)` gets the builder of the service and the host before `run()`. The app uses the methods of the builder: `svc.server()`, `svc.dependency()` with its handle, `svc.check()` and `svc.onPhase()`.
  - `describe()` shows each part of the app. The runner starts each part with the host, and stops it in its stage of the shutdown.
  - The parts of the app come after the parts of the host. Thus the server of the host starts before a transport of the app, and a listener of the app can mount `host.handler`.
  - The lockfile comes after the dependencies of the app. It connects last, and it closes first.
  - A dependency of the app can gate the calls with the option `controller.requires` of the host.
  
  PATCH: a new optional option. Without it, the service has only the parts of the host, as before.
- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/peer@0.17.1

## 0.17.0

### Patch Changes

- @procedures/peer@0.17.0
  - @procedures/client@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/peer@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/peer@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/peer@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [66ab24c]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/peer@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/peer@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/peer@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/peer@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/peer@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/peer@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [9fccd90]
- Updated dependencies [b89e3fe]
  - @procedures/peer@0.12.1
  - @procedures/client@0.12.1

## 0.12.0

### Minor Changes

- 9ea2030: `runProcedureHost()` of `@procedures/server` is the one runner entry on `run()` of `@mark1russell7/service`, for `procedure-server`, `mark serve` and `mark --server` (server stack CLI-8, decisions D6, D7 and D17). This change is a break of the server stack, thus it is its own MINOR (decision D13).
  
  - New `runProcedureHost({ name, host, mode, profile, lockfile, log, run })`. It declares the parts of `createProcedureHost()` in one service, and starts `run()`. It gives `{ host, service, life }` when the startup ends.
  - The mode `foreground` has the profile `localDev`: a second Ctrl-C exits at once. The mode `background` has the profile `daemon`: a repeat signal has no effect. Each run declares `onRepeatSignal`. `HOST_PROFILES` gives the profiles as data.
  - The caps of the stages sum to 10 s. They replace the hard-exit timer of 10 s of the entries.
  - The lockfile is a dependency of the service: its connect writes it before the listeners start, and its close removes it after the listeners close. New `lockfileHandle(data)` of `@procedures/peer/lockfile`.
  - `runServer()` (the bin `procedure-server` and `mark serve`) and `startServerMode()` (`mark --server`) install no signal handler and no hard-exit timer. Their promise ends with the lifecycle.
  - `mark --server` is the background host (decision D17). `procedure-server` and `mark serve` run in the foreground.
  - The entries map their transports to a host with `peerHostOptions()` of `@procedures/peer` (CLI-7).
  - `ServerRunOptions.run` and the second argument of `startServerMode()` take the options of `run()`, for a test: a process port and a clock.
  - A random token of `procedure-server` has 32 bytes, as the token of `mark --server`.
  - The one-shot commands of `mark` keep their interrupt. CLI-26 moves them under `run()`.
  
  The behavior that changes:
  
  - A second Ctrl-C of `mark --server` has no effect: the host ends its drain, in 10 s at most. A second Ctrl-C of `procedure-server` and `mark serve` exits at once with the code 1, as before.
  - The process exits with the code of the lifecycle: 0 after a clean shutdown, and 1 after an error or a startup that failed.
  - A random token of `procedure-server` has 64 hexadecimal characters, not 48.
  
  Migration steps:
  
  - Apps: no change is necessary. They do not start these entries.
  - A script that starts `procedure-server` or `mark serve` and stops it with a signal: no change is necessary. Wait for the exit, in 10 s at most.
  - A program that embeds the server outside a service: use `startServer()`, which starts it as a peer, and `peer.stop()`.

### Patch Changes

- Updated dependencies [9ea2030]
  - @procedures/peer@0.12.0
  - @procedures/client@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/peer@0.11.0
  - @procedures/client@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/peer@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/peer@0.9.2

## 0.9.1

### Patch Changes

- b5db4d8: The other procedures that reach files declare their rules under a root of the files in `metadata.fsRoot` (roadmap R33, tracker item O36). Without a root, nothing changes. PATCH: each procedure was refused under a root before, and now it is confined, or it is refused with a reason.
  
  - Confined: `s3.download` (`destPath`), `s3.presign` (no path input), `exif.read` (`path`), `privacyScan.files` (`paths`, `termsFile`, `allowFile`), `claude.read` and `claude.follow` (`outputFile`), and `manifest.generate` (`outputDir`).
  - Confined with no path input, because the store of the host holds the data: `schedule.add`, `schedule.list`, `schedule.remove`, `procedure.store`, `procedure.load` and `procedure.sync`.
  - Confined: each `gh.*` procedure starts gh in a working folder of the root, and the `dir` of `gh.run.download` is in the root. Its nested `shell.run` now runs under a root. `GIT_DIR` is the null device, so the git of gh finds no repository: give `repo`.
  - Refused, with the reason in the rules: `snapshot.create`, `snapshot.restore`, `snapshot.diff`, `iosBackup.*`, `claude.start`, `server.start`, `server.stop` and `server.status`.
- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/peer@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/peer@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/peer@0.8.1

## 0.8.0

### Minor Changes

- 3f376af: The root of the files confines each procedure, not only `fs.*` (roadmap R33). `mark --fs-root`, `procedure-server --fs-root` and `MCP_FS_ROOT` start `confineToRoot()` of `@procedures/fs`. Each procedure keeps its paths in the root, or the host refuses it with `FORBIDDEN` and the reason `outside-root`.
  
  This change is breaking under a root. The hosts refuse procedures that they ran before: `git.*`, `pnpm.*`, `docker.run`, `docker.build`, `docker.compose.*`, a call of `shell.run`, and each procedure that reaches files without `metadata.fsRoot`. `lib.scan` of a workspace outside the root gives `FORBIDDEN`, not a warning. Without a root, nothing changes. The list of the MCP tools does not change.

### Patch Changes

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
  - @procedures/peer@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/peer@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/peer@0.6.0

## 0.5.0

### Minor Changes

- a47bee6: The hosts can confine the file procedures to a root (roadmap R33).
  
  - `confineFsProcedures(registry, root)` of `@procedures/fs` replaces the handler of each `fs.*` procedure of a registry with the handler of `createFsModule({ root })`. It adds no procedure. A nested `fs.*` call of another procedure is confined too. The root must be a folder that exists.
  - `mark --fs-root <folder>` confines the `fs.*` procedures of each mode and host of `mark`: a command, the REPL, `--server`, `serve` and `mcp`. Give the flag before the command.
  - A `mark` command uses a CLI server only when the server has the same root. The lockfile of `@procedures/peer` has the new field `fsRoot`, and `findServer()` compares it.
  - `procedure-server --fs-root <folder>` and `mark serve --fs-root <folder>` confine the procedures of the server.
  - The MCP server reads `MCP_FS_ROOT`, and `mark mcp` has the flag `--fs-root`. `fs` is not a tool namespace, so the tools do not change.
  - A path outside the root gives `FORBIDDEN` with the reason `outside-root`. A procedure that reads files with `node:fs`, or that starts a program, is not confined.
  - `@procedures/lib/cli-flags` has the global flags `--fs-root` and `--events`, and the field `repeatable`.
- a47bee6: The hosts serve the remote events (`documentation/EVENTS.md`).
  
  - `hostPolicy()` takes the option `events`: the topic rule, with an optional bus, `allow` function and buffer. `procedureServerOptions()` gives it to the `ProcedureServer`, which pins `events.subscribe`. `HostPolicy` has the new field `events`.
  - `procedure-server` and `mark serve` have the option `--events <patterns>`. The option is repeatable, and it takes comma-separated patterns: exact names, prefixes (`orders.*`) or `*`. `parseTopicPatterns()` checks them.
  - `mark --server` has the same option `--events`.
  - These hosts always serve `events.subscribe`. Without `--events`, they serve no topic, and each subscription gets `TOPIC_NOT_FOUND`. The bus is the global bus, which is also the `ctx.bus` of their procedures.
  - The MCP server serves no events, because its transport carries only MCP.
  - `mark --port`, `--host`, `--transport` and `--events` without `--server` are an error now, also before `serve` and `mcp`. Before, `mark --port 4000 serve` ignored `--port`.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/peer@0.5.0

## 0.4.0

### Minor Changes

- d42d716: `server.start`, `server.stop` and `server.status` moved from `@procedures/peer` to `@procedures/server`, the package of the host. Their names, schemas and effects stay the same. They manage the background server of the `mark` CLI.
  
  In this version, `@procedures/server` has a `./module` entry, a `./register` entry and the `client.procedures` field, so `mark server start`, `mark server stop` and `mark server status` keep working. The registry of `procedure-server` and `mark serve` has the module of the peer package and the module of the server package, as before.
  
  The module of `@procedures/peer` does not register the three procedures any more, and `@procedures/peer/procedures` does not export them. The lockfiles stay in `@procedures/peer/lockfile`.
  
  `connect()` of `@procedures/peer` takes `WebSocketTransport` from `@procedures/client/node`, not from the root of `@procedures/client`. Thus a peer connection in Node uses the `WebSocket` class of `ws`, and a drop ends the socket at once with `terminate()`.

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
- Updated dependencies [d42d716]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/peer@0.4.0

## 0.3.0

### Patch Changes

- 381ce3a: Cancellation scopes and a graceful stop (roadmap R14). `ProcedureServer.stop({ grace })` refuses new calls with a retryable `UNAVAILABLE` and lets the calls in flight end until the grace time ends, then aborts them (`peer.stop({ grace })` passes it; `mark --server` and the `server` bin give 5 seconds). The signal of each call joins its request and the server, and `callsInFlight` counts the calls, streams included. `exec()` and `execStream()` take a `signal`. `LocalTransport` takes `interceptors`, `capability` and `clearanceOrder`, and gives a call the deadline that its client sends, so a client timeout ends a local handler too. `mark` aborts a command in its own process on the first Ctrl+C. A remote leaf of `route()` and `server.call` send the deadline of their caller, and `server.call` relays the signal.
- aaa7462: The peer accepts a bare JSON value and obeys `bodyLimit` (roadmap R5). Before, its strict JSON parser refused a number, a string or `null` with 400, and its limit of 100 kB replaced `bodyLimit`. The HTTP transport config of the peer takes `bodyLimit`. `peer.stop()` closes the HTTP server that the peer made for its WebSocket transport, so the port is free again. `mark --server` and the `server` bin stop the peer before they exit, with a limit of 10 seconds, and a second signal exits at once.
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
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [aaa7462]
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
  - @procedures/peer@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/peer@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/peer@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/peer@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [0cf4bea]
- Updated dependencies [44d3e30]
- Updated dependencies [76d0d64]
  - @procedures/client@0.2.0
  - @procedures/peer@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
