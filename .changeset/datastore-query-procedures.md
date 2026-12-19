---
"@procedures/datastore": patch
"@procedures/apps": patch
---

The procedures `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand`.

- They change the spelling of a saved query: names to ids, ids to the current names, and steps along links to plain joins.
- They read the current catalog of a store of the host, or a catalog of the input.
- The option `storeOf` of `createDatastoreModule` can give a store with its `catalog`. A store with no catalog gives the code `NOT_FOUND`.
- Each call has a span and a point of `procedures.datastore.duration`, with no name, id or value of the query.
- A contract test joins the stored form of coeval and the reader of the datastore.
- The datastore needs `@mark1russell7/coeval` 0.39.7 or later.
- The right `tables.read` of an app permits the three new procedures.

A patch: the rule for 0.x gives a PATCH for a new feature.
