---
"@procedures/datastore": patch
---

MongoDB on a replica set and Redis take a text in their own language. A read of MongoDB is an aggregation in a transaction with no commit, and a read of Redis is a script with `EVAL_RO`. The store itself refuses a write in both. A write needs the right of the host and the confirm text, and each run has a record.
