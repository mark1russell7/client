---
"@procedures/datastore": patch
---

The faults of the SQL servers, of the key stores and of the S3 interface.

- A file keeps its bytes when the answer to its write is lost. Before, the bucket dropped the new bytes, and the file in the store then had none.
- A write or a delete of a file has a success answer when only the drop of the old bytes fails. `sweep` removes these bytes later.
- The adapters of Postgres, MySQL and MariaDB close a lost connection. Before, a read gave it back to the pool as a good one.
- A lock of the definitions gives `STORE_BUSY`. Before, it was an error with no code.
- The adapters of etcd and S3 give a `StoreFault` for a request with no answer, and for the statuses 502, 503 and 504.
- The search of a path in a graph gives a `StoreFault` too.
- `StoreFault` knows more errors of `pg`, `mysql2`, Redis and its clients.

A patch: these are repairs, and the public exports do not change.
