---
"@procedures/datastore": patch
---

The contract of a store adapter, as three new entries and one new procedure.

- `@procedures/datastore/contract` has the capability list as data (17 capabilities with the levels `store`, `core` and `none`), the interface `StoreAdapter`, and `openDatastore` with `collection`, `write`, `query` and `change`.
- `@procedures/datastore/memory` has `memoryAdapter`, an adapter that keeps its rows in memory.
- `@procedures/datastore/testing` has `describeAdapterContract`, one set of tests that proves each line of a capability list. A false line fails the case of its line.
- `datastore.capabilities` gives the capability list of a store of the host. `createDatastoreModule({ storeOf })` takes the stores.
- A join follows a `ref` column to the `_id` of its table. `StorePlan` gives the table of each `ref` column to an adapter.
- A call after `close` gives a `DatastoreClosedError` with the code `DATASTORE_CLOSED`.
- Each operation of an open datastore and each call to its store has a span and a duration, and a refusal has a log record. The name of a store span is the operation and the id of the table.
