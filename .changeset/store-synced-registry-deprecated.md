---
"@procedures/store": patch
---

The synced registry of procedures is deprecated. The next MINOR removes it.

- A search of 60 repositories found no user. The program store (`ProgramStore`, `procedure.define`, `procedure.store`) does the same work.
- Deprecated exports: `SyncedProcedureRegistry`, `getProcedureStore`, the five `create...SyncedRegistry` factories, `ProcedureStorageAdapter`, the serialization functions, `createDynamicHandlerLoader` and their types. The inputs `persist` and `handlerRef` of `procedure.register` are deprecated too.
- `procedure.register` with `persist` now fails when the store cannot write the record. Before, it answered that it stored the procedure.
- A store that waits for its remote keeps the record in its queue, so `procedure.register` with `persist` then succeeds and tells it.
- A record that a pull reads no longer changes the effects, the calls or the root rules of a procedure with a handler. Only its description and its tags apply, also with the policy `merge`.

PATCH: a deprecation notice and two repairs, before 1.0.0.
