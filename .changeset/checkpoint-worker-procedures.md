---
"@procedures/sqlite": patch
"@procedures/bundle-mcp": patch
---

`@procedures/sqlite` has the worker of checkpoints of `@mark1russell7/sqlite` as procedures.

- `sqlite.startCheckpointWorker` starts a thread that copies the WAL files of databases into their files, and gives its handle. `handle.close` and the end of the handle scope stop the thread.
- `sqlite.checkpointWorker.pause`, `.resume`, `.round` and `.startLog` take the handle. A round gives the outcome of each file.
- Each pause, each round and each log start gives a span below the span of the call, a duration metric and a log record. Each file of a round has a span below the span of the round, with the times of the thread.
- A file that is behind, a slow checkpoint, a fault and a thread that ends with no stop give log records. The signals have the name of a file, with no folder.
- The start and each resume give a span, a duration metric and an ERROR record for a failure.
- The MCP server of `@procedures/bundle-mcp` does not show the five procedures as tools, because an agent has no use for a thread of checkpoints.
