---
"@procedures/client": patch
"@procedures/compiler": patch
"@procedures/datastore": patch
---

The JSON Pointers come from `@mark1russell7/optional/read`, and the three packages have no copy of the functions.

- The check of a schema follows a `$ref` with an empty token: `#/$defs/` is the key `""` of `$defs`. Before, the check took `$defs` itself.
- A `$ref` with a bad percent escape has no target. Before, the check threw a `URIError`.
- A `$ref` to an anchor, for example `#name`, has no target. Before, the check took the key `name` of the schema.
- In the JSON Schema text of a datastore, `#/$defs/a%2Fb` is not the table `a/b`. Write `#/$defs/a~1b`, as the export does.
