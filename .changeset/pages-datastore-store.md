---
"@procedures/pages": patch
---

A store of the pages on a datastore, in the new entry `@procedures/pages/datastore`.

- `withPageTable` adds the table of the page documents to a catalog. Each page, version document and proposal document is one row of it.
- `datastorePageStore` gives a `PageStore` on a datastore of `@procedures/datastore`. A commit is one write of the datastore with the row versions that it read.
- `addPage` writes a new page and the document of its first version.
- The contract tests of a `PageStore` run on the memory store of the tests and on a datastore with the memory and the SQLite adapters.

A patch: the rule for 0.x gives a PATCH for a new feature.
