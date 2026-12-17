---
"@procedures/datastore": patch
---

The move from the schema documents to the catalog, and back, as one new entry and two new procedures.

- `@procedures/datastore/move` has `catalogOfSchemas` and `schemasOfCatalog`. A schema document is the older form of the schema of a table. The two functions give the same documents back.
- The id of a record comes from a hash of the workspace, the table and the column. Thus a second run gives the same ids.
- A field with no place in the catalog stops the move. The answer has each refusal with its code and its path.
- `datastore.catalog.fromSchemas` and `datastore.catalog.toSchemas` are the same functions with a typed call. They write nothing, and the answer has the counts of the tables, columns, links and refusals.
