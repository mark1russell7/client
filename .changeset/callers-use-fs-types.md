---
"@procedures/cue": patch
"@procedures/lib": patch
"@procedures/procedure": patch
---

The calls of `fs.*` use the types of `@procedures/fs/types` in place of local copies.

`@procedures/lib` tells what it could not read:

- `lib.audit` gives the field `error` for a package that it cannot examine, and it audits the other packages.
- `lib.rename` changes nothing when it cannot read a folder, and its `errors` name the folder. `lib.new` also names such a folder.
- `lib.importCycles` gives the field `unreadFolders`.
