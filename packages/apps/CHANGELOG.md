# @procedures/apps

## 0.77.2

### Patch Changes

- Updated dependencies [7506b23]
- Updated dependencies
  - @procedures/datastore@0.79.0
  - @procedures/client@0.77.4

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
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [663d132]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/datastore@0.78.0

## 0.77.0

### Patch Changes

- 06c78a4: Add the procedure `apps.checkInstructions` and its function `instructionsProblem`: the check of a text of instructions that has no manifest. It has the rule of the field `instructions` of `app/1`, and gives the problem in words. The family `apps` of `@procedures/access` has the new procedure as a read.
- Updated dependencies [06c78a4]
- Updated dependencies [4672d55]
- Updated dependencies [4672d55]
  - @procedures/access@0.77.0
  - @procedures/datastore@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- Updated dependencies [8876a02]
  - @procedures/access@0.76.6
  - @procedures/datastore@0.76.6
  - @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: Apply a long list of changes in less time. The apply keeps the keys of each list, and does not make them again for each change.
- 539495b: Add the procedure `apps.nextSteps`: two or three changes that a person can ask an agent for, from the manifest and the saved workflows, with no call of a model.
- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [539495b]
- Updated dependencies [539495b]
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [d00f877]
- Updated dependencies [d00f877]
  - @procedures/access@0.76.5
  - @procedures/datastore@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [694fe81]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/datastore@0.76.4
  - @procedures/client@0.76.4
  - @procedures/access@0.76.4

## 0.76.3

### Patch Changes

- 105a502: An app has a style and instructions, and a host gets its next steps and its visuals.
  
  - The `app/1` manifest has two new optional fields: `theme` and `instructions`. The check, the changes and the diff know them. A manifest with neither field stays the same.
  - `themeTokens` joins the custom properties that a host gives to the choices of a theme.
  - `nextSteps` gives two or three changes that a person can ask an agent for, with no call of a model.
  - `@procedures/apps/visuals` has the bar chart, the line chart and the table as records of the catalog of splay.
- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/access@0.76.3
  - @procedures/client@0.76.3
  - @procedures/datastore@0.76.3

## 0.76.2

### Patch Changes

- Updated dependencies [473c168]
- Updated dependencies [4342007]
  - @procedures/datastore@0.76.2
  - @procedures/access@0.76.2
  - @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- Updated dependencies [64acfc1]
- Updated dependencies [64acfc1]
  - @procedures/datastore@0.76.1
  - @procedures/access@0.76.1
  - @procedures/client@0.76.1

## 0.76.0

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
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/datastore@0.76.0
  - @procedures/access@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
- Updated dependencies [8fe605e]
  - @procedures/datastore@0.75.1
  - @procedures/access@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The rights of an app, and the check of a call against them, have one home: the new entry `@procedures/access/app-rights`.
  
  - The entry has `APP_FAMILIES`, `APP_RIGHTS`, `rightOfProcedure`, `rightsOfCall`, `permitsProcedure`, `proceduresOfRights` and `exposeOfRights`. `@procedures/apps` exports them from there, and it has no copy.
  - `refusalOfCall` gives the reason why the rights do not permit a procedure, or undefined. A host gives the names of the procedures that it opens, and each other procedure is refused.
  - `rightsOfProcedures` gives the rights that a list of procedures needs. So a host gives only its procedure names, and has no map from a procedure to a right.
  - `readRights` gives the rights that only read, for a call that writes nothing.
  - The family `workflows` has the procedures of a host for its saved workflows. `workflows.list`, `workflows.read` and `workflows.readRun` need `workflows.read`. `workflows.save`, `workflows.remove` and `workflows.run` need `workflows.write`.
  - The browser can use the entry: it has no I/O.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. No release has the names that move.
- a631fca: The code parts of an app are in `app/1`: the components and the procedures of an app of its own, with their checks.
  
  - `components` and `procedures` are two optional fields of the manifest. Each item names a module in the folder of the app and an export of it.
  - `checkApp` has six new problem codes: `code-form`, `code-place`, `code-name`, `code-link`, `code-props` and `code-needs`. A call of a handler needs a right in `needs.rights`.
  - `checkApp` and `apps.check` take two facts of the host. `source` tells if the app is in a folder or saved, and `open` names the procedures that the host opens. A saved app has no code part.
  - `readCode` gives the code parts with their defaults, or their problems. `rightsOfHost` and `operationWrites` are the two rules that a host shares with it.
  - `apps.describe` gives the names of the components and of the procedures.
  - The changes of a manifest know the two lists. A rename of an operation also renames it in the code parts.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. A manifest with no code part gives the same problems as before.
- ca69b03: The engine of the saved apps is in the new entry `@procedures/apps/engine`. A host gives a store and the model of its workspaces, and gets the procedures.
  
  - `createAppsModule` gives the pure procedures and `apps.list`, `apps.read`, `apps.save`, `apps.history`, `apps.propose`, `apps.decide`, `apps.publish`, `apps.unpublish`, `apps.remove`, `apps.removed` and `apps.restore`. `createAppEngine` gives them as plain functions.
  - An agent proposes, and a person decides. A reader sees only the live version. A publish names each new need of the app.
  - Each write is one commit of the store over the number of the record that the engine read. After a lost race, the engine reads and decides again.
  - A store that fails, or that gives no answer in its time budget, gives `STORE_FAILED` or `STORE_TIMEOUT` with no text of the store.
  - The new entry `@procedures/apps/datastore` gives a store of the apps on a datastore of `@procedures/datastore`.
  - Each call of the store has a span `apps.store` and a point of the histogram `apps.store.duration`. The counter `apps.call.refusals` counts the refusals.
  
  The root entry and the entry `./module` keep the same procedures. A patch: the rule for 0.x gives a PATCH for a new feature.
- a631fca: One catalog, one language of changes and one capability list for a store of any shape.
  
  - A catalog can have the collections `namespaces`, `containers`, `fields`, `keys`, `indexes`, `rules` and `relations`. A container has the shape `document`, `key`, `file`, `graph` or `graphql`. A catalog with tables only stays as it was.
  - The rules S1 to S6 check the new records. `SHAPE_FORMS` tells as data what each shape permits.
  - The changes `add-record`, `edit-record`, `rename-record`, `move-record` and `drop-record` operate on each shape, with versions, proposals and undo.
  - The capability list has 43 lines. The new groups are `transaction`, `define`, `key` and `file`.
  - `Datastore.keySpace` and `Datastore.bucket` give the keys and the files of a container. The memory adapter keeps them.
  - A table follows its records of `keys` and `rules`. SQLite and MongoDB make a unique index for each key.
  - `Datastore.change` refuses a change whose definition line has the level `none`. The refusal names the line.
  - The procedure `datastore.catalog.needs` gives the capabilities that typed changes need. The right `tables.read` of an app permits it.
  - The contract suite has a case for each line, and `capabilityTable` writes a table from the results.
  
  A minor: a breaking change before 1.0.0.
  
  - An adapter of a different package must add the new lines to its capability list.
  - The refusal of a batch can name `one-record` or `one-container` in the place of `commit`. It names the smallest level that holds the batch.
  - `CATALOG_OF_CATALOG` has ten tables in the place of three.
- a631fca: A person can change the definitions of a store as a text in the GraphQL schema language, in SQL or in JSON Schema.
  
  - The procedure `datastore.catalog.fromText` gives the plan of a text: the typed changes, their words, their undo and the capabilities that they need. The same change in the three languages gives the same typed changes.
  - A wrong text gives each problem with its line, its column and its reason.
  - `datastore.catalog.toText` writes a catalog as a text, and names the parts that the text does not show.
  - The entry `@procedures/datastore/definition-text` has `planOfText` and `textOfCatalog` with no procedure.
  - The right `tables.read` of an app permits the two procedures, because they are pure.
  
  A minor: new procedures and a new entry. `jsonc-parser` is a new dependency.
- a631fca: Documents in tables, and one query for documents in each store.
  
  - `documentMapping` gives the mapping of a container of documents to tables, as data. A list becomes a child table with its order, or a JSON column. A person can change the choice of each field.
  - `rowsOfDocument` and `documentOfRows` are the two directions. No value is lost: a value that no typed cell holds stays in a JSON column of its row. The mapping names each such case.
  - `mappedDocuments` keeps the documents of a container in a store with tables. One commit writes all rows of a document.
  - `Documents.query` takes a `document-query/1` document: the steps of `query/1`, with paths into nested fields and steps over lists. MongoDB does it as one pipeline, and the mapping changes it to one `query/1` for a store with tables.
  - The capability `nested` has a contract case. The level is `store` for MongoDB and `core` for the memory adapter.
  - The entry `./testing` has `runDifferential`: random definitions, documents and queries on each store, with the core as the judge. `shownDifferences` checks the known differences of a capability list.
  - The new procedures are `datastore.document.query`, `datastore.document.map` and `datastore.document.unmap`. The right `tables.read` of an app permits them.
  
  A minor: a breaking change before 1.0.0.
  
  - The interface `Documents` has the new method `query`, so a different implementation of it must add the method.
  - A list with the level `store` for `nested` needs the method `query` in the documents of its adapter.
- a631fca: Documents with nested fields, rules, keys, indexes and limits, in MongoDB and in memory. Graphs with kinds of nodes and edges, in the graph adapter.
  
  - `Datastore.documents` gives the documents of a container of the shape `document`: `get`, `set`, `delete`, `list`, `search`, `span` and `indexes`.
  - The core checks each document with the fields and the rules of the catalog. The MongoDB adapter also makes a validator, so MongoDB refuses a bad document of a different program.
  - A key and an index can name nested fields. An index of the kind `text` finds documents by their words.
  - A container can have a time limit, and the new settings `sizeLimit` and `timeField`. MongoDB keeps them as a TTL index, a capped collection and a time series collection.
  - `Datastore.change` makes, changes and drops these definitions. A stricter change names each document that breaks it.
  - `Datastore.graph` gives the nodes and the edges of a container of the shape `graph`. Each kind has its fields, rules, keys and indexes, and a relation permits a kind of edges between two kinds of nodes.
  - The capability list has 59 lines. The new groups are `document` and `graph`, and the contract suite has a case for each line.
  - The procedure `datastore.store.change` changes the definitions of an open store. The procedures `datastore.document.search`, `datastore.document.span` and `datastore.document.indexes` read its documents and its indexes. The procedures `datastore.graph.*` read and write its nodes and edges. A host gives its open stores with the new option `openStoreOf`.
  - The right `tables.manage` of an app permits `datastore.store.change`. `tables.read` permits the reads of documents and graphs, and `tables.write` permits `datastore.graph.set` and `datastore.graph.delete`.
  
  A minor: a breaking change before 1.0.0.
  
  - An adapter of a different package must add the new lines to its capability list.
  - A `GraphStore` of a different package must add the new method `page`.
- a631fca: Each store answers GraphQL.
  
  - The procedure `datastore.graphql.schema` gives the GraphQL schema of a store: types, filters, links and mutations from its catalog.
  - `datastore.graphql.query` and `datastore.graphql.mutate` answer a request. Each list is a `query/1` document, so GraphQL and SQL have one planner.
  - The new option `graphqlOf` of `createDatastoreModule` gives the open store of a caller, with the decision `may` about each table and each column. A part that the caller cannot read is not in the schema and not in an answer.
  - A request has limits of its depth, its fields, its rows and its tokens. A request above a limit is refused with a code.
  - The entry `@procedures/datastore/graphql-face` has `graphqlSchemaText` and `runGraphql` with no procedure.
  - The right `tables.read` of an app permits the schema and the query, and `tables.write` permits the mutation.
  
  A minor: new procedures, a new option and a new entry. `graphql` is a new dependency.
- a631fca: Read the definitions of a store that exists, find drift, and change a live store by a plan.
  
  - The new entry `@procedures/datastore/import` makes catalog records from the definitions of a store. `driftOf` gives each difference between a catalog and its store, with the two values.
  - The new entries `./import/sqlite` and `./import/mongo` read a SQLite file and a MongoDB database. The fields of a collection come from its documents, with the share of each one.
  - The new entry `@procedures/datastore/migrate` makes a plan of typed changes: the rows, the lost values, the locks and the way back of each step. The run stops, goes back, and tells the state of each step.
  - `Datastore.change` has the options `base` and `dryRun`. `Datastore.definitions` reads the definitions in the store.
  - A fault of the connection is a `StoreFault` with one code, a reason for a person and the field `retryable`. The first error is in `cause`.
  - A change of the catalog can start again after a fault. When only the answer is lost, the change gives success.
  - The procedures `datastore.store.import`, `datastore.store.drift`, `datastore.migration.plan` and `datastore.migration.run` are for the owner of a store. The host gives the store with the new option `ownerOf`.
  - The right `tables.manage` of an app permits the four procedures.
  
  A minor: a breaking change before 1.0.0. A call that loses its connection gives a `StoreFault` in the place of the error of the driver. A caller that reads the code of the driver must read `cause`.
- a631fca: Keys and files in real stores, and one set of operations for the records of each shape.
  
  - `Datastore.data` gives `get`, `list`, `write`, `patch`, `delete`, `writeMany` and `stream` for a table, a container of keys and a container of files.
  - `Datastore.transact` does many writes at a level: `one-record`, `one-container`, `commit`, `snapshot` or `serial`. A store without the level refuses the call before the first write, with the reason.
  - The new adapters are `./redis` (Redis and Valkey), `./etcd`, `./folder` and `./s3`. The SQLite adapter keeps keys too.
  - The named groups of a key pattern are columns of a query over keys.
  - A key space and a bucket have a feed. A bucket has a stream, versions for a write, a grace time for a delete, and a sweep. `fileFromMedia` of the new entry `./blob` puts an upload in a bucket.
  - `S3_PROVIDERS` has the differences of the S3 providers as data.
  - The procedures `datastore.data.get`, `list`, `write`, `patch`, `delete` and `transact` open only the containers that the host gives with the new option `dataOf`. The rights `tables.read` and `tables.write` of an app permit them.
  
  A minor: a breaking change before 1.0.0.
  
  - The capability list has the new lines `key-feed`, `file-swap`, `file-grace` and `file-feed`. An adapter of a different package must add them.
  - The SQLite adapter waits 5 seconds for a lock by default. Before, a second process got an error at once.
- 311b893: One set of operations also for documents, with a bulk write and a stream as procedures.
  
  - `Datastore.data` and `Datastore.transact` take a container of documents. Each write of a document is its own commit, so a transaction of many documents is refused before the first write, with the reason.
  - `Documents.delete` and `StoreDocuments.delete` have the option `expectedVersion`. The capability `document-swap` holds it, and its contract test checks it.
  - The new procedure `datastore.data.stream` gives a container of any shape as a stream of pages. It asks the host for the right before each page.
  - The new procedure `datastore.data.writeMany` writes many records, and gives the count of the records that stay. `writeMany` has the option `onWritten`.
  - The rights `tables.read` and `tables.write` of an app permit the two new procedures.
  
  A patch: new functions and new options, before 1.0.0.
- a631fca: A GraphQL service, an event log, values over time and the files of a bucket answer a `query/1` document, and a table has a search.
  
  - The entry `./graphql` has the import of the schema of a service, and its adapter. The queries are the reads, the mutations are the writes and the subscriptions are the feed.
  - The entries `./events` and `./series` have the adapters of an event log and of values over time. `sinkSeries` reads the metrics of `@procedures/sink`.
  - The entry `./source` has the common part: `importChanges` changes a catalog until it follows a system, and `sourceAdapter` makes an adapter from a source of pages.
  - A container has two new shapes, `event` and `time`. A container of the shape `file` is also a table of a query, with a row for each file.
  - An index has the new kind `vector` with the model of its vectors, and a column has the new type `vector`.
  - `Datastore.search` ranks the rows of an index by words or by the nearest vectors. A vector of a different model gives the refusal `WRONG_MODEL`.
  - Each adapter that keeps tables has the search: memory, SQLite, Postgres, MySQL, MariaDB, MongoDB and the graph. The core does the rank. Thus an open store takes a new index of words or of vectors as a change of its catalog.
  - An index of vectors in a container of documents or in a graph is refused, because only a table has a search by vectors.
  - `StoreAdapter` has the optional methods `select` and `takes`. With them, a store gives only the rows of the plain conditions of a query. `explain` names the program that does each condition.
  - The new procedures are `datastore.search` and `datastore.catalog.fromGraphql`. The host option `searchOf` gives the search. The right `tables.read` of an app permits them.
  
  A minor: a breaking change before 1.0.0.
  
  - The capability list has the four new lines `vector`, `event-rows`, `time-rows` and `type-rows`. An adapter of a different package must add them.
  - An adapter with a level for `define-index` must have a level for `search`.
  - A refusal can have the new codes `READ_ONLY`, `WRONG_MODEL` and `WRONG_INDEX`.
  - `CATALOG_OF_CATALOG` has the new column `model` for an index.
- 05a2b6a: The special definitions of an SQL store, a text in its own language, and an adapter of DuckDB.
  
  - The collection `features` of a catalog has the views, kept views, checks, generated columns, sequences, indexes, partitions, triggers and routines of an SQL store. `Datastore.features` reads them, and a change makes them.
  - The adapters of SQLite, Postgres, MySQL and MariaDB keep the features. A different store gives the reason in its capability list.
  - `Datastore.native` takes a text in the language of the store. A read has a session that the store holds to reads. A write needs the right of the host and a confirm text. The host gets a record of each run.
  - The new entry `@procedures/datastore/duckdb` keeps tables in DuckDB, and reads Parquet, CSV and JSON files as tables. The caller installs `@duckdb/node-api`.
  - The new procedures are `datastore.feature.list`, `datastore.native.read` and `datastore.native.write`. The right `tables.read` of an app permits the first one, and `tables.manage` permits the other two.
  - A speed gate holds the extra time of a read, a write and a page on SQLite and MongoDB.
  
  A minor: a breaking change before 1.0.0. The capability list has 13 new lines, so an adapter of a different package must add them.
- Updated dependencies [a631fca]
- Updated dependencies [b1c6fae]
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [311b893]
- Updated dependencies [311b893]
- Updated dependencies [9562742]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [311b893]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/access@0.75.0
  - @procedures/client@0.75.0
  - @procedures/datastore@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- 4395c07: The changes of an `app/1` manifest, in the new entry `@procedures/apps/changes`.
  
  - `AppChange` is a typed change: `set`, `add`, `remove`, `edit` or `rename`. Each change holds the value before it and the value after it.
  - `applyAppChanges` applies the changes in order. A change that does not fit gives a problem with the JSON Pointer of the change.
  - `inverseOf` gives the changes that undo a list of changes. `diffApps` gives the changes from one manifest to another.
  - A rename of a shape, an operation or a role also renames each reference to it, also in the power lines.
  - Each power line and the list `rights` is a single field. A `set` changes the whole line, and `null` is an absent line.
  - `emptyApp` is the manifest before version 1. `readAppDoc` reads a manifest from data, and gives a problem for a bad value. It does not cause an error at any time.
  - `readAppDoc` refuses a list, also a list in an item, or the power lines, with more items than `APP_LIST_LIMIT` (1000). It also refuses a manifest with more values than `APP_VALUE_LIMIT` (20000).
  - `applyAppChanges` and `apps.applyChanges` refuse more changes than `APP_CHANGE_LIMIT` (1000). `apps.applyChanges` also refuses a result that is too large for `readAppDoc`.
  - `diffApps` uses O(n log n) time and O(n) memory for a list of n items.
  - `readAppChange` reads a change from data, with the path of the first bad field. `appChangeText` gives the words of a change for a person.
  - The root field `$schema` is a single field. A `set` to `null` removes it.
  - The procedures `apps.diff` and `apps.applyChanges` give the diff and the apply as typed calls. The family `apps` names them, with the right `apps.read`.
  - The counter `apps.check.problems` counts each problem of a manifest of `apps.diff` and `apps.applyChanges` with the code `manifest`. Thus one refused manifest can add more than 1. The problem of the changes has the code `change`.
  - `APP_CHANGES` is the change algebra for the entry `/versions` of `@mark1russell7/coeval`.
  
  A fix of `checkApp`: a stored shape with a high version made one problem for each missing upgrade step. A version of 100000000 used all the memory.
  
  - The schema refuses a version of a shape above `SHAPE_VERSION_LIMIT` (1000).
  - A stored shape gives one problem `missing-upgrade`, for its first missing step.
  
  A patch: the rule for 0.x gives a PATCH for a new feature and for a fix. The entry and the procedures are new, and no released export goes or changes its type.
- 2392f6b: The needs rule for a proposal of an agent: it adds no need beyond the needs of the saved app.
  
  - The new entry `@procedures/apps/needs` has `checkNeeds`, `extraNeeds`, `leastNeeds`, `narrowed`, `extraCount`, `hasExtraNeeds`, `extraNeedsText` and `NO_NEEDS`. The root entry exports them too.
  - A need is one name in a line of the powers, one dependency on an app, or one right. Another version range is another dependency.
  - The new procedure `apps.checkNeeds` gives the same answer. The right `apps.read` permits it.
  - Each call counts its extra needs by kind in `apps.needs.extra`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- cb2cc5e: The procedure families of an app, and the rights of each call.
  
  - `APP_FAMILIES` is the one list of the procedures that an app can call: tables, workflows, pages and apps. Each procedure names the right that it needs, for example `tables.read`.
  - A manifest of `app/1` can name its rights in the new optional field `needs.rights`. `checkApp` finds a right that no family has, with the code `unknown-right`. `describeApp` gives the rights.
  - `rightsOfCall` gives the rights that the app needs and the caller also has. An app never gets more than its needs, and never more than its caller. `permitsProcedure` refuses each procedure outside the families.
  - The family `pages` has two rights. `pages.read` is for the catalog, `pages.read` and `pages.draw`. The new right `pages.write` is for `pages.change`.
  - `datastore.capabilities` and the calculations `datastore.catalog.*` need `tables.read`.
  - `exposeOfRights` gives the rights of a call as the expose rule of a `ProcedureServer`. The server then refuses each call outside the rights.
  - The procedure `apps.families` gives the list with the schemas of the procedures that the host has. The procedure `apps.rightsOfCall` gives the rights of a call and the procedures that they permit.
  - `asApp` puts the name of the app on each span and each log record of a call, as `apps.app.name`. The name goes across internal calls, and no metric gets it.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The new field is optional, so each manifest of today stays valid.
- b161e9f: A table column of the type `file`: a cell holds media documents.
  
  - A cell of the type `file` is a list of names of media documents. The datastore refuses each other value.
  - The procedures `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes. The rights of a file are the rights of its row. The host gives them with the new option `files` of `createDatastoreModule`.
  - The new entry `@procedures/datastore/file-cell` is the client part: the upload after a drop, the value of the cell, the read of a file, and the types that a page can open.
  - The store of `@procedures/media/store` has the method `open`. It gives the status of a document to a host with no owner token.
  - `@procedures/browser` exports `CdpConnection`, for a test that drops a file or clicks.
  - The right `tables.read` of an app permits the two new procedures.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 7734263: A planner splits a `query/1` document between a store adapter and the core of the datastore.
  
  - The store does the first steps of a query, while each one has the level `store`. Before, the store did the whole query or nothing.
  - The core does each later step over the rows of the store, on 10,000 rows at most.
  - A step with the level `none` refuses the query before a read, with the name of its capability.
  - `Datastore.explain`, `explainQuery` and the procedure `datastore.explain` give the program that does each step.
  - `StorePlan` has the optional field `maxRows`: the most rows that the core takes.
  - A store can now get a query with only the first steps of the query of a person. It is a good `query/1` document.
  - The right `tables.read` of an app permits `datastore.explain`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 3ec54c7: The procedures `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`.
  
  - They change the spelling of a saved query: names to ids, ids to the current names, and steps along links to plain joins.
  - They read the current catalog of a store of the host, or a catalog of the input.
  - The option `storeOf` of `createDatastoreModule` can give a store with its `catalog`. A store with no catalog gives the code `NOT_FOUND`.
  - Each call has a span and a point of `procedures.datastore.duration`, with no name, id or value of the query.
  - A contract test joins the stored form of coeval and the reader of the datastore.
  - The datastore needs `@mark1russell7/coeval` 0.39.7 or later.
  - The right `tables.read` of an app permits the three new procedures.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 333fc00: One home for the telemetry wrapper of a package of procedures.
  
  - The new entry `@procedures/client/observed` has `createProcedureTelemetry`, `errorTypeOf`, `OBSERVED_ATTRIBUTES` and `OBSERVED_DURATION_BUCKETS`. It gives a span, a duration point and a log record for each call.
  - The packages `apps`, `pages` and `workflow` each had a copy of `observed`. They now call the new entry. Their names, their metrics and their attributes stay the same.
  - A failed call of `pages` now has an exception event with the type of the error only. The event had the message and the stack of the error before. The status of a failed call of `apps` now has the type of the error as its message.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 5034113: Two procedures for chart documents: `charts.check` and `charts.propose`.
  
  - `charts.check` gives the result of `checkChart` of `@mark1russell7/splay/chart`: the chart, or the path of its first bad field. With a catalog of the host, it also checks the viewer and its options.
  - `charts.propose` gives the result of `proposeCharts`: the charts that fit the fields of a source, the best first.
  - Each call has a span, a point of `procedures.pages.duration` and a log record for a failure.
  - In `@procedures/apps`, the two procedures need the right `pages.read`.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- f6887c1: `workflow.outputChoices` is a new procedure and a new tool of the dev-tools MCP server. It takes `{ doc, at }` and gives the values of other jobs that `workflow.takeOutput` can write at the path. Each choice has the `label` that `takeOutput` takes. The right `workflows.read` of `@procedures/apps` permits it, because it changes nothing.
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

## 0.73.0

### Minor Changes

- 5248b9d: The powers of an `app/1` manifest follow the shapes. `needs.powers` is an object with one optional line for each power, and each line names the shapes that get the power.
  
  - There are ten lines: `pages`, `versions`, `events`, `sync`, `search`, `notifications`, `files`, `comments`, `schedules` and `presence`. The last two are new. Import and export waits for its first app.
  - The line `schedules` names operations. The platform starts them, and the workspace sets the time.
  - The check examines each shape of a line. Versions of a stream or an event give the problem `wrong-shape` with the path of the field, also when a table of the same app can have versions.
  - No line is a must. An app with one workflow and no page passes `apps.check`.
  - `apps.describe` also gives the powers that each shape has, and the operations on a schedule.
  
  A minor: the change breaks the API, and before 1.0.0 a breaking change raises MINOR. The form of `needs.powers` changes, and the problem code `power-without-shape` is now `wrong-shape`.
  
  To move a manifest, write each power as a line with the names of its shapes. For example, `"powers": ["pages", "search"]` becomes `"powers": { "pages": ["note"], "search": ["note"] }`. An app with no power has `"powers": {}`. The manifests of `apps.ofArtifact` have the new form.

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- ee505b7: A new package: `@procedures/apps` makes an app into data. An app is a manifest of the format `app/1`, and a person, a builder and an agent write the same form.
  
  - The manifest has seven parts: identity, shapes, operations, access, needs, history and lifecycle. A page is not a part. It is one power in the needs.
  - `APP_SCHEMA` is the JSON Schema of the format, draft 2020-12. The check of the schema uses the entry `/schema` of `@mark1russell7/optional`.
  - `checkApp` gives each problem with the path of its field and its JSON Pointer. It finds duplicate names and names that point at nothing. It also finds unknown powers, missing upgrade steps and cycles of dependencies.
  - The search of cycles uses `stronglyConnectedComponents` of `@mark1russell7/collections`.
  - The procedures `apps.check` and `apps.describe` are pure. Each call has a span, a duration histogram and a count of problems. A failure also has a log record.
  
  A patch: the rule for 0.x gives a PATCH for a new feature. The package joins the fixed group of `@procedures/client`.
- 8303774: A folder of a site reads as an app. `appOfArtifact(artifactJson, folder)` reads the settings file `artifact.json` of a folder as a manifest of `app/1`.
  
  - The folder gives the name of the app. Each collection gives a stored table with an operation that reads it and one that writes it. The rules of the database give the roles and the grants.
  - The result has the list of the gaps. A gap names a field that has no place in `app/1`, a missing value or a bad value. `checkApp` accepts each manifest of the reader.
  - A rule that the reader cannot read in full opens no collection.
  - The procedure `apps.ofArtifact` is pure. Each call has a span, a duration and a count of the gaps by code.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
