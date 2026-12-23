---
"@procedures/datastore": minor
"@procedures/apps": patch
---

Documents in tables, and one query for documents in each store.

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
