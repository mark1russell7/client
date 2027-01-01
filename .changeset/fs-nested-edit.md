---
"@procedures/fs": minor
---

This release has breaking changes. `editFile()` gives the code `ERR_FS_NESTED_EDIT` for an edit of the same file in its transform. Before, an edit that the transform waited for never ended. An edit that the transform did not wait for ran after the outer edit, and now it is an error too.

Migration: return the full new text from the transform, or start the second edit after the first `editFile()` ends.

Consumers: no package of this repository calls `editFile()` in a transform. A program that imports `@procedures/fs/files` and does this needs the migration.
