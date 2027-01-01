---
"@procedures/fs": minor
---

The inputs are strict, the types have one entry, and the telemetry has no path and no content:

- **Break:** each procedure refuses an unknown field of its input with `VALIDATION_ERROR`, and the error names the field. Before, a field with a typing error had no effect and no error.
- The new entry `@procedures/fs/types` has the input type, the output type and the schema of each procedure, and `FsClient`, the typed client of a handler.
- The error of a failed call gives its name and its code to the spans and the log records. The message with the path or with a part of the content goes only to the caller.

Migration: give each call only the fields of its input. A call through `FsClient` shows a wrong field at compile time.
