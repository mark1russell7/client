---
"@procedures/access": patch
"@procedures/apps": patch
---

The rights of an app, and the check of a call against them, have one home: the new entry `@procedures/access/app-rights`.

- The entry has `APP_FAMILIES`, `APP_RIGHTS`, `rightOfProcedure`, `rightsOfCall`, `permitsProcedure`, `proceduresOfRights` and `exposeOfRights`. `@procedures/apps` exports them from there, and it has no copy.
- `refusalOfCall` gives the reason why the rights do not permit a procedure, or undefined. A host gives the names of the procedures that it opens, and each other procedure is refused.
- `rightsOfProcedures` gives the rights that a list of procedures needs. So a host gives only its procedure names, and has no map from a procedure to a right.
- `readRights` gives the rights that only read, for a call that writes nothing.
- The family `workflows` has the procedures of a host for its saved workflows. `workflows.list`, `workflows.read` and `workflows.readRun` need `workflows.read`. `workflows.save`, `workflows.remove` and `workflows.run` need `workflows.write`.
- The browser can use the entry: it has no I/O.

A patch: the rule for 0.x gives a PATCH for a new feature. No release has the names that move.
