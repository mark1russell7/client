---
"@procedures/access": patch
"@procedures/datastore": patch
---

Add the access rules of a store.

- `@procedures/datastore/access` has the rules as data: the rights of holders on the store, on a container or on a field. `storeReach` gives the rights of one person. A rule narrows the rights that the host gives, and it does not widen them.
- `keyedRules` and `namedRules` change between the names of a person and the ids that a host keeps. So a rename opens nothing.
- `reachInCatalog` also closes a formula that reads a hidden field. `readsOfReach` gives the test of `readablePart`, and `draftReachOf` gives the rights of `checkDraft`.
- The procedures `datastore.access.check`, `datastore.access.name` and `datastore.access.reach` do the same for a caller with no import. The rights of an app have them in `tables.read`.
- `@procedures/access/rights` gives the class `Access` with no procedure and no schema, so a browser can use it.
