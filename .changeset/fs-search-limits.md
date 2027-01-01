---
"@procedures/fs": minor
---

A host sets limits for the file procedures, and a pattern cannot block the process:

- `createFsModule()`, `confineToRoot()` and `confineFsProcedures()` have the option `limits`: `readBytes`, `hashBytes`, `writeBytes` and `entries`. The smaller of the limit of the host and the limit of the caller applies.
- `fs.hash` has the input `maxBytes`. `fs.readdir` and `fs.glob` have the input `maxEntries`.
- `fs.glob` limits the letters, the stars and the alternatives of a pattern before its search (`ERR_FS_PATTERN_TOO_LARGE`), and the time of its matches (`ERR_FS_PATTERN_TOO_SLOW`).
- A search lets the other work of the process run each 10 milliseconds, so an abort arrives.
- **Break:** a pattern with a group such as `+(a|b)`, a range such as `{1..9}`, a class such as `[[:alpha:]]`, or a `..` after a wildcard gives the code `ERR_FS_BAD_PATTERN`. Use braces and sets.

Migration: write `{a,b}` for `@(a|b)`, `{1,2,3}` for `{1..3}`, and a set such as `[a-z]` for `[[:lower:]]`. Use a search with braces for each other group.
