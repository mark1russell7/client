---
"@procedures/datastore": patch
---

`Datastore.change` gives a problem when a stricter link does not agree with the rows of a table. It threw an error on a SQLite store before.
