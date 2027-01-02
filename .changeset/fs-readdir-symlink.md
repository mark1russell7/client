---
"@procedures/fs": minor
---

This release has breaking changes. `fs.readdir` gives the type `symlink` for a symlink. Before, the type was `other`.

Migration: where the code compares the type with `other` to find a symlink, compare it with `symlink`. A `switch` over all the types needs one more case. `fs.stat` and the `stats` of an entry do not change: they have the type of the target.

Consumers: `@procedures/lib` and the bundles call `fs.readdir`. They look only for the type `directory`, so they need no change. A host that shows the list of a folder must know the new type.
