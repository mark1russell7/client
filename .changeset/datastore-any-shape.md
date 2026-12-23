---
"@procedures/datastore": minor
"@procedures/apps": patch
---

One catalog, one language of changes and one capability list for a store of any shape.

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
