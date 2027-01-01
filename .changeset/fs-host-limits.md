---
"@procedures/fs": patch
---

A host sets limits for the file procedures. `createFsModule()`, `confineToRoot()` and `confineFsProcedures()` have the option `limits`: `readBytes`, `hashBytes`, `writeBytes` and `entries`. The smaller of the limit of the host and the limit of the caller applies.

`fs.hash` has the input `maxBytes`. `fs.readdir` and `fs.glob` have the input `maxEntries`.

PATCH: new options, before 1.0.0.
