---
"@procedures/lib": patch
---

`lib.new` makes a package with a version of its own in a workspace with no fixed group. The package starts at `0.1.0`, and it gets the license, the repository and the other publish fields of `@procedures/client`. Before, a workspace with no fixed group gave no publish fields. A workspace with a fixed group works as before.
