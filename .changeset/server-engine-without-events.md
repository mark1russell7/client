---
"@procedures/client": patch
---

A new class `ServerEngine` is the procedure server without the remote events and without the collection procedures.

- `ProcedureServer` extends `ServerEngine`. Its option `events` takes the same values as before, so no caller changes.
- The option `events` of `ServerEngine` takes an `EventPublisher`, or another object with the new interface `ServerEvents`.
- `server.registerProcedures(createCollectionProcedures(name))` gives the engine the procedures of a collection.
- A bundle that uses `ServerEngine` has no publisher, no live state, no code of the subscriptions and no query code. In the journey worker of the documentation site, the size after gzip is 110341 bytes, and it was 131194 bytes.
