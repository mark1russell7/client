---
"@procedures/datastore": patch
---

A GraphQL request reads the collections of documents of a store, next to its tables.

- The host gives the part `collections` of `GraphqlStore`: the documents and the right on each collection and each field. Without it, the schema has the tables only, as before.
- A collection has a type with its nested objects and its lists. Its field of `Query` has `where`, `order` and `limit`.
- The documents are one `document-query/1`, and each list in them is one more query for 256 documents at most. Each item counts for the limit of the rows.
- `datastore.graphql.schema` and `datastore.graphql.query` have the collections with no change of their input.
- A request writes no document.

PATCH: a new optional part, before 1.0.0. Each store of today gives the same schema and the same answers.
