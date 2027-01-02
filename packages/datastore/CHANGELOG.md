# @procedures/datastore

## 0.79.3

### Patch Changes

- 8222ce9: A GraphQL request reads the collections of documents of a store, next to its tables.
  
  - The host gives the part `collections` of `GraphqlStore`: the documents and the right on each collection and each field. Without it, the schema has the tables only, as before.
  - A collection has a type with its nested objects and its lists. Its field of `Query` has `where`, `order` and `limit`.
  - The documents are one `document-query/1`, and each list in them is one more query for 256 documents at most. Each item counts for the limit of the rows.
  - `datastore.graphql.schema` and `datastore.graphql.query` have the collections with no change of their input.
  - A request writes no document.
  
  PATCH: a new optional part, before 1.0.0. Each store of today gives the same schema and the same answers.
- Updated dependencies [cfec49f]
- Updated dependencies [f6b75ec]
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [7ba2059]
- Updated dependencies [8584090]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/fs@0.79.1
  - @procedures/client@0.77.7
  - @procedures/collections@0.77.2
  - @procedures/media@0.77.5
  - @procedures/mongo@0.77.2
  - @procedures/access@0.77.3
  - @procedures/eventlog@0.77.2

## 0.79.2

### Patch Changes

- 66351ec: Add the access rules of a store.
  
  - `@procedures/datastore/access` has the rules as data: the rights of holders on the store, on a container or on a field. `storeReach` gives the rights of one person. A rule narrows the rights that the host gives, and it does not widen them.
  - `keyedRules` and `namedRules` change between the names of a person and the ids that a host keeps. So a rename opens nothing.
  - `reachInCatalog` also closes a formula that reads a hidden field. `readsOfReach` gives the test of `readablePart`, and `draftReachOf` gives the rights of `checkDraft`.
  - The procedures `datastore.access.check`, `datastore.access.name` and `datastore.access.reach` do the same for a caller with no import. The rights of an app have them in `tables.read`.
  - `@procedures/access/rights` gives the class `Access` with no procedure and no schema, so a browser can use it.
- Updated dependencies [66351ec]
- Updated dependencies [66272ef]
- Updated dependencies [e1c092a]
  - @procedures/access@0.77.2
  - @procedures/media@0.77.4
  - @procedures/client@0.77.6

## 0.79.1

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0
  - @procedures/media@0.77.3

## 0.79.0

### Minor Changes

- 7506b23: A call holds only its own root folder. Calls of two different roots do not wait for each other.
  
  - **Breaking:** the wait of a call for its root has a limit of 60,000 milliseconds. At the limit, the call gives `TIMEOUT`. Before, it waited with no limit.
  - The wait of an archive procedure also ends at the abort of the signal of its call.
  
  Migration: an archive call waits before its work, so a client can start it again after `TIMEOUT`. A call of a store in a folder can wait for each of its steps. Read the state of the store before you start such a write again.

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0
  - @procedures/media@0.77.2

## 0.78.2

### Patch Changes

- 83fa84c: A write of a document whose end is in the past now removes the document of that id at once, for a store that keeps its documents over keys. Before, a read in the first millisecond after the write found the document.
- Updated dependencies
  - @procedures/client@0.77.3

## 0.78.1

### Patch Changes

- 965ab80: The checked save and the checked delete of entries are procedures. A SQLite file with the tables of a different program opens in more cases.
  
  - `datastore.entries.save` and `datastore.entries.delete` give the results and the refusals of `saveEntries` and `deleteEntries` to a caller over HTTP, WebSocket or MCP. The host gives the store, the container and the rights with its new option `entriesOf`. In `@procedures/access`, the right `tables.write` permits the two procedures.
  - With `foreign: "use"`, the SQLite adapter opens a file whose table has no row and no column of the catalog. Before, the open stopped with a syntax error.
  - With `foreign: "use"`, two names that differ only in the case of their letters are one name, as in SQLite. Before, the values of such a column were lost, and a table with such a name stopped the open.
  - A table that has rows and no column `_id` gives the refusal `FOREIGN_TABLE`, and its rows stay.
- 965ab80: A host with pages over its stores needs fewer functions of its own.
  
  - The new entry `./sqlite-file` has a SQLite file as a full store with tables, keys, documents and files. `withSqliteFile` opens it for one work. `testSqliteFile` tells in one reason if a file is good, and `entryEnds` gives the end times of entries.
  - The new entry `./entries` has the save and the delete of documents, keys and files. `saveEntries` and `deleteEntries` check each entry before the first write, and a refusal has words for a person. A change of a time limit needs the right of a delete.
  - `checkDraft` of `./migrate` checks the changes of a define form against the rights of a person, before a plan and with no open store.
  - `capabilityRows`, `capabilityLine`, `linesWithout` and `readOnlyList` of `./contract` give the capability list of a store as the rows of a page.
  - `describedTables` and `storedFields` of `./define` give the tables of a catalog and the fields of its containers.
  - The telemetry has the new operations `open`, `save-entries` and `delete-entries`. An open datastore has the method `observed` for the last two.
  - `folderAdapter` has the new option `busyTimeoutMs`, the time that a call waits for a second process.
  - The capability list has the graph lines `graph-swap` and `graph-ends` as writes.
- 965ab80: One setting now moves a live query from one event backend to another.
  
  - `eventBackendLiveSource` of `@procedures/datastore/eventlog` makes a live query over the log of `openEventBackend`: memory, a SQLite file, NATS, Redis or Kafka. The old `eventLogLiveSource` stays, for a log in the same process.
  - `liveQueryProcedures` also takes a source that answers with promises (`AsyncLiveSource`).
  - `followBackendStep` of `@procedures/eventlog` gives one step of a follow over each backend, with the same span and the same reset as `followStep`.
- Updated dependencies
- Updated dependencies [965ab80]
- Updated dependencies [965ab80]
  - @procedures/client@0.77.2
  - @procedures/eventlog@0.77.2

## 0.78.0

### Minor Changes

- 663d132: The package uses `@mark1russell7/coeval` 0.43. A view reads its complete query, and an inner query gets all its rows.
  
  - The check C9 and the readers of a record now see the queries of `sets` in a view. Before, a view could read a dropped column there with no problem, and a hidden column there did not hide the view.
  - **Breaking for one stored form:** a catalog with a live view that reads a dropped column or table in `sets` does not open (`BAD_CATALOG`). Before the update, change or drop that view with the old version. The function `checkCatalog` of the new version finds each such view.
  - The language has new parts: `with`, `windows`, `unwind`, and a query in the place of a table or in `$in` and `$nin`. The core evaluates them for each store, and a store gets no query with such a part.
  - A view with one of these parts does not pass the check C9, because the package cannot read the ids in it. The problem names the part.
  - The core does not read fewer rows for a query with an inner query. The inner query can need the rows that the outer filter drops.
  - A formula of each depth has an answer. Before, a formula with thousands of levels stopped with a `RangeError`.
  - The function `decide` of coeval 0.43 takes the head as `{ version, doc }`, and a proposal has a `base`. The README shows the new form.
  - The entries `./catalog` and `./define` use `readsOfQuery` and `readsOfProgram` of coeval, and the package has no second reader. The cost is 170 bytes on `./catalog` and 110 bytes on `./define`, minified.
  - The SQL text of `$in` is an `IN`, and the SQL text of a comparison has no `COALESCE`. Below a `$not` or a `$nor`, the text stays as it was. The rows are the same, and a store can find them in an index.

### Patch Changes

- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [fbcc6f5]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1
  - @procedures/collections@0.77.1
  - @procedures/eventlog@0.77.1
  - @procedures/media@0.77.1
  - @procedures/mongo@0.77.1

## 0.77.0

### Patch Changes

- 4672d55: The Postgres adapter finds the tables of its store one time when it reads the definitions. Before, each part of that read looked through the catalogs of the whole database, so an open and a change of the catalog became slower with each other schema of the database.
- 4672d55: The MySQL and MariaDB adapters make a new table with its indexes and its foreign keys in one statement. Before, each index and each key was a statement of its own, and these servers commit each definition. A new store of 18 tables now needs 20 definitions and not 52, so the first open is faster. A dialect record can ask for the same with the new field `wholeTables`. The tables, the names and the keys are the same as before.
- Updated dependencies [d6b7ed1]
- Updated dependencies [a1333fb]
  - @procedures/eventlog@0.77.0
  - @procedures/client@0.77.0
  - @procedures/collections@0.77.0
  - @procedures/fs@0.77.0
  - @procedures/mongo@0.77.0
  - @procedures/media@0.77.0

## 0.76.6

### Patch Changes

- 8876a02: Add entries for a page that shows a store, and for the host of that page. They have plain functions with no `node:` import, and a size budget.
  
  - `@procedures/datastore/define` gives the part of a catalog that a reader sees, the names in a document, and the changes of a define form.
  - `@procedures/datastore/query-text` gives the plan of a query in words. The answer of `datastore.explain` has them in `lines`, and `whole` names each table with no filter.
  - `@procedures/datastore/time` has the pages of an event log and of a series, and a log with only the events that a reader sees.
  - `keyDocuments` of `@procedures/datastore/contract` gives documents over the keys of an adapter. `KEY_DOCUMENT_LINES` has its capability lines.
  - The procedures `datastore.catalog.part`, `datastore.document.toNames` and `datastore.document.toStored` do the same for a caller with no import. The rights of an app have them in `tables.read`.
  - `@procedures/datastore/faults` has the reasons for which a store does not answer, in words for a person. The procedure `datastore.fault.list` gives them to each caller.
  - `@procedures/datastore/frames` has the frames of the answers of a store: pages, large results, writes one after the other, and the bytes of a file. The procedure `datastore.catalog.tables` gives the tables that a query reads from the containers.
- @procedures/client@0.76.6
  - @procedures/collections@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/mongo@0.76.6
  - @procedures/eventlog@0.76.6
  - @procedures/media@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- d00f877: `datastore.native.read` and `datastore.native.write` give a fault of the connection as a `StoreFault`, with its code, its next step and `retryable`. Before, each such fault came back as the answer `STORE_ERROR`, so a caller could not tell a cut connection from a wrong text.
- d00f877: A table can be in a namespace. `TableRecord` and `add-table` have the optional field `namespace`, and `move-record` moves a table. The Postgres adapter keeps each namespace in a schema of its own, so `define-namespace` and `define-move` have the level `store`. A move keeps the rows, the indexes, the links and the trigger of the table, and it changes no name of a store that is there already. An older catalog, which does not have the namespace, moves the table back when it opens, so the rows stay. The other adapters of SQL keep each table in one place, as before.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [889ded1]
  - @procedures/collections@0.76.5
  - @procedures/eventlog@0.76.5
  - @procedures/fs@0.76.5
  - @procedures/media@0.76.5
  - @procedures/mongo@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 694fe81: The check of a cell of a row is the function `isCellOf` of `@mark1russell7/coeval/query`, and the local copy is gone. A row and a query thus have one rule for each type. A property test compares the columns that a formula reads with `nameProgram` of the same entry.
- 4bf7336: The last two `setInterval` loops of the packages run on `loop()` of `@mark1russell7/service/loop`.
  
  - The statistics of `createCacheMiddleware` go on after an error of `onStats`. Before, the error ended the process.
  - The key feed of a SQLite file goes on after a look that fails, and the next look tells the changes. Before, the error ended the process.
  - Each round counts in the metrics `loop.rounds`, `loop.failures` and `loop.lateness`.
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/eventlog@0.76.4
  - @procedures/client@0.76.4
  - @procedures/collections@0.76.4
  - @procedures/fs@0.76.4
  - @procedures/mongo@0.76.4
  - @procedures/media@0.76.4

## 0.76.3

### Patch Changes

- 105a502: The native texts of a store work on more stores. The graph store on SQLite and on Neo4j, the etcd store and the folder store
  give `store.native.read`, and all of them but the folder store give `store.native.write`.
  
  A read runs in a session that the store itself makes read-only. SQLite uses its authorizer, Neo4j uses the access mode of the
  transaction, and etcd accepts only a range request. A write in a read gives the error `READ_ONLY`. The index of the folder
  store takes a read only, because the files are the truth. The S3 store gives the reason why it has no native text.
  A graph store of your own can give the new optional part `native` of `GraphStore`.
- 105a502: `readLiveSource` of `@procedures/datastore/contract` makes a live query from whole reads of the query.
  
  It is for a store with no log of its changes. The host gives each read to `take`, and a reader gets only the rows that changed and the ids that left.
- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/media@0.76.3
  - @procedures/collections@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/mongo@0.76.3
  - @procedures/eventlog@0.76.3

## 0.76.2

### Patch Changes

- 473c168: A query with `distinct`, `sets`, a `right` or `full` join, a `median` or a `percentile` gives the correct rows on each store.
  
  Before, a store with its own query language got these parts of the newer `query/1`, left them out and gave wrong rows. Now the
  core of the datastore does such a query, on 10,000 rows at most. The lines `full-join` and `sets` of the capability list have
  the level `core` for each store that keeps tables. An adapter with the level `none` refuses the query. `CORE_SETS` gives the two lines to an adapter.
- 4342007: The four packages take `@mark1russell7/sqlite` 0.10.8 or later in 0.10. `@procedures/datastore` and `@mark1russell7/service` asked for two ranges with no common version, so npm refused an install of both.
- Updated dependencies [4342007]
  - @procedures/eventlog@0.76.2
  - @procedures/client@0.76.2
  - @procedures/collections@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/mongo@0.76.2
  - @procedures/media@0.76.2

## 0.76.1

### Patch Changes

- 64acfc1: The contract suite of `@procedures/datastore/testing` has one more case for each shape. One program writes, patches, lists, streams and deletes the records of a table, of keys, of documents and of files. It reads no shape, so each adapter proves that its records have the same operations. A store that does not keep a shape skips the case, and the skip tells the capability line.
  
  A patch: a feature before 1.0.0.
- 64acfc1: The README tells how to start the contract tests on a real DuckDB, etcd, Redis and Valkey.
  
  A patch: a change of the documents only.
- @procedures/client@0.76.1
  - @procedures/collections@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/mongo@0.76.1
  - @procedures/eventlog@0.76.1
  - @procedures/media@0.76.1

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

- 410ed5c: Read a stored catalog back, and refuse a table of a different program.
  
  - `catalogOfRows` of `@procedures/datastore/catalog` is the inverse of `catalogRows`. The procedure `datastore.catalog.fromRows` gives it as a typed call, and the right `tables.read` of an app permits it.
  - `readSqliteCatalog` of `@procedures/datastore/sqlite` gives the catalog that a datastore wrote in a SQLite file, and the names of the tables of others. It writes nothing, and it reads a file of an older version too.
  - `sqliteAdapter` has the option `foreign: "refuse"`. It stops an open or a change that needs the name of a table of a different program. The refusal is `FOREIGN_TABLE`. The default keeps the old behavior.
  - An adapter with `open: { readOnly: true }` makes no table. A file with old tables gives the refusal `OLD_DEFINITIONS`, and before, it gave a fault of SQLite.
- b111fc9: `@procedures/testkit` wraps `@mark1russell7/rigor-testkit` 0.3.1. The optional peer range of `@procedures/collections`, `@procedures/datastore` and `@procedures/notify` accepts `^0.3.0` too.
  
  This is a PATCH before 1.0.0: the ranges are wider, and no name or call changes.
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
- Updated dependencies [410ed5c]
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/collections@0.76.0
  - @procedures/eventlog@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/media@0.76.0
  - @procedures/mongo@0.76.0

## 0.75.1

### Patch Changes

- 8fe605e: A file of a file store answers a query of DuckDB with no import.
  
  - `localFiles` of `@procedures/datastore/folder` copies files of a bucket to a folder, and gives the paths for a file table.
  - `writeFileAtomic` of `@procedures/fs/files` takes a stream of chunks too.
  - The capability lists take the words of a definition change with no rollback from the dialect.
  
  A patch: a feature before 1.0.0.
- 8fe605e: A migration plan counts more of the data that a step loses, and it knows the locks of each SQL store.
  
  - `planMigration` counts the values of a dropped field of documents, nodes, edges and files. Before, the count was `null`.
  - `STORE_LOCKS` has the locks of Postgres, MySQL, MariaDB and DuckDB.
  
  A patch: a feature before 1.0.0.
- 8fe605e: MongoDB on a replica set and Redis take a text in their own language. A read of MongoDB is an aggregation in a transaction with no commit, and a read of Redis is a script with `EVAL_RO`. The store itself refuses a write in both. A write needs the right of the host and the confirm text, and each run has a record.
- 8fe605e: The features of a Postgres store have the kind `type`: a list of values (`AS ENUM`) or a list of parts. A table with its own text can have a column of the type, and a column with an array of it. A new value goes into the type in place. A change that takes a value away is a refusal. The capability list has the new line `feature-type`.
- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/media@0.75.1
  - @procedures/client@0.75.1
  - @procedures/collections@0.75.1
  - @procedures/mongo@0.75.1
  - @procedures/eventlog@0.75.1

## 0.75.0

### Minor Changes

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

### Patch Changes

- a631fca: `Datastore.change` gives a problem when a stricter link does not agree with the rows of a table. It threw an error on a SQLite store before.
- a631fca: The entry `@procedures/datastore/eventlog`: `eventLogLiveSource` is a source of a live query over the durable log of `@procedures/eventlog`.
  
  - The position of the query is the position of the log. After a restart of the host, a reader gets only the changes after its position, not a snapshot.
  - A position before a prune, after the head or of another log gives a reset. A snapshot has the optional field `log`, and the reader gives it back with its position.
  - Each read applies the access rule of the reader.
  - `@procedures/eventlog` is an optional peer dependency. Only this entry needs it.
  
  A correction of the live queries: a write that does not change the query now moves the position of each reader. Before, a reader opened a new session again and again after such a write.
  
  A patch: the rule for 0.x gives a PATCH for a new feature and for a correction.
- 05a2b6a: Procedures for the keys and the files of a store, and queries over the files of a store that keeps no tables.
  
  - `datastore.key.scan`, `datastore.key.set` and `datastore.key.add` list keys by their start, write a key with a time limit, and count.
  - `datastore.bucket.read`, `put`, `versions`, `delete`, `restore` and `sweep` do the special operations of a bucket. The option `uploadsOf` lets a bucket take a complete upload of `@procedures/media`.
  - A query over the files of a folder or of a store with the S3 interface filters, sorts, counts and links in the core. Before, the store refused it.
  - The right `tables.read` of an app permits the reads of keys and buckets, and `tables.write` permits their writes.
  - `decodeBase64` of `@procedures/media` takes a text of more than 4 MiB. Before, it ran out of stack.
  
  A patch: new procedures and corrections, with no breaking change before 1.0.0.
- a631fca: A live query can keep its rows in the browser. `liveQueryRemote` of `@procedures/datastore/contract` gives a live query as the remote and the feed of a `HybridStorage`. With the IndexedDB stores of `@procedures/store/browser`, a page opens offline with its last rows, and then gets only the changes after its position. The counter `procedures.datastore.live.openings` tells how often a copy read each row again.
  
  A write that does not change the query now moves the position of each reader. Before, a reader opened a new session after such a write.
- c7cea42: A new entry `@procedures/datastore/live` has the apply rule of a live query and its types. It imports no package, so a page with its own transport can load it in its first script.
- a631fca: The new function `fallbackStrategy` selects the transport of a live query. It tries its strategies in their order, for example a WebSocket, then an HTTP stream, then a poll. It keeps the first one that gives a message.
- a631fca: The SQLite adapter reads the cells of a new column at once on Node.js 22. After a change that added a column, the adapter
  used its statements from before the change. On Node.js 22, such a statement gave the rows without the new column.
- 311b893: One set of operations also for documents, with a bulk write and a stream as procedures.
  
  - `Datastore.data` and `Datastore.transact` take a container of documents. Each write of a document is its own commit, so a transaction of many documents is refused before the first write, with the reason.
  - `Documents.delete` and `StoreDocuments.delete` have the option `expectedVersion`. The capability `document-swap` holds it, and its contract test checks it.
  - The new procedure `datastore.data.stream` gives a container of any shape as a stream of pages. It asks the host for the right before each page.
  - The new procedure `datastore.data.writeMany` writes many records, and gives the count of the records that stay. `writeMany` has the option `onWritten`.
  - The rights `tables.read` and `tables.write` of an app permit the two new procedures.
  
  A patch: new functions and new options, before 1.0.0.
- 311b893: The size gate of the adapters has one row for each adapter of documents, graphs, the systems of others and the SQL products.
  
  A patch: no change of the public API.
- 9562742: A copy of a Postgres store keeps the indexes of a partition. The adapter now makes the index of a table before the indexes of its partitions. Before this change, a new index of the table took an equal index of a partition as a part of itself. That index then was not in the list of the features.
- a631fca: The faults of the SQL servers, of the key stores and of the S3 interface.
  
  - A file keeps its bytes when the answer to its write is lost. Before, the bucket dropped the new bytes, and the file in the store then had none.
  - A write or a delete of a file has a success answer when only the drop of the old bytes fails. `sweep` removes these bytes later.
  - The adapters of Postgres, MySQL and MariaDB close a lost connection. Before, a read gave it back to the pool as a good one.
  - A lock of the definitions gives `STORE_BUSY`. Before, it was an error with no code.
  - The adapters of etcd and S3 give a `StoreFault` for a request with no answer, and for the statuses 502, 503 and 504.
  - The search of a path in a graph gives a `StoreFault` too.
  - `StoreFault` knows more errors of `pg`, `mysql2`, Redis and its clients.
  
  A patch: these are repairs, and the public exports do not change.
- a631fca: The telemetry of the procedures `datastore.*` comes from the shared wrapper `@procedures/client/observed`. The names of the spans, the histogram and the log records stay.
  
  A patch: no public type and no signal changes.
- a631fca: One SQL layer, with the adapters of SQLite, Postgres, MySQL and MariaDB on it.
  
  - The new entry `@procedures/datastore/sql` has the layer: a dialect record of a store, the statements of each definition change, the writes, the query compiler, and the driver of a store with a server.
  - The new entry `@procedures/datastore/postgres` keeps a catalog in one schema of Postgres 14 or later. Its feed has the writes of other programs.
  - The new entry `@procedures/datastore/mysql` keeps a catalog in one database of MySQL 8.0 or MariaDB 10.5, or later. A definition change commits at once there, and the capability list tells it.
  - The SQLite adapter operates on the layer. Its exports, its files and its capability list do not change.
  - The counter `procedures.datastore.sql.retries` counts the transactions that start again after a conflict.
  - The caller gives the pool of `pg` or `mysql2`. The package does not depend on them.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- a631fca: The adapters on the SQL layer (SQLite, Postgres, MySQL and MariaDB) obey `maxRows` of a plan. A store stops at one row more than `maxRows`, so a query with later steps in the core does not read a full large table into memory. The words of the capabilities `filter` and `totals` name the parts where a store differs from the core: the order of texts, the order of equal rows and the last digits of a sum.
- 311b893: The definition of a container of the shape `time` has the steps of its summaries.
  
  - The new setting `summarySteps` has the seconds of each step, and the time that the source keeps its values. The rule S1 checks the order of the steps.
  - `seriesDraft` and `importChanges` take the steps. A second import changes them, and the undo gives the old steps back.
  - The table `catalog-containers` has the new column `summarySteps`.
  
  A patch: a new optional setting and new types, before 1.0.0.
- 05a2b6a: Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.
  
  A PATCH, because this is a bug fix with no change of the API.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [b81996c]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/media@0.75.0
  - @procedures/mongo@0.75.0
  - @procedures/eventlog@0.75.0
  - @procedures/collections@0.75.0
  - @procedures/fs@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/collections@0.74.1
  - @procedures/mongo@0.74.1
  - @procedures/media@0.74.1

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
- f93ffc2: The move of the schema documents changes the names of a formula with `bindProgram` and `nameProgram` of `@mark1russell7/coeval/query`.
  
  - The package has no rewriter of formula fields of its own.
  - Each change of names is a span of coeval inside the span of the move, with no name and no id.
  - coeval refuses a program with more than 256 levels. The move then gives the refusal `BAD_FORM` at the program.
  
  A patch: the public exports do not change.
- 20898a9: The entry `@procedures/datastore/graph`: an adapter that keeps the tables of a catalog as a graph.
  
  - A table is a label, and a row is a node. A link is an edge, and the edge has the data of the link as its properties.
  - `sqliteGraph` keeps the nodes and the edges in one SQLite file. No graph server is necessary.
  - The method `path` of the adapter follows links many steps, with a recursive `WITH`. A step can repeat a link of a table to itself.
  - `GraphStore` is the interface of a store, so a program can give a different one.
  - The contract tests pass on `sqliteGraph`. A path of five steps gives the same rows as seven joins on the SQLite adapter.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- 954ffd3: The live queries of the entry `@procedures/datastore/contract`: one message format, one apply rule and five transport strategies.
  
  - The format `live-query/1` has the messages `snapshot`, `changes`, `caught-up`, `beat` and `reset`, with their schemas.
  - `applyLiveMessage` applies a message by id and version. A message that comes two times or in a new order changes nothing.
  - `liveQueryProcedures` makes the procedures `<path>.watch` (a stream) and `<path>.read` (a poll or a long poll) over a `LiveSource`. `memoryLiveSource` is a source in memory.
  - `readLiveQuery` keeps the rows of a reader current over a strategy: `streamStrategy` (WebSocket, the HTTP stream or a call in process), `longPollStrategy` or `pollStrategy`.
  - The sessions, the messages and the new sessions of a reader have spans, metrics and log records.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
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
- f6887c1: The entry `@procedures/datastore/sqlite`: an adapter that keeps the tables of a catalog in one SQLite file, through `@mark1russell7/sqlite`.
  
  - Each table is a STRICT table with typed columns. A live `ref` column is a foreign key with the delete rule of its link.
  - A link from one to one and a join table have a unique index.
  - `compileSqlite` of `@mark1russell7/coeval/query` writes the SQL text of each query.
  - A rename writes only the catalog. A new table or column changes the live file, and a different foreign key copies the table in one transaction.
  - The feed tells the rows that a delete rule changes.
  - The contract tests pass on it, and a property test gives the same rows on SQLite and on the memory adapter.
  - `@mark1russell7/sqlite` 0.9.0 is an optional peer dependency. Only the entry `./sqlite` needs it.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [b161e9f]
- Updated dependencies [dc9420c]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [908a648]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [6d09833]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
- Updated dependencies [20898a9]
  - @procedures/client@0.74.0
  - @procedures/media@0.74.0
  - @procedures/mongo@0.74.0
  - @procedures/collections@0.74.0

## 0.73.0

### Patch Changes

- 34718d8: The contract of a store adapter, as three new entries and one new procedure.
  
  - `@procedures/datastore/contract` has the capability list as data (17 capabilities with the levels `store`, `core` and `none`), the interface `StoreAdapter`, and `openDatastore` with `collection`, `write`, `query` and `change`.
  - `@procedures/datastore/memory` has `memoryAdapter`, an adapter that keeps its rows in memory.
  - `@procedures/datastore/testing` has `describeAdapterContract`, one set of tests that proves each line of a capability list. A false line fails the case of its line.
  - `datastore.capabilities` gives the capability list of a store of the host. `createDatastoreModule({ storeOf })` takes the stores.
  - A join follows a `ref` column to the `_id` of its table. `StorePlan` gives the table of each `ref` column to an adapter.
  - A call after `close` gives a `DatastoreClosedError` with the code `DATASTORE_CLOSED`.
  - Each operation of an open datastore and each call to its store has a span and a duration, and a refusal has a log record. The name of a store span is the operation and the id of the table.
- 9b51b38: Typed changes of a catalog. The entry `./catalog` has `applyChanges`, `undoChanges` and `readersOf`. A rename writes one record. A drop keeps the record, and it is refused when a view or a formula reads the record.
  
  `schemaAlgebra` is the change algebra for the versions and proposals of `@mark1russell7/coeval`. The procedure `datastore.catalog.change` applies changes and gives their words and their undo. `openDatastore` refuses a change that the rows in the store do not follow. It reads the rows only for a stricter rule.
- 54aa82a: The move from the schema documents to the catalog, and back, as one new entry and two new procedures.
  
  - `@procedures/datastore/move` has `catalogOfSchemas` and `schemasOfCatalog`. A schema document is the older form of the schema of a table. The two functions give the same documents back.
  - The id of a record comes from a hash of the workspace, the table and the column. Thus a second run gives the same ids.
  - A field with no place in the catalog stops the move. The answer has each refusal with its code and its path.
  - `schemasOfCatalog` refuses each record and each field that the documents cannot hold. Examples are a dropped record, the person and the time of a column or a link, and an id that the move does not give.
  - An empty workspace stops the move.
  - `datastore.catalog.fromSchemas` and `datastore.catalog.toSchemas` are the same functions with a typed call. They write nothing, and the answer has the counts of the tables, columns, links and refusals.
- @procedures/client@0.73.0
  - @procedures/collections@0.73.0

## 0.72.0

### Patch Changes

- 10e5d57: The new package `@procedures/datastore` has the catalog of a datastore as data. The entry `/catalog` gives the types of the table, column and link records, with stable ids, and the function `checkCatalog` with the rules C1 to C9. Each problem has its rule, its record and the path of the bad field. `CATALOG_OF_CATALOG` describes the three collections of a catalog in the form of each other catalog, and `catalogRows` gives the records as rows of these tables. The procedure `datastore.catalog.check` is the same check with a typed call. It gives a span, a point of the histogram `procedures.datastore.duration` and a log record for a failure. The package has no store. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
