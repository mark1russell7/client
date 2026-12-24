---
"@procedures/lib": patch
"@procedures/node": patch
"@procedures/shell": patch
"@procedures/compiler": patch
"@procedures/datastore": patch
"@procedures/geo": patch
"@procedures/schedule": patch
---

Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.

A PATCH, because this is a bug fix with no change of the API.
