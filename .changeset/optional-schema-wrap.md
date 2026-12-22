---
"@procedures/optional-schema": patch
"@procedures/mark": patch
---

A new package: `@procedures/optional-schema` gives the entry `/schema` of `@mark1russell7/optional` as procedures, in the namespace `optional.schema`.

- `optional.schema.pointerText` gives the JSON Pointer of a path.
- `optional.schema.schemaDecoder` decodes a value with a checker that is a sub-program.
- `schemaChecker` gives a function, so it has no procedure. `wraps.unwrapped.json` names it with its kind.

`@procedures/mark` has the new package in its dependencies, so its commands are in the CLI.

A patch, as the rule for 0.x gives for a new feature.
