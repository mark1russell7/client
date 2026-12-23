---
"@procedures/datastore": minor
"@procedures/apps": patch
---

Each store answers GraphQL.

- The procedure `datastore.graphql.schema` gives the GraphQL schema of a store: types, filters, links and mutations from its catalog.
- `datastore.graphql.query` and `datastore.graphql.mutate` answer a request. Each list is a `query/1` document, so GraphQL and SQL have one planner.
- The new option `graphqlOf` of `createDatastoreModule` gives the open store of a caller, with the decision `may` about each table and each column. A part that the caller cannot read is not in the schema and not in an answer.
- A request has limits of its depth, its fields, its rows and its tokens. A request above a limit is refused with a code.
- The entry `@procedures/datastore/graphql-face` has `graphqlSchemaText` and `runGraphql` with no procedure.
- The right `tables.read` of an app permits the schema and the query, and `tables.write` permits the mutation.

A minor: new procedures, a new option and a new entry. `graphql` is a new dependency.
