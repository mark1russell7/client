# @procedures/datastore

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
