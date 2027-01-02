---
"@procedures/browser": patch
---

Each render and each page of a session writes its output file in one step.

- A reader of the output file sees the old file or the new file, and no part of a file.
- A copy that fails, for example on a full disk, keeps the old output file.

PATCH: a repair, before 1.0.0.
