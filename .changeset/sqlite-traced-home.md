---
"@procedures/sqlite": patch
"@procedures/bundle-mcp": patch
---

The SQLite procedures and `SqliteStorage` use `@mark1russell7/sqlite` 0.10.1, and each statement has a span.

- Each database opens with the trace of `@mark1russell7/sqlite/otel`. Each statement and each transaction has a CLIENT span under the active span. The span has the file name as `db.namespace`, or `memory`. It has no folder, no SQL text and no value.
- The new procedures are `sqlite.checkIntegrityInBackground`, `sqlite.hasNoopCheckpoint`, `sqlite.setAutocheckpoint` and `sqlite.statementFacts`. They are not MCP tools of `@procedures/bundle-mcp` yet.
- `sqlite.checkIntegrityInBackground` reads a file only in the root of a host with a root.
- `sqlite.checkpoint` takes the mode `NOOP`.

A patch: the rule for 0.x gives a PATCH for a new feature. No released export goes or changes its type.
