---
"@procedures/llm": patch
---

`llm.embed` checks the length of the vectors against `dimensions` of the input. A server that ignores the field now gives the error `BAD_RESPONSE` after the first batch. Before, the call gave vectors of a different length.

PATCH: a bug fix. An input with no `dimensions` gives the same output as before.
