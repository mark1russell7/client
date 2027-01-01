---
"@procedures/json": minor
---

A JSON Pointer in the fragment form decodes its percent escapes before the split into tokens, as section 6 of RFC 6901 tells.

- `#/a%2Fb` is now the key `b` in the object `a`. Before, it was the key `a/b`.
- `#%2Fa` is now the same as `#/a`. Before, it was an error.
- A pointer without `#` does not change.

MINOR: a breaking change before 1.0.0. To migrate:

- Does your code write a `/` of a key as `%2F` in a fragment? Write `~1`, for example `#/a~1b`.
