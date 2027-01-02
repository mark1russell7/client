# @procedures/media

## 0.77.5

### Patch Changes

- 8584090: The store of the entry `./store` has the method `has(id)`, and its type is the new interface `CheckedMediaStore`. The method tells if the store has the record and each chunk of a complete file, and it reads no chunk. It also operates over a byte store that only reads, so a host can check a snapshot of a backup with no restore. Each call gives a span `media.has` and a point of the histogram `procedures.media.duration`. No procedure uses the method.
- Updated dependencies [cfec49f]
- Updated dependencies [f6b75ec]
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/fs@0.79.1
  - @procedures/json@0.78.0
  - @procedures/client@0.77.7

## 0.77.4

### Patch Changes

- 66272ef: The entry `./upload` has `limitCalls()`: a time limit for each call of an upload. A browser has none, so a call with no answer stopped an upload with no word.
  
  - A call at its limit ends with a `MediaCallTimeout`. `uploadMedia()` makes a new try, and it sends only the missing bytes again.
  - The limit of a chunk or a status starts at 60 seconds. Each lost call doubles it, up to 240 seconds for each open chunk. Each other call has at least 150 seconds. The limits and the clock are options.
  - The counter `procedures.media.upload.timeouts` counts these calls by procedure. The package root exports its name. Each one is a WARN log record in the trace of the upload.
  
  PATCH: new exports, before 1.0.0. An upload that does not use the function operates as before.
- Updated dependencies [e1c092a]
  - @procedures/client@0.77.6

## 0.77.3

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.77.2

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.77.1

### Patch Changes

- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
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
  - @procedures/store@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/fs@0.77.0
  - @procedures/store@0.77.0
  - @procedures/json@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/store@0.76.6
  - @procedures/json@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/fs@0.76.5
  - @procedures/json@0.76.5
  - @procedures/store@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/fs@0.76.4
  - @procedures/store@0.76.4
  - @procedures/json@0.76.4

## 0.76.3

### Patch Changes

- 105a502: The new entry `@procedures/media/shelf` keeps the open uploads of a page that sends the files itself, for example in parts to a cloud store.
  
  `uploadShelf({ database })` keeps each upload with its files and the ETag of each part in IndexedDB. A new page then sends only the missing parts, and a second tab waits for the lock of the upload.
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/store@0.76.3
  - @procedures/json@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/store@0.76.2
  - @procedures/json@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/store@0.76.1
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
- 410ed5c: A second copy of a media store. The new entry `@procedures/media/copy` copies each complete file and each document to a second blob store of `@mark1russell7/backup` (`copyMedia`). It checks the SHA-256 of each file in both copies (`verifyMedia`), and it writes a lost or bad file from the other copy (`repairMedia`). `createMediaCopyModule` gives the procedures `media.copy`, `media.verify` and `media.repair`, and `mediaCopyLoop` gives the scheduled run. A round fails while one copy has a lost or bad file. Each step has a span, a point of `procedures.media.copy.duration` and a log record of a failure.
  
  A patch: a feature before 1.0.0.
- 410ed5c: An upload goes on after a reload of the page or a lost network. The new entry `@procedures/media/resume` keeps each open upload in IndexedDB (`uploadKept`, `indexedDbUploadJournal`), and `keepUploadsGoing` goes on with it at the load of the page and when the network is back. It sends only the chunks that the store does not have. `uploadMedia` has the new options `start`, `onStored` and `network`: a try with no network does not count. Each upload has a span, a duration, a count of its bytes and a log record of a failure.
  
  `@procedures/store/indexeddb` exports `IdbStoreConnection`, one object store in its own database for a package with its own records.
  
  A patch: a feature before 1.0.0.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/store@0.76.0
  - @procedures/json@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/client@0.75.1
  - @procedures/json@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: Procedures for the keys and the files of a store, and queries over the files of a store that keeps no tables.
  
  - `datastore.key.scan`, `datastore.key.set` and `datastore.key.add` list keys by their start, write a key with a time limit, and count.
  - `datastore.bucket.read`, `put`, `versions`, `delete`, `restore` and `sweep` do the special operations of a bucket. The option `uploadsOf` lets a bucket take a complete upload of `@procedures/media`.
  - A query over the files of a folder or of a store with the S3 interface filters, sorts, counts and links in the core. Before, the store refused it.
  - The right `tables.read` of an app permits the reads of keys and buckets, and `tables.write` permits their writes.
  - `decodeBase64` of `@procedures/media` takes a text of more than 4 MiB. Before, it ran out of stack.
  
  A patch: new procedures and corrections, with no breaking change before 1.0.0.
- b81996c: The new entry `@procedures/media/text` gives the text of a stored file: a PDF, an office document, a web page or a text file.
  
  - `fileTextReader()` reads each file in a worker thread with a limit of time and memory. A bad file stops only the worker.
  - A host gives the reader in the new option `texts`. The module then has `media.text`, or `media.ref.text` for a host with `holders`.
  - A text has the same read rule as the bytes of its file.
  - Each call gives a span and a point of `procedures.media.duration` with the state of the text.
  - `unpdf` is an optional peer. With no `unpdf`, a PDF gives the state `none`.
  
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
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/json@0.75.0
  - @procedures/fs@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/fs@0.74.1
  - @procedures/json@0.74.1

## 0.74.0

### Patch Changes

- b161e9f: A table column of the type `file`: a cell holds media documents.
  
  - A cell of the type `file` is a list of names of media documents. The datastore refuses each other value.
  - The procedures `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes. The rights of a file are the rights of its row. The host gives them with the new option `files` of `createDatastoreModule`.
  - The new entry `@procedures/datastore/file-cell` is the client part: the upload after a drop, the value of the cell, the read of a file, and the types that a page can open.
  - The store of `@procedures/media/store` has the method `open`. It gives the status of a document to a host with no owner token.
  - `@procedures/browser` exports `CdpConnection`, for a test that drops a file or clicks.
  - The right `tables.read` of an app permits the two new procedures.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 908a648: A file reference that any document can hold, and the read of the file through the document.
  
  - A document of any type holds a stored file as the value `{ "$file": <id> }`, with the optional fields `type` and `name`. `findMediaRefs` examines each reference of a document, and `mediaRefAt` gives the reference at a JSON Pointer.
  - The new option `holders` of `createMediaModule` gives a holder for each kind of document. With it, the module has the read procedure `media.ref.read` in place of `media.read`. A reader gets the bytes only through a document that references the file, with the rights of that document.
  - Each call of `media.ref.read` gives a span, a point of `procedures.media.duration`, and a log record for a failure.
  - `pages.change` refuses a bad file reference in the props or the rows of a block. `pageMediaHolder` of `@procedures/pages` gives the holder of the pages.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 20898a9: The entry `./upload` has `mediaIdOf(read, options)`: the id of a file from its bytes in parts. A browser can hash a large file, and it holds one part of 512 KiB at a time.
- 20898a9: The byte ranges of a file use the integer range set of `@mark1russell7/collections`. The exported functions and their results are the same.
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
  - @procedures/fs@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/json@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
  - @procedures/json@0.72.0
  - @procedures/fs@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/json@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/json@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/json@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/json@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/json@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/fs@0.71.0
  - @procedures/json@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/json@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/json@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/json@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/json@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/json@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/json@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/json@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/json@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/json@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/json@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/fs@0.70.1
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
  - @procedures/fs@0.70.0
  - @procedures/json@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/fs@0.69.10
  - @procedures/json@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/json@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/json@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/json@0.69.7

## 0.69.6

### Patch Changes

- 573f333: A host of media documents for many users gets two new parts: its own rules, and the drop of old uploads.
  
  - `mediaProcedures(store, { before })` and `createMediaModule({ store, before })` take the hook `before(ctx, call)`. It runs before each call, with the context of the call (its metadata and its path) and the call (the procedure and its input). A throw refuses the call before the store. A host checks its own rules here, for example the caller of `media.put`.
  - `mediaStore()` gives a `ManagedMediaStore`, with two new methods. `dropDocument(name, token)` removes a document and the uploads of its owner. The bytes of complete files stay. `sweep(olderThanMs)` removes each upload with no write for that time, and the parts that a crash left with no upload.
  - The record of each upload keeps the instant of its last write. The new option `clock` of `mediaStore()` gives the clock (a `WallClock` of `@mark1russell7/algebra`). A sweep gives the current time to a record of an earlier version, and measures from it.
- @procedures/client@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/json@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/json@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/json@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/json@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/json@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/json@0.69.1

## 0.69.0

### Minor Changes

- 0576c11: `@procedures/media` binds each upload to its owner. A name of a document is not a secret, so the procedures do not trust it as one.
  
  - `media.put` gives an owner token. For a new name, the store takes the `token` of the input, or makes 32 random bytes in hex.
  - `media.chunk`, `media.status` and `media.want` take the field `token`. A document with an owner needs it. A put that replaces the document needs it too.
  - A wrong or missing token gives the new code `NOT_OWNER`. An unknown name gives the same code, so the answer does not tell if a name exists.
  - The store of `./store` keeps only the SHA-256 of a token. Each owner has its own upload of a file, so a bad chunk drops only the parts of its owner.
  - `media.read` does not change. The host guards it.
  - `uploadMedia` sends the token on each call. Its option `token` resumes an upload in a new process, and its result gives the token. The root and `./upload` export `createOwnerToken`. The root exports `isOwnerToken`.
  - A document of an earlier version has no owner. It takes calls with no token until its next put.
  
  The version is a MINOR: before 1.0.0, a breaking change raises MINOR. A caller that sends no token gets `NOT_OWNER` for a new document. The store of `./store` gives `NOT_OWNER` in place of `NO_DOCUMENT` and `NO_UPLOAD`. A host with its own `MediaStore` gets the token as a new last argument.
  
  Migration:
  
  - A client that uses `uploadMedia` changes nothing. To resume after a restart, make a token with `createOwnerToken()`, keep it, and give it as `token`.
  - A client that calls the procedures directly keeps the `token` of the answer of `media.put`, and sends it with each `media.chunk`, `media.status` and `media.want`.
  - A client that acts on `NO_DOCUMENT` or `NO_UPLOAD` acts on `NOT_OWNER`.
  - A host with its own `MediaStore` reads the new argument `token` of `putDocument`, `putChunk` and `status`, and gives `token` in the answer of `putDocument`.

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/json@0.69.0

## 0.68.19

### Patch Changes

- bc8bd4f: `@procedures/media` has the upload procedures of media documents (MD1 step 3). A host gives a store to `createMediaModule({ store })`.
  
  - `media.put` checks a document and keeps it at once. It gives the ids of the files whose bytes the store does not have.
  - `media.want` gives the ids of the files of a stored document that the store does not have.
  - `media.chunk` keeps the bytes of one file at an offset, as base64 text. Chunks go in parallel and in any order. After a cut, the client sends only the missing ranges. After the last byte, the store checks the SHA-256 of the file. A wrong hash refuses the file and drops its bytes.
  - `media.status` gives a stored document with the state of each file from the store, and the ranges of the bytes that it has.
  - The new entry `./store` has `mediaStore(blobs)`: the store over a blob store of `@mark1russell7/backup` (a folder, the memory or the S3 API). A complete file is a record of chunks of backup.
  - Backup has no resumable write. Until it has one, the store keeps the parts of a file as refs, and gives them to `putChunks` after the check of the hash.
  - Each procedure declares its effects on the resource `media`. The procedures are not MCP tools, and `mediaModule` with no store has no procedures.
  - The root and `./module` stay browser entries. Only `./store` imports backup.
  
  The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. `registerMediaProcedures` gets an optional second parameter, and no export changes.
- f9cccef: `@procedures/media` can read a stored file, and has an upload helper for a client.
  
  - `media.read {id, offset?, length?}` gives a range of the bytes of a complete file as base64 text, at most 4 MiB in one call. Its effects are a read of the store. A file that is not complete gives `NOT_COMPLETE`, an unknown id gives `NO_FILE`, and a range past the end gives `BAD_RANGE`.
  - `MediaStore` has the optional method `read(id, offset?, length?)`. A store without it gets no `media.read`. `mediaStore(blobs)` gives a `ReadableMediaStore`, and it reads only the blob chunks of the range. The root exports `MAX_READ_BYTES` and the types `MediaReadResult` and `ReadableMediaStore`.
  - The new entry `./upload` has `uploadMedia(call, {name, document, bytesOf, chunkBytes?, parallel?, tries?, signal?, onProgress?})`. It operates in a browser and in Node.js. `call` is a function that calls a procedure, so the helper has no transport.
  - The helper sends the document, then the missing ranges of each file, several files in parallel. After a cut, it waits for a backoff of `@mark1russell7/service/backoff`, reads `media.status` and sends only the missing ranges. A wrong SHA-256 stops the upload with a `MediaUploadError` with the code `BAD_HASH`, with no new try.
  - The package depends on `@mark1russell7/service` for the backoff and the clock. These two entries operate in a browser.
  
  The version is a PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The method `read` is optional, so a host with its own `MediaStore` changes nothing. The type `MediaStoreErrorCode` gets three codes.
- @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/json@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/json@0.68.18

## 0.68.17

### Patch Changes

- 5953130: A new package, `@procedures/media`: the pure core of media documents. A media document is a small JSON record (`$data`) with a table of its files (`$media`).
  
  - Each file has an id (the SHA-256 of its bytes), a JSON Pointer into `$data`, a type, a size and a state: `pending`, `partial`, `complete`, `embedded` or `linked`.
  - `checkMediaDocument` gives each problem of a document with its path. `assertMediaDocument` throws a `MediaDocumentError`.
  - `addMedia`, `embedMedia`, `linkMedia`, `withReceived`, `missingIds` and `stripMedia` change a document and plan the files that a store must get.
  - `planChunks`, `missingRanges`, `addRange` and `normalizeRanges` plan the transfer of a file in byte ranges, so a transfer continues after a cut.
  - `encodeBase64` and `decodeBase64` accept only the canonical text of RFC 4648. These two functions move to `@mark1russell7/text` later.
  - The root entry has no Node.js import, and `client.browser` names it for the browser check. The package has no procedures yet.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new package changes no other package.
- 4c88cbe: The package is public again after its first publish (0.68.15). The release workflow publishes it from now on, with provenance.
- @procedures/client@0.68.17
  - @procedures/json@0.68.17
