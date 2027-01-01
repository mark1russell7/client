---
"@procedures/lib": patch
---

`@procedures/lib` tells which folders it could not read:

- `lib.rename` changes nothing when it cannot read a folder, and its `errors` name the folder. `lib.new` also names such a folder.
- `lib.importCycles` gives the field `unreadFolders`.

PATCH: a repair and a new optional field, before 1.0.0.
