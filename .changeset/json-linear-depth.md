---
"@procedures/json": patch
---

The memory of `assertJson` grows with the count of the values, not with the square of the depth.

- Before, each open level kept a full copy of its path. A value of 20 KB with 10,000 nested arrays used more than 700 MiB.
- `assertJson` has the new optional parameter `maxDepth`. A value with more levels of arrays and objects gives a `JsonError` with the new code `LIMIT`. The default is no limit.

PATCH: a repair and a new optional parameter, before 1.0.0.
