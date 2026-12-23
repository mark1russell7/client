---
"@procedures/datastore": minor
"@procedures/apps": patch
---

Read the definitions of a store that exists, find drift, and change a live store by a plan.

- The new entry `@procedures/datastore/import` makes catalog records from the definitions of a store. `driftOf` gives each difference between a catalog and its store, with the two values.
- The new entries `./import/sqlite` and `./import/mongo` read a SQLite file and a MongoDB database. The fields of a collection come from its documents, with the share of each one.
- The new entry `@procedures/datastore/migrate` makes a plan of typed changes: the rows, the lost values, the locks and the way back of each step. The run stops, goes back, and tells the state of each step.
- `Datastore.change` has the options `base` and `dryRun`. `Datastore.definitions` reads the definitions in the store.
- A fault of the connection is a `StoreFault` with one code, a reason for a person and the field `retryable`. The first error is in `cause`.
- A change of the catalog can start again after a fault. When only the answer is lost, the change gives success.
- The procedures `datastore.store.import`, `datastore.store.drift`, `datastore.migration.plan` and `datastore.migration.run` are for the owner of a store. The host gives the store with the new option `ownerOf`.
- The right `tables.manage` of an app permits the four procedures.

A minor: a breaking change before 1.0.0. A call that loses its connection gives a `StoreFault` in the place of the error of the driver. A caller that reads the code of the driver must read `cause`.
