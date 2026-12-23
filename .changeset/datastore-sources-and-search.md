---
"@procedures/datastore": minor
"@procedures/apps": patch
---

A GraphQL service, an event log, values over time and the files of a bucket answer a `query/1` document, and a table has a search.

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
