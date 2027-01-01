---
"@procedures/fs": minor
---

**Break:** `fs.readdir` gives the type `symlink` for a symlink, and `FileType` has the value `Symlink`. Before, the type was `other`.

Migration: where the code compares the type with `other` to find a symlink, compare it with `symlink`. A `switch` over all the types needs one more case. `fs.stat` and the `stats` of an entry do not change: they have the type of the target.
