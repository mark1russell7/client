---
"@procedures/fs": minor
---

This release has breaking changes. The error of `healNdjsonTail()` and `healNdjsonTailSync()` for a long line gives a lower bound of the length in `lineBytes`. Before, it gave the exact length, and the function could read the whole file for it. A line that starts the file now has the same limit as each other line. Before, it could have one byte more.

Migration: do not use `lineBytes` as the next `maxLineBytes`. Use a larger limit that the program selects, or `Infinity`.

Consumers: no package of this repository reads `lineBytes`. A program that heals a log with `maxLineBytes` and reads this field needs the migration.
