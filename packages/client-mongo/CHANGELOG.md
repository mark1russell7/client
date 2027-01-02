# @procedures/mongo

## 0.77.2

### Patch Changes

- 57bdf50: `ViewMaterializer` writes a small change of a large view in one transaction.
  
  - A view with more rows than `maxTransactionRows` no longer writes a new generation for each change. Its run finds the changed rows first, and writes at most `maxTransactionRows` changes in one transaction.
  - The hint of that run has the ids of the changed and removed rows, with no `reset`.
  - A run of a large view with no change writes nothing.
  - A run with more changes, or whose transaction fails, writes a new generation in groups, as before. The pipeline then runs a second time.
  
  PATCH: the option keeps its name and its default, and no export changes. A view of at most `maxTransactionRows` rows has the run of before.
- 57bdf50: A subscriber with a rule of the rows gets better change hints.
  
  - `watchStorageChanges()` gives each hint the row before the change and the row after it. A subscriber with a rule gets the ids of its rows, and the delete of each row that leaves its rule. The row before needs `changeStreamPreAndPostImages` on the collection.
  - The hint of a raw write carries the row from before that raw write, and each row since then. `HintImages` has the new optional list `between` for them. When a write of the same process comes before the adoption of the raw write, the watcher publishes that write too. The watcher keeps these rows for 10,000 documents. Over that limit, it drops them, and each of their partitions gets one reset hint.
  - `CollectionAdmission` has the new optional function `rightsKey`. A re-check of a subscription that gets another key gives a `reset` hint, also after `recheck.maxAge` with no signal.
  - `@procedures/access` exports `accessAdmitsAll()` and `accessRightsKey()`, from the same rules as `accessAdmitItem()`. `Access` has the new method `conditionsOn()`.
  
  PATCH: new optional parts and new exports, before 1.0.0. A collection without `rightsKey` has the re-checks of before.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7
  - @procedures/collections@0.77.2

## 0.77.1

### Patch Changes

- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [fbcc6f5]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/collections@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/collections@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/collections@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/collections@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/collections@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/collections@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/collections@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/collections@0.76.1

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
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/collections@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/collections@0.75.1

## 0.75.0

### Patch Changes

- a631fca: `ViewMaterializer` writes one warning for a source of many partitions that has no pre-image and no entry in `storageSources`, because a delete in that source runs a pass in each partition. The routes of the changes do not change.
- a631fca: `MongoDocumentStorage` has `moveToPartitionSequence()`, and the package has the procedure `mongo.collections.moveSequence`. With all processes stopped, they move a live collection from one counter to a counter for each partition. A reader from before the move gets a full result, and a process that still uses one counter gets a clear error.
- a631fca: `MongoDocumentStorage.patch()` keeps each field when two processes patch one item at the same time.
  
  - Before, the patch read the item, merged the fields and wrote the item with no check. A write of another process between the two was lost.
  - On a replica set, the patch reads the item in the transaction of its write. On a single server, the write names the `_seq` that the patch read. When another write came first, the patch reads the item again and merges into it.
  - A patch of an item that another process deletes at the same time gives `undefined`. Before, the patch brought the item back.
  
  A patch: it is a bug fix. The contract of `CollectionStorage.patch()` was already that two patches keep each field.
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
  - @procedures/collections@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/collections@0.74.1

## 0.74.0

### Patch Changes

- dc9420c: The entry `@procedures/datastore/mongo`: an adapter that keeps the tables of a catalog in one MongoDB database, through `MongoDocumentStorage` of `@procedures/mongo`.
  
  - Each table is one collection. A join table and a link from one to one have a unique index with a partial filter.
  - At its start, the adapter asks the server if it is a replica set. The capability list follows the answer: `commit`, `keys` and `feed` need a replica set.
  - On a replica set, one transaction writes a batch over many collections, and a change stream of each table tells the writes of other programs.
  - The contract tests pass on a single server and on a replica set. The job `mongo` of CI runs them on each topology.
  - `@procedures/mongo` and `mongodb` are optional peer dependencies. Only the entry `./mongo` needs them.
  
  `@procedures/mongo` gets two exports:
  
  - `MongoDocumentStorage.writeInTransaction` does the sets, deletes and clears of one collection in a transaction of the caller. Thus one transaction can write many collections.
  - `databaseHasTransactions` tells if the server of a database is a replica set or a sharded cluster.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 6d09833: `MongoDocumentStorage` gives the version of each item as a field, with the new option `versionField`.
  
  - Each read gives the field, for example `_version`: the number of the last write as text, or `0` for a document without a write through the storage.
  - The change log and the answer of `patch` have the field too. So an item and its version come from one read.
  - The field is read only. A write leaves it out, and the stored document does not have it.
  - With the option, `set`, `setBatch` and `delete` test an expected version against that number, in one step with the write.
  - A storage without the option does not change.
  
  A patch: an additive change of the server stack ships as a PATCH.
- 613eae8: Four packages take `@mark1russell7/collections` `^0.12.6`, the range of the other packages: `@procedures/client` and `@procedures/mongo` (before: `^0.10.0`), `@procedures/fs` (before: `^0.11.1`) and `@procedures/dag` (before: `^0.11.3`). An install of these packages thus has one version of the library from them. The timer of a cache with a time to live does not keep a Node.js process alive (0.11.6), and the error of an event listener is a log record of OpenTelemetry (0.12.6).
  
  The manifest of `@procedures/dag` comes from 0.12.6. Its procedures and their schemas are equal. The README of `@procedures/collections` tells why storage, overlay and undo stay in that package.
  
  PATCH: a dependency update with no change of the API of these packages.
- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- 20898a9: The measured numbers in the README come from the newest nightly run. The page of the package on the site shows them with their date, their commit and a freshness limit.
- 20898a9: The slow views of a tenant do not hold back the views of the other tenants. `ViewMaterializer` runs at most 32 passes at one time. Before, 32 tenants with slow views took each place, and all other tenants waited until a slow pass ended. Now the passes of a partition with a slow view (its last run took more than 1 s) use at most half of the places. The materializer logs each view that becomes slow. The order of the passes of one partition stays the same.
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
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
- Updated dependencies [20898a9]
  - @procedures/client@0.74.0
  - @procedures/collections@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/collections@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [36a8edf]
- Updated dependencies [52ceba6]
  - @procedures/collections@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/collections@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/collections@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/collections@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/collections@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/collections@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/collections@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/collections@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/collections@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/collections@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/collections@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/collections@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/collections@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/collections@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/collections@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/collections@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/collections@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/collections@0.70.1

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
  - @procedures/collections@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/collections@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/collections@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/collections@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/collections@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/collections@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/collections@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/collections@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/collections@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/collections@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/collections@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/collections@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/collections@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/collections@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/collections@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/collections@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/collections@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/collections@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/collections@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/collections@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/collections@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10
  - @procedures/collections@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/collections@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/collections@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/collections@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/collections@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/collections@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/collections@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/collections@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/collections@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/collections@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/collections@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/collections@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/collections@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/collections@0.65.0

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
  - @procedures/collections@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/collections@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/collections@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0
  - @procedures/collections@0.62.0

## 0.61.0

### Patch Changes

- 8506442: The hash of a row of `ViewMaterializer` uses `canonicalJson` of `@mark1russell7/rigor-generators` (CLI-128). The local copy of the canonical text is removed. The text of each row does not change, so each row keeps its hash.
- Updated dependencies [8506442]
- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/collections@0.61.0

## 0.60.1

### Patch Changes

- 487d144: `ViewMaterializer` writes a row of a target again when only a value that is not JSON changes, for example a Date (CLI-126). Before this fix, the hash of a row of a plain target gave `{}` for each Date. A row that changed only in a Date kept its hash, so the view kept the old value.
  
  The hash of a row reads one text in both kinds of target. A JSON value stays as it is. Each other value gives its canonical Extended JSON form. These values are a Date, a RegExp, a BSON value, NaN, an infinity and -0. A BSON value is, for example, an ObjectId, a Decimal128, a Binary, a Timestamp or a Long.
  
  Fix: a target in a stored form stopped its run at a row with a RegExp that has the flag `g`. The old hash read the canonical Extended JSON of the row, and Extended JSON refuses the flag `g`. The driver (bson 7.3.3) reads the BSON option `s` of a regular expression as the flag `g`. So a row read back from MongoDB with the option `s` also stopped the run. The hash text of a RegExp is `{"$regularExpression": {"options", "pattern"}}`, with its flags in order, so the run continues.
  
  Migration: a plain target keeps the hash of each row in `_viewHash`. The hash of a row with a value that is not JSON changes. At the first pass after the upgrade, a view writes each of these rows one time. The rows of JSON values keep their hash, and the view does not write them.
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
- Updated dependencies [4ab1acf]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/collections@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/collections@0.60.0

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
  - @procedures/collections@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/collections@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/collections@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/collections@0.58.1

## 0.58.0

### Patch Changes

- f03c27a: `MongoDocumentStorage` on the path of pending numbers: a late write does not give a subscriber an older value after a newer value. A late write lands after its lease. Before, a late write could land in the rows of a read after the mark of that read. An event since that mark, read before the landing, then gave an older value of the row. The move of the late write gave the newer value again later.
  
  An expired pending range stays in the counter for 10 leases, and for 60 s at least. When a read finds a row in such a range, it takes marks again until the mark stops. With no late write, a read has no added cost. After 8 marks that do not stop, the read gives a version with a third part, so no event starts at it. A read since such a version reads since its number.
  
  PATCH: a fix of the change log of the store. The public API does not change.
- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/collections@0.58.0

## 0.57.0

### Patch Changes

- Updated dependencies [f284167]
  - @procedures/collections@0.57.0
  - @procedures/client@0.57.0

## 0.56.0

### Minor Changes

- 13996cf: The release train: the ranges of @mark1russell7/coeval, @mark1russell7/quantity, @mark1russell7/text, @mark1russell7/files change to a version outside the old range. This release has breaking changes.

### Patch Changes

- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/collections@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/collections@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/collections@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0
  - @procedures/collections@0.55.0

## 0.54.1

### Patch Changes

- 3914b5f: `MongoDocumentStorage` has the new option `sequence` (CLI-96). The default `collection` keeps one counter of the numbers for the collection. With `partition`, each partition has its own counter and its own write queue, so the writes of two partitions share no document.
  
  - The gain is for the other partitions. One tenant wrote a burst in the CI tests of CLI-96. The p99 of the writes of the other tenants went from 316 to 758 ms to 12 to 51 ms.
  - The rate of one partition does not change: approximately 400 writes a second. The stated limit of a partition is 200 writes a second.
  - A live collection gains nothing. A store with the option refuses a collection with numbers on its counter of the collection, with a clear error. Use the option for a new collection. The move of a live collection is a step with all processes stopped.
  - A store with the default refuses a collection whose stores have the option. Give the same `sequence` to each store of a collection, and to the storage of a view target.
  - A first load of many tenants does not hold each schedule on each CPU model of the runners. The tail of the other tenants is the claim. A host that wants a warm pool for a first load sets `minPoolSize` of its client.
  - The new option `writesInFlight` bounds the writes of each client at one time, over the stores with the same value. The default is 8. Before it, each partition of a process kept a transaction open at once, and the server queue reached 152 tickets with 20,000 partitions.
  - The bound covers each store of a client, also with the default `sequence`. A client that writes more than 8 collections at once gets a queue for the permits. Set `writesInFlight: Infinity` to keep no bound.
  - A watcher notes the writes of this process that it skips with their partition, because two partitions can have the same number.
- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/collections@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [c351b59]
- Updated dependencies [1401489]
  - @procedures/collections@0.54.0
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- 84f0c78: The mongo store limits its change reads and its passes of the views with `semaphore()` of `@mark1russell7/collections`, the home of the semaphore. The behavior does not change: the permits go to the callers in FIFO order.
  
  The class `Semaphore` of `@procedures/client` is deprecated. Use `semaphore(permits)` of `@mark1russell7/collections` in its place. Its `run(task)` replaces `withPermit(fn)`, and its `acquire()` gives the release function. The next MINOR break of `@procedures/client` removes the class.
- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/collections@0.53.1

## 0.53.0

### Minor Changes

- 831ab0f: Breaking change (roadmap CLI-110): the types `DatabaseChangesWatch` and `StorageChangesWatch` have the new getter `tokenAgeMs`, and it is not optional. The handles of `watchDatabaseChanges()` and `watchStorageChanges()` give it. It gives the milliseconds of the clock of the watcher since the resume token last moved to a later cluster time. Before the first move, it counts from the start of the watcher. A new token at the same cluster time does not move it. An app reads a stalled feed from it, without a sampler of its own.
  
  Some apps make their own objects of the type `DatabaseChangesWatch` or `StorageChangesWatch`, for example a fake of a test. To migrate, add the getter `tokenAgeMs` to each of these objects. Code that only reads a handle needs no change.

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.
- 1f638a3: The escape of a text for a regular expression is `escapeRegExp` of `@mark1russell7/text`, the home of the escape functions. The output does not change. Each of the three packages thus has the new dependency `@mark1russell7/text` `^0.0.2`, which has no dependencies.
- Updated dependencies [bc98f77]
- Updated dependencies [33510a2]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/collections@0.53.0

## 0.52.5

### Patch Changes

- 2058f02: The change watchers and the write-conflict retry of `ViewMaterializer` take their delays from `backoffDelay` of `@mark1russell7/service/backoff`. The delays do not change: a test compares each delay with the old formula. The package thus has the new dependency `@mark1russell7/service` `^0.6.5`.
- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/collections@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/collections@0.52.4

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
- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/collections@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/collections@0.52.2

## 0.52.1

### Patch Changes

- c5a444c: The README tells the date, the commit and the version of each measured number. These numbers are the compile cache of `mark`, the write limit of `MongoDocumentStorage` and the benchmarks of `SqliteStorage`.
- @procedures/client@0.52.1
  - @procedures/collections@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/collections@0.52.0

## 0.51.0

### Minor Changes

- 63e607a: **Breaking.** `MongoDocumentStorage.getChangesSince()` does not wait for a write of the same process. A change read goes next to the writes of a collection. So a burst of writes with a subscriber keeps its replies.
  
  A write that has ended is in each later read, as before. A write that has not ended is in this read or in the next read. The mark of a read stops below each write in flight. A full answer takes its version after it lists the items, so the value of an id does not go back at a subscriber.
  
  A full answer beside a write can hold that write above its version, and the next delta gives it again. A second time has the same value or a later value, so apply a change by its id. A full answer has one more `aggregate`, and two more `find` commands when the mark moved.
  
  Before this change, a `getChangesSince()` in the same tick as a `set()` with no `await` waited for that write and had it. At this time, that read can leave the write to the next read. To migrate: find each `set()` with no `await` before `getChangesSince()` in the same tick. If the read must have the write, `await` the write before the read. A caller that follows a cursor changes nothing.
  
  The contract of `StorageChanges` stays as it was: "A result gives each write at least one time." The contract states nothing about a write that has not resolved. This change moves no export. It changes when a write in flight comes in a read, so decision D13 counts it as a break.

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/collections@0.51.0

## 0.50.0

### Patch Changes

- 25d9f97: `watchDatabaseChanges` keeps the first token of a stream until the stream gives its first event.
  
  Before, a fault of the first read after `ready` opened the next stream without a token, at the present time. The changes between `ready` and that fault were lost. With this fix, the watcher opens the next stream at the first token. An event over the BSON limit with no split stage stops the watcher, as the documentation states.
- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/collections@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/collections@0.49.1

## 0.49.0

### Breaking changes

- `watchDatabaseChanges()` (CLI-107) stops after 5 errors with one code at one resume token. It gives `onError` an error with `code`, `resumeToken` and `cause`. Before, it opened the stream again with no limit. To migrate, start a new watcher from `onError` when the watcher must go on. Start it without the `resumeToken` of the error, and read the changes of the gap again.

### Minor Changes

- 7e9d55d: A change event over the BSON limit of 16 MiB no longer stops the change watchers in a loop (CLI-107).
  
  - `watchDatabaseChanges()` and `watchStorageChanges()` end the pipeline of each stream with the stage `$changeStreamSplitLargeEvent`, and join the fragments of a large event into one event. The new option `splitLargeEvents` (default `true`) turns the stage off.
  - A server before 6.0.9 does not know the stage (code 40324). The watchers then open the stream again without it.
  - An error with one code at one resume token, 5 times in a row, does not go away. `watchDatabaseChanges()` then stops and gives `onError` an error that has the fields `code`, `resumeToken` and `cause`. `watchStorageChanges()` opens the stream again without the token, and the subscribers get a gap. A network error and an error that the driver resumes do not count.
  - `watchStorageChanges()` no longer starts its backoff again when a stream opens again at the same token.
  - The hints stream of `watchStorageChanges()` no longer loses the error of a failed read behind the close of the stream. So the bound of 5 errors counts it.
  - The streams of `ViewMaterializer` log the error of a failed read, not the close that comes before it.
  
  Breaking change: `watchDatabaseChanges()` no longer opens the stream again after each error. After 5 errors with one code at one resume token, it stops and gives the error to `onError`. To migrate, start a new watcher from `onError` when the watcher must go on. Do not give it the `resumeToken` of the error, because the same fault comes again at that token. Start it without a token, and read the changes of the gap again, as `watchStorageChanges()` does.

### Patch Changes

- cad93ac: `MongoDocumentStorage.getChangesSince()` writes only the first counter of a collection, and one command reads the counter and the floor. A delta read with no change sends one command. Change reads of a collection go next to each other, within one twelfth of the pool (8 reads at the default pool of 100). A larger pool gives more reads at one time. A read and a write keep the order of their calls.
- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/collections@0.49.0

## 0.48.2

### Patch Changes

- aa4ce41: `MongoDocumentStorage`: a plain write of a new id does not fail when another process writes that id at the same time. Before this fix, `set`, `setBatch` or `patch` could reject with a duplicate key, and the store kept the value of the other process. A batch also did not make the writes after the stopped write. The write tries again with the same number, so a reader does not pass it. A write with a guard keeps its conflict error. A real duplicate reaches the caller after one more try.
- 08beec5: A write that a write in flight holds back reaches its subscribers with no later write. `StorageChanges` has a new optional field `held`. The docs state that a result gives each write at least one time. They name the two cases of a second time. A read of the log with no change does not move the `since` of the next event, so the events keep their chain.
- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
- Updated dependencies [9541575]
  - @procedures/client@0.48.2
  - @procedures/collections@0.48.2

## 0.48.1

### Patch Changes

- 1625af2: The guide of `MongoDocumentStorage` states a write limit: 200 writes a second on one collection, with a p99 of 12 ms for 1 process and 39.5 ms for 4. The limit is provisional. At 400 writes a second the p99 is 414.8 ms, so that rate has no margin, and the rate stops near 412 writes a second.
- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/collections@0.48.1

## 0.48.0

### Patch Changes

- 5377b3a: `MongoDocumentStorage.getChangesSince()` checks the floor of the change log again after its query. A prune of another process can no longer give a delta that misses a delete: that reader gets a full result. A delta read sends one more command.
  
  The queue of the writes and the change reads of a collection now belongs to the client, not to the `Db` object. A store with no `db` option, or with a `db` option that makes a new `Db` at each call, had no queue. These stores now run their writes and change reads one at a time, as a store on one `Db` object does. The results do not change.
  
  Throughput of these stores: a burst of writes on one collection now runs in order, and on a real MongoDB in CI this is faster, because the writes no longer conflict with each other. 100 writes at one time on one collection go from 93 to 317 writes a second, and 100 writes at one time on each of 100 collections go from 24 to 1,183 writes a second. In that last burst, 62 % of the writes ended in an error before this change, and none do now. A burst of change reads on these stores now also runs one read at a time, and goes from 896 to 442 reads a second. A store on one `Db` object keeps its write speed, and its delta reads take about 1.2 times as long.
- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- 1732e31: `ViewMaterializer` keeps one change stream for each source, for all views of all partitions. The handler of the stream gives a change to the views of its partition. So the connections and the idle `getMore` commands do not grow with the partitions, and a start at 1,000 partitions on the default pool ends. At most one third of the pool (and at most 32) runs as passes at one time, so a burst that reaches each partition leaves connections for the other operations. A change during the wait of a pass moves the end of the wait and makes no new timer.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/collections@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [2684531]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/collections@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/collections@0.47.1

## 0.47.0

### Patch Changes

- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [397dd4b]
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
- Updated dependencies [e1ce6f4]
  - @procedures/collections@0.47.0
  - @procedures/client@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/collections@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/collections@0.45.0

## 0.44.0

### Patch Changes

- 25039f7: `@procedures/mongo` gets one change watcher for a whole database, and its watchers take a logger (CLI-88). This change is additive. Thus it is a PATCH of the client group (decision D13).
  
  - `watchDatabaseChanges(db, options)` watches the change stream of a database and gives each raw change event to `onChange`, one at a time.
  - After an error, the watcher waits for a bounded backoff. Then it opens the stream again with `startAfter` and the token of the last change. It loses no change and gives no change twice.
  - An `invalidate` event, a lost resume token and an error of the first open that does not go away stop the watcher. The error goes to `onError`.
  - `watchStorageChanges` and `ViewMaterializer` take the option `logger` (the `Logger` of `@procedures/client`). The fields of each line hold its context.
  - The option `log` is deprecated: use `logger`. When you give both, `logger` wins. Without `logger` and without `log`, the console output does not change.
- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/collections@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/collections@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/collections@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/collections@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/collections@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/collections@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/collections@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/collections@0.38.0

## 0.37.0

### Minor Changes

- 1cb4ebf: `ViewMaterializer` writes the rows of a view as documents of a `MongoDocumentStorage` when the target is in `storageTargets` (roadmap CLI-81). Then `changes(since)` and `watchStorageChanges()` have each write of a run. For another target, the option `publish` gets one hint for each run.
  
  MINOR (pre-1.0): a run with a write conflict (code 112) tries again in place before it gives way. This is a changed default for each view. Before 1.0.0, a changed default raises the MINOR. The other parts are new optional options.
  
  - The new option `storageTargets` names the targets in a stored form, by the name of the target collection. Give a storage, a stored form, or `{ target, storagePartitionOf }` (the new types `ViewStorageTarget` and `ViewStorageTargetEntry`). A function `(collection) => entry | undefined` also works: the materializer uses it at each run, and keeps the storage that it made for the same form. The materializer writes with its own database. It takes the form, the counters, `writeLease` and `maxTombstones` of a storage.
  - The materializer encodes each row as a write of the storage does. A row gets `_key`, `_seq`, `_ord` and the partition fields of the form. It also gets `_kid`, `_kpf` or `_json`. The fields of a storage in a row of the result do not go into the target. Thus `_json` comes from the content of the row, and each row has its own `_key`, `_kpf` and `_ord`.
  - The id of a row is `storageRowIdOf(_id)` (new option). The default, the new export `defaultStorageRowId`, keeps a text as it is. It gives another value its relaxed Extended JSON text, for example `"null"` and `"5"`. Two rows of a result with the same id are an error of the view. A row also gets the partition field of the materializer, so a view that reads the target finds it.
  - A run compares each row with its stored document, without the numbers. A row that did not change writes nothing, and a tombstone is not written again.
  - A run takes pending numbers of the storage after its reads, writes with them in its transaction, and ends them after the commit. A late run moves to new numbers, so a reader of `changes(since)` misses no row. The transaction does not write the counters.
  - The numbers are not noted as writes of this process. Thus a watcher of the target with `ownWrites: "skip"` publishes a hint for each write of a run, and has no raw write to adopt.
  - A row that the result does not have becomes a tombstone, and the prune of the storage raises the floor of the change log. A document that tells no id becomes a tombstone without `_key`.
  - A run that writes more than `maxTransactionRows` rows writes in place in groups, under its lease. A run also writes in groups when the target has more than `maxTransactionRows` live rows at its start. Its rows have no generation, so `viewFilter()` and `MongoViewStorage` do not read them.
  - The new option `publish` gets the hints of the other targets. Each run that changes rows gives one hint, with the ids of its changed and removed rows. Some runs give a reset hint (`reset: true`): a new generation in groups, an id that is not a text, or more than 10000 ids. The new options `hintTopic` and `rowIdOf` give the topic (default `collectionChangeTopic(view._id)`) and the id of a stored `_id`.
  - **A storage target partition must hold only the rows of this one view.** The run makes a tombstone of each other live document in that partition. A second view of the same target collection and partition of the storage gets the state `errored`.
  - **A target collection gets no images before the change from the materializer.** Turn on `changeStreamPreAndPostImages` on it if raw hard deletes can occur.
  - A transaction with a write conflict (code 112) tries again two times after a short wait on the clock of the materializer. Then the run gives way, and the view runs again after `rewatch`.
  - Fix: the prune of the tombstones of `MongoDocumentStorage` raises the floor of the change log before it deletes the tombstones. Before, a reader far behind could read between the two steps and get a delta without the deletes.
  
  Migration:
  
  - No step for a target that is not in `storageTargets`.
  - Apps need no step, unless one of them uses `ViewMaterializer` with a target in a stored form. One app sets `storageTargets` at its step 8.
  - To move a target to a stored form, add it to `storageTargets` in each materializer of the views. The first pass writes each row as a document of the storage. A row of the older form with the partition of the storage becomes a tombstone. A reader then reads the target through a `MongoDocumentStorage` with the same form.

### Patch Changes

- 9659afd: The `ViewMaterializer` does not lose a change of a view document or of a source that comes at once after `start()`, or during the open of a stream (roadmap O63).
  
  PATCH: a fix, with no change to the API. Before 1.0.0, a fix raises the PATCH.
  
  - The cause: the driver sends the `aggregate` of a change stream only after `watch()` returns. `start()` read the views, and then started the stream of the views without a wait. A change of a view before the stream was open on the server did not reach the materializer.
  - `start()` now waits until the stream of the views is open on the server, and then reads the views. A change between the two reaches both.
  - A run of a view now starts after the streams of its sources are open on the server. A pass after a rewatch also waits for the new stream.
  - The changes of the set of views run one at a time, in the order of the stream. A change of a view during a resync applies after the read of the resync.
  - When a change of a view document replaces a view while its streams open, the run of the old view does not start.
- @procedures/client@0.37.0
  - @procedures/collections@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/collections@0.36.0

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
- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- c9239a5: `MongoDocumentStorage` writes the floor document of its partition at its first write (roadmap O66). A gap of `watchStorageChanges()` then sends a reset hint to each partition with a write through a storage, also without a prune.
  
  PATCH: a fix, with no change to the API. Before 1.0.0, a fix raises the PATCH.
  
  - The floor document has the floor `0`: the change log reads a missing floor as `0` too, so no result of `getChangesSince` changes. The upsert writes only a new document, so the floor of a prune stays.
  - The upsert runs once for each storage, before its first write and outside each transaction. A failure does not fail the write: the next write tries again.
  - `gapPartitions` is necessary only for the partitions that only raw writes wrote.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1
  - @procedures/collections@0.35.1

## 0.35.0

### Minor Changes

- ab54137: `MongoDocumentStorage` can keep the stored form of an app (roadmap CLI-76), and `ViewMaterializer` leaves out the tombstones of its sources (roadmap CLI-79).
  
  MINOR: some default behaviors change. A source document with `_tomb: true` is no longer a row of a view. An item with a key with `$` or a dot below the top level is stored flat, not as JSON text. An item with a partition field of another value is refused. Before 1.0.0, a change of a default behavior raises the MINOR, and the fixed group shares one version.
  
  - The new option `form` takes a `StoredForm`: one object with `storedId(partition, id)`, `idOf(storedId, partition)`, `partitionFields(partition)` and `partitionOf(doc)`. `storage.form` gives it back. The stored `_id` can be a value that is not a text.
  - `partitionFields` gives the fields that name a partition. Each document of the partition has them, and they are the filter of the reads, the change log and the aggregations. A field with the value `undefined` is absent: the filter is `{ $exists: false }`.
  - `partitionOf(doc)` gives the partition of a stored document. A delete event has only `documentKey`, so with another `storedId`, the `_id` must tell the partition, or the collection needs `changeStreamPreAndPostImages`. The storage writes tombstones (replace events with the whole document), so the gap is only for a raw hard delete.
  - `DEFAULT_STORED_FORM` writes the documents of 0.34.0, byte for byte. A test pins this. Its `partitionOf` reads `_part`, else the part of `_id` before U+001F.
  - A source of the `ViewMaterializer` option `storageSources` is a function (the default form) or the new `ViewStorageSource` `{ form, viewPartitionOf }`. The materializer reads the partition of a change without a pre-image with `partitionOf`, from `fullDocument`, else `fullDocumentBeforeChange`, else `documentKey`.
  - The storage keeps its fields (`_key`, `_seq`, `_ord`, `_tomb`, `_kid`, `_kpf`, `_json`) in each form. `DOCUMENT_STORAGE_FIELDS` names them, and `TOMBSTONE_FIELD` names the field of a tombstone.
  - The new `decodeStoredDocument(doc, options)` reads a raw document as the storage reads it: `undefined` for a tombstone, `_json` parsed, the fields of the storage left out, and the id as `_id`.
  - Keys with `$` or dots below the top level, and a top-level key with a dot, stay as they are in the document (MongoDB 5.0 or later). `_json` stays for an item that is not a plain object, a top-level key of the storage or with `$`, a key `__proto__`, and a class instance other than `Date`. An object with a text `$ref` and an `$id` is refused with a `TypeError`: MongoDB gives it back as a `DBRef`.
  - An item can have a partition field with the value of its partition. The write leaves it out and notes it in `_kpf`, and the read gives it back. Another value is refused with a `TypeError`.
  - A document without the fields of the storage is an item. Its id comes from `idOf`, else `_key`. Its item gets the id as `_id`. Its partition fields follow the rule of a written document without `_kpf`: a field with the value of the partition stays out, and a field with another value stays in. So the item has the same form before and after its first write. Its version is `0`, and it comes before the other items, then by `_id`. Its first write through the storage gives it a version and keeps its place. A document whose id neither tells is not an item: the reads and `size()` leave it out.
  - The order of the entries is `_ord`, then `_id`, so the documents from outside the storage (all at the place 0) have a fixed order.
  - `selectorPrefilter(selector, options)` takes the new optional `storedId` and `storageFields`. With `storedId`, a condition on `_id` tests the stored `_id`, so `query()` uses the index of `_id`. A path with a part that starts with `$` does not go in the filter.
  - The docs tell three limits. Write through the storage: a raw write takes no number of the sequence, so a delta does not give it. A raw writer must not hard-delete an item while the storage writes it. On a single server, a precondition of a document without `_seq` does not see a writer outside the storage between the test and the write; a replica set is safe. With `db` and no `client`, a write uses the watermark, also on a replica set.
  - `ViewMaterializer` adds `_tomb: { $ne: true }` to the filter of the sources, so a deleted item of a `MongoDocumentStorage` is not in a view.
  
  Migration:
  
  - Apps: an item with a dotted key or a `$` key below the top level needs MongoDB 5.0 or later. On a 4.x server, the write of such an item fails, because 0.34.0 stored it in `_json` and 0.35.0 stores it flat. An item that is already in `_json` reads as before.
  - A view pipeline reads `"a.b"` as a nested path. A literal dotted key of an item is not reachable there without `$getField`.

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/collections@0.35.0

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
  - @procedures/collections@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/collections@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/collections@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/collections@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/collections@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/collections@0.29.0

## 0.28.1

### Patch Changes

- 345c740: Fixes of the low findings of the second code audit (roadmap O57).
  
  - A scoped pipeline: a first `$match` with `$text` takes the scope filter itself and stays the first stage.
  - A scoped `$search` keeps its stage options (`highlight`, `count`, `sort`, `returnStoredSource`, `scoreDetails` and others) out of the compound operator.
  - `MongoViewStorage.getBatch()` reads the view one time, so its ids and its filter are of one generation.
- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/collections@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/collections@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/collections@0.27.8
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/collections@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/collections@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5
  - @procedures/collections@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/collections@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3
  - @procedures/collections@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/collections@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/collections@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/collections@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/collections@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/collections@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/collections@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/collections@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/collections@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/collections@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/collections@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/collections@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/collections@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/collections@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/collections@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/collections@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/collections@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/collections@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/collections@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/collections@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/collections@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/collections@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/collections@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/collections@0.16.0

## 0.15.1

### Patch Changes

- bce8f5c: New: `MongoViewStorage`, a read-only storage of one materialized view for the collection procedures (roadmap CLI-38). A `ViewMaterializer` writes a big rebuild as a new generation in groups, and then it changes the generation in the status of the view. During the rebuild, a plain query of the target reads the rows of two generations.
  
  Each read of `MongoViewStorage` finds the current generation of the view one time, and reads only its rows (`viewFilter`). Thus `get`, `getAll`, `find`, `changes` and the other reads of the procedures give one whole generation. The key of a row is its text `_id` in the result of the pipeline. Each write rejects with `FORBIDDEN`, because only the materializer writes a target. Collections that are not views keep their storages, and nothing changes for them.
- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/collections@0.15.1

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

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/collections@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/collections@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/collections@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
- Updated dependencies [50d4818]
  - @procedures/client@0.13.2
  - @procedures/collections@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/collections@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/collections@0.13.0

## 0.12.2

### Patch Changes

- Updated dependencies [b6782c0]
  - @procedures/collections@0.12.2
  - @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/collections@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/collections@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/collections@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/collections@0.10.0

## 0.9.2

### Patch Changes

- e192622: New `ViewMaterializer`: materialized views driven by change streams. A view is a document of a views collection, with a pipeline over source collections and a target collection, for one partition. The materializer computes each view again when its sources change, in the order of the dependencies. It keeps the status of each view (`ok`, `errored`, `cycle`).
  
  - The rows of a view are a generation, and the status names the current one. A reader filters with the new `viewFilter(view)`, so it reads one whole generation.
  - A run writes only the rows that changed, and removes the rows that the result does not have, in one transaction. A larger view (`maxTransactionRows`), or a failed transaction, writes a whole new generation in groups. The previous generation stays for `generationGrace`. A pass in groups holds a lease on its view (`passLease`), so two processes can keep the same views. The time options are durations of `@procedures/client`.
  - The stored `_id` of a row carries its partition and its generation: `{ partition, generation, id }` by default (`partitionTargetId`), or the form of the option `targetId`. Two partitions with the same keys share a target.
  - Targets from an older materializer, with the plain key as `_id`, need no migration step. The first pass of each view replaces the rows of its partition.
  - Each pipeline goes through `scopePipeline` by default. It reads only its partition, in its sources, and the current generation of a target.
  
  The jobs of CI with a replica set start MongoDB with the test commands, for the failpoint tests.
- 054ba7d: `ViewMaterializer`: a change reaches only the views of its partition when the partition is known (roadmap CLI-37). The filter only removes work: a change whose partition is unknown reaches the views of each partition, as before.
  
  - A delete has no document in its change event. Its partition comes from the pre-image, when its collection has `changeStreamPreAndPostImages`.
  - The new option `storageSources` gives, for a collection of `MongoDocumentStorage`, the function from the storage partition (at the start of the id) to the partition of the views. `identityPartition` is for two partitions that are the same.
  - With pre-images, an update that moves a document to another partition also reaches the views of its old partition.
  - Without pre-images, a replace and an update of the partition field reach the views of each partition, as a delete does. The document can leave any partition.
  - With `sourceFields`, the keys of an update are paths with dots: a `$push` (`tags.3`), a `$set` of `a.b`, a removal or a truncated array. Each key counts at the field, under it or above it, and the positions in arrays do not count (`lines.0.price` is `lines.price`). An update of the partition field starts a pass too.
- @procedures/client@0.9.2
  - @procedures/collections@0.9.2

## 0.9.1

### Patch Changes

- d7ad24e: New `MongoDocumentStorage` (roadmap CLI-24): a `CollectionStorage` over MongoDB. It has flat documents, a change log with tombstones for an exact `getChangesSince()`, versions (`versionOf()`), queries in the database (`query()`), `patch()` and partitions (`forPartition()`).
  
  On a replica set, each write is a transaction with its numbers. On a single server, a watermark of the pending numbers keeps the log exact, and a late write moves its documents to new numbers. An id cannot have the character U+001F, and each write filter has the partition. It passes the `CollectionStorage` contract on MongoDB 7. `MongoStorage` keeps its `{ _id, data }` documents. CI has a MongoDB job, and the coverage job starts the storage tests on MongoDB.
- 28d82c9: The time options of the new storage APIs take a `Duration` of `@procedures/client`, as the other time options of the client do (roadmap R11). A plain number is a `TypeError`.
  
  - `MongoDocumentStorage`: the option `writeLease` (default `seconds(60)`) replaces `writeLeaseMs`.
  - `MongoDocumentStorage.aggregate()` and `PipelineLimits`: `maxTime` (default `seconds(10)`) replaces `maxTimeMS`. `DEFAULT_PIPELINE_LIMITS` has `maxTime`.
  
  These APIs are new in this release, so no released code changes. The procedure `mongo.documents.aggregate` keeps its input `maxTimeMS` in milliseconds: the wire keeps milliseconds.
- 3b2ddcd: New `scopePipeline()`: the guard of an aggregation pipeline over shared collections. The filter of the scope goes on each read of the pipeline and of its sub-pipelines. The pipeline reads and writes only the collections of the scope. Only the document stages of `ALLOWED_PIPELINE_STAGES` pass. `$out` and the JavaScript operators of the server are refused, and `$merge` needs a stamp. New `boundPipeline()`, `cutResults()` and `isTimeLimitError()` give the limits of time and size.
  
  New `MongoDocumentStorage.aggregate()`: a read-only pipeline on the items of the partition, with these limits.
- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/collections@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [0dd1c86]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/collections@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/collections@0.8.1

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
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/collections@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [5837c2d]
- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/collections@0.7.0
  - @procedures/client@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/collections@0.6.0

## 0.5.0

### Minor Changes

- bc74091: After `close()`, each operation of `SqliteStorage` and `MongoStorage` rejects with an error that says "closed", and a second `close()` does nothing. Before, `SqliteStorage.flush()` and an empty batch resolved after `close()`, and `MongoStorage` kept working.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
- Updated dependencies [bc74091]
- Updated dependencies [89481b0]
  - @procedures/client@0.5.0
  - @procedures/collections@0.5.0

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
- Updated dependencies [0abf2ec]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/collections@0.4.0

## 0.3.0

### Minor Changes

- c799cdd: `HybridStorage` cannot lose data (roadmap R2). A sync gets the ids of the remote items from the new `getEntries()` of a storage (the collection procedure `collections.<name>.entries`), or else from `keyOf`. A remote item without a key stops the sync with `MissingKeysError` before any change: before, such a list emptied the local cache. A write-through that the remote cannot take waits in the queue and throws `PendingWriteError`, and a timer sends the queue. A write that the remote refuses is undone in the local cache. A full queue refuses a write with `QueueFullError`: before, it dropped the oldest operation. A second try of a write replaces its queued operation. A write-through sends the older queued operations first. The reads wait for the first sync.
- 3aa6495: Four procedures (roadmap R44). `mongo.documents.distinct` gives the distinct values of a field. `mongo.documents.bulk` sends `insertOne`, `updateOne`, `updateMany`, `deleteOne` and `deleteMany` operations in one request, in order by default. An empty filter of an update or a delete needs `confirm: true`. `mongo.documents.explain` gives the plan of a find or an aggregation, and refuses `$out` and `$merge`.
  
  `mongo.watch` gives the changes of a collection or a database as a stream without an end. The stream closes when the reader stops or the call aborts. A change stream needs a replica set. The type `BulkOperation` also has `BulkUpdateMany` and `BulkDeleteMany`.
- 89d8a4a: Three procedures only read now (CAP-1, CAP-2, CAP-3, roadmap R7), so a read-only session (`mark mcp --read-only`) serves them. `db.query` refuses a statement that changes data (`PRAGMA query_only`), and the file keeps its bytes. `mongo.documents.aggregate` refuses `$out` and `$merge`, also in the pipelines of `$facet`, `$lookup` and `$unionWith`. `logs.query` gives no entries for a missing file or table, and does not make them.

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
  - @procedures/collections@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/collections@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/collections@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/collections@0.2.1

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
  - @procedures/collections@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
