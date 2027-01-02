---
"@procedures/shell": patch
---

The package exports `lastWords` and `timeLimitFault`.

- `lastWords` gives the last lines of an error output, with no known secret.
- `timeLimitFault` gives the reason why a time limit is not correct.

PATCH: two new exports, before 1.0.0.
