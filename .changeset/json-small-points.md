---
"@procedures/json": minor
"@procedures/bundle-mcp": patch
"@procedures/client": patch
"@procedures/client-collections": patch
"@procedures/mcp-dev-tools": patch
---

`@procedures/json` repairs small faults in paths, patches, merges, YAML and CSV, and has the new procedure `json.mergeThreeWay`.

New:

- The procedure `json.mergeThreeWay` joins two changes of one value and gives each conflict as data. `@procedures/bundle-mcp` keeps it out of the MCP tools.
- `json.query` has the option `matchValues`. With `false`, each match has only its pointer.
- `parsePointer` and `parsePath` have the option `prototypeKeys: "read"`. `json.query` uses it, so it accepts each pointer that it gives.
- The parameters of the functions have the read-only type `JsonInput`, so a caller needs no cast.

Changes of behavior:

- `diffJson`, `mergePatch`, `applyPatch` and `stringifyYaml` refuse a value that is not JSON, with the code `NOT_JSON`.
- `assertJson` accepts an object that is at two places of a value. It refuses an object that is in itself, and a value whose shared parts have more than 1,000,000 values in a copy.
- `json.diff` gives the shortest list of changes of an array, up to a limit of work.
- The work of `json.diff`, `json.merge` and `mergeThreeWay` no longer grows with the square of the depth.
- `mergeThreeWay` keeps the order of the keys of `ours`. The new keys of `theirs` come after them.
- In a path, the `$` of `$ref` or `$defs.a` is a part of the name. A quoted key has the escapes of RFC 9535, and another escape is an error.
- The matches of `..` have each location one time.
- `parseYaml` with `all: true` gives no null for an end marker with no document before it, and a text with one document and such a marker is not an error. The error of a second document names the option `all`.
- `stringifyYaml` refuses a bad `indent` or `lineWidth` with the code `INVALID_YAML`.
- `stringifyCsv` refuses the rows that `parseCsv` does not give again. These are a row with no field, a row with more fields than names, and an equal name two times.
- `formulaSafe` also guards a formula after a separator in the text, and the full-width forms of the signs.

The documents name RFC 7396 for the JSON merge patch. It replaces RFC 7386. In `@procedures/client`, `@procedures/client-collections` and `@procedures/mcp-dev-tools`, only this text and the description of an input change.

MINOR of `@procedures/json`: before 1.0.0, a breaking change raises MINOR, and some functions refuse an input that they accepted before. PATCH of the others: no export changes.
