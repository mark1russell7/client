---
"@procedures/json": minor
"@procedures/llm": minor
---

`json.validate` and `validateJson` use the checker of `@mark1russell7/optional/schema`, so they examine each keyword of JSON Schema draft 2020-12. The second checker of this package is gone. The official JSON Schema Test Suite runs in CI.

Results that change for a caller of `@procedures/json`:

- A verdict with an empty `unchecked` is complete. `unchecked` lists the words of the schema that are not keywords of the draft, also behind a `$ref`. It does not list `not`, `oneOf`, `uniqueItems` and the others now, because the check examines them.
- The check examines the value schemas of `patternProperties`, a recursive schema at each level, `-0`, and `multipleOf` with a very small number. A length counts code points, and a pattern has the flag `u`.
- A schema that is not valid throws `INVALID_SCHEMA`. Examples are a `$ref` with no target, a bad pattern and a `$schema` of another draft. Before, the check ignored these parts.
- A pattern that has no linear time is not valid by default. The function has the option `patterns: "any"` for a schema that the program trusts.
- The issue of a missing key has the pointer of the key. Before, it had the pointer of the object. Some messages have other words.
- A check has limits of steps, levels and errors. The input `maxSteps` makes the limit of steps smaller. A check that stops before it has a verdict gives `valid: false`, and the new field `stoppedAt` names the limit.
- The message of `INVALID_SCHEMA` has no name of the schema. The new field `problems` of `JsonError` has the full text of each problem, for a program in the same process.
- The new input `schemas` gives more documents for a `$ref`.
- `assertJson` throws the new code `LIMIT` for a value with more than 1000 levels.
- The export `NOT_EXAMINED` is gone. Use `SUPPORTED_KEYWORDS` of `@mark1russell7/optional/schema`.

Results that change for a caller of `llm.structured`:

- A schema that is not valid gives `INVALID_SCHEMA` before the first request.
- An answer that the full schema refuses gets a new try. Before, some of these answers came back as valid.
- When the check of an answer stops at a limit, the error is `INVALID_OUTPUT`, with no new request.
