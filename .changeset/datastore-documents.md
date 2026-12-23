---
"@procedures/datastore": minor
"@procedures/apps": patch
---

Documents with nested fields, rules, keys, indexes and limits, in MongoDB and in memory.

- `Datastore.documents` gives the documents of a container of the shape `document`: `get`, `set`, `delete`, `list`, `search`, `span` and `indexes`.
- The core checks each document with the fields and the rules of the catalog. The MongoDB adapter also makes a validator, so MongoDB refuses a bad document of a different program.
- A key and an index can name nested fields. An index of the kind `text` finds documents by their words.
- A container can have a time limit, and the new settings `sizeLimit` and `timeField`. MongoDB keeps them as a TTL index, a capped collection and a time series collection.
- `Datastore.change` makes, changes and drops these definitions. A stricter change names each document that breaks it.
- The capability list has 53 lines. The new group is `document`, and the contract suite has a case for each line.
- The procedure `datastore.store.change` changes the definitions of an open store. The procedures `datastore.document.search`, `datastore.document.span` and `datastore.document.indexes` read its documents and its indexes. A host gives its open stores with the new option `openStoreOf`.
- The right `tables.manage` of an app permits `datastore.store.change`, and `tables.read` permits the three reads.

A minor: a breaking change before 1.0.0.

- An adapter of a different package must add the new lines to its capability list.
