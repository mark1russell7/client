---
"@procedures/cue": patch
"@procedures/lib": patch
"@procedures/procedure": patch
---

The calls of `fs.*` use the types of `@procedures/fs/types` in place of local copies.

`lib.audit` gives the field `error` for a package that it cannot examine, and it audits the other packages.
