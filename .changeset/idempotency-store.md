---
"@procedures/client": patch
"@procedures/sqlite": patch
---

The results of keyed calls can stay after a restart of the host.

- The option `idempotency` of `ProcedureServer` gets `store`. `durableResults(store)` makes its value from an `IdempotencyStore`. A retry to a restarted host gets the first result, and the handler does not run again. Without the option, the results stay in memory only.
- `@procedures/sqlite` gets the entry `./idempotency` with `sqliteIdempotencyStore`: the results in one table of a database, with a time to live and a limit.
- The counter `procedures.server.idempotency.hits` counts each repeat that got the first result, by procedure and by source. The counter `procedures.server.idempotency.store_failures` counts the failures of the store.
- A repeat of a keyed call now has its own `SERVER` span, with an event for the hit.

A PATCH, as the rule for 0.x gives for a new feature.
