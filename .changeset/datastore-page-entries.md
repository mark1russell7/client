---
"@procedures/access": patch
"@procedures/datastore": patch
---

Add entries for a page that shows a store, and for the host of that page. They have plain functions with no `node:` import, and a size budget.

- `@procedures/datastore/define` gives the part of a catalog that a reader sees, the names in a document, and the changes of a define form.
- `@procedures/datastore/query-text` gives the plan of a query in words. The answer of `datastore.explain` has them in `lines`, and `whole` names each table with no filter.
- `@procedures/datastore/time` has the pages of an event log and of a series, and a log with only the events that a reader sees.
- `keyDocuments` of `@procedures/datastore/contract` gives documents over the keys of an adapter. `KEY_DOCUMENT_LINES` has its capability lines.
- The procedures `datastore.catalog.part`, `datastore.document.toNames` and `datastore.document.toStored` do the same for a caller with no import. The rights of an app have them in `tables.read`.
- `@procedures/datastore/faults` has the reasons for which a store does not answer, in words for a person. The procedure `datastore.fault.list` gives them to each caller.
- `@procedures/datastore/frames` has the frames of the answers of a store: pages, large results, writes one after the other, and the bytes of a file. The procedure `datastore.catalog.tables` gives the tables that a query reads from the containers.
