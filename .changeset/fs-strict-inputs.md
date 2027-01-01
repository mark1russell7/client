---
"@procedures/fs": minor
---

**Break:** each file procedure refuses an unknown field of its input with `VALIDATION_ERROR`, and the error names the field. Before, a field with a typing error had no effect and no error.

Migration: give each call only the fields of its input. A call through `FsClient` of `@procedures/fs/types` shows a wrong field at compile time.

MINOR: a break, before 1.0.0.
