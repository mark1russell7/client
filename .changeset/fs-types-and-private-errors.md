---
"@procedures/fs": patch
---

The types have one entry, and the telemetry has no path and no content:

- The new entry `@procedures/fs/types` has the input type, the output type and the schema of each procedure, and `FsClient`, the typed client of a handler. A call through `FsClient` shows a wrong field at compile time.
- The error of a failed call gives its name and its code to the spans and the log records. The message with the path or with a part of the content goes only to the caller.

PATCH: a new entry and a repair, before 1.0.0.
