---
"@procedures/json": minor
---

A path query, a JSON Patch and a YAML parse each have a limit of work, and a growth test in CI holds their time in proportion to their size. The new option `maxSteps` of `queryPath`, `applyPatch` and `parseYaml` sets the limit. The new input `maxSteps` of `json.query`, `json.patch` and `yaml.parse` makes it smaller.

Results that change for a caller:

- A call that needs more steps than its limit throws the code `LIMIT`. The defaults are 5,000,000 steps for a query, and 1,000,000 steps for a patch and for the aliases of a YAML text. Before, there was no limit.
- A value with more than 1000 levels throws `LIMIT` in a patch, a diff, a merge, a copy and a comparison. A YAML text or a value for `yaml.stringify` can have 500 levels. Before, such a call ended with an overflow of the stack or with another code.
- The parse of YAML has no limit of 100 aliases now. It counts the values that the aliases copy. A text over the limit gives `LIMIT`, and not `INVALID_YAML`.
- Two keys of a YAML map with the same name are an error, for example `1` and `"1"`. Before, the last one replaced the first one.
- Each message of a YAML error has the line and the column. Some messages have other words.
- A path query on an array with more than 100,000 items gives its matches.
- A `move` from a location that does not exist to the same location is an error, as RFC 6902 tells. Before, it changed nothing and gave no error.
