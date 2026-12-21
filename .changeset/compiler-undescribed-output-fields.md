---
"@procedures/compiler": patch
---

The wraps gate counts the output fields with no description. `undescribedOutputFields(manifest)` gives each field of an object output with no description, as `<function>.<field>`. A field takes the description of a definition through its `$ref`, as the MCP face does. `Coverage` has the optional count `undescribed`. `raisedRatchet()` keeps the lower count, and `undescribedRose()` is true when a count goes above its ratchet. The monorepo holds the count of each home in `wraps.coverage.json`, so it can only go down.

PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The new field of `Coverage` is optional, and a ratchet with no count gives the same result as before.
