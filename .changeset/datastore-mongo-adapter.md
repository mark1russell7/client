---
"@procedures/datastore": patch
"@procedures/mongo": patch
---

The entry `@procedures/datastore/mongo`: an adapter that keeps the tables of a catalog in one MongoDB database, through `MongoDocumentStorage` of `@procedures/mongo`.

- Each table is one collection. A join table and a link from one to one have a unique index with a partial filter.
- At its start, the adapter asks the server if it is a replica set. The capability list follows the answer: `commit`, `keys` and `feed` need a replica set.
- On a replica set, one transaction writes a batch over many collections, and a change stream of each table tells the writes of other programs.
- The contract tests pass on a single server and on a replica set. The job `mongo` of CI runs them on each topology.
- `@procedures/mongo` and `mongodb` are optional peer dependencies. Only the entry `./mongo` needs them.

`@procedures/mongo` gets two exports:

- `MongoDocumentStorage.writeInTransaction` does the sets, deletes and clears of one collection in a transaction of the caller. Thus one transaction can write many collections.
- `databaseHasTransactions` tells if the server of a database is a replica set or a sharded cluster.

A patch: the rule for 0.x gives a PATCH for a new feature.
