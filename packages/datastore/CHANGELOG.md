# @procedures/datastore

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
