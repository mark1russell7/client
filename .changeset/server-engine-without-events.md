---
"@procedures/client": patch
---

A new class `ServerEngine` is the procedure server without the remote events, the limits of the calls and the collection procedures.

- `ProcedureServer` extends `ServerEngine`. Its options `events`, `limits` and `limitStores` take the same values as before, so no caller changes.
- The option `events` of `ServerEngine` takes an `EventPublisher`, or another object with the new interface `ServerEvents`.
- The option `limits` of `ServerEngine` takes the object that the new function `serverLimits()` makes from a list of limits.
- `server.registerProcedures(createCollectionProcedures(name))` gives the engine the procedures of a collection.
- A bundle that uses `ServerEngine` has no publisher, no live state, no code of the subscriptions and no query code. In the journey worker of the documentation site, the size after gzip is 110341 bytes, and it was 131194 bytes.
