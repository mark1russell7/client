---
"@procedures/collections-testing": minor
---

The procedure `collections.testing.deepEqual` is gone, because `@mark1russell7/collections` 0.13.0 removed its function. Call `collections.deepEq` of `@procedures/collections` with the inputs `a` and `b`.

This is a MINOR before 1.0.0: a caller of the removed procedure must change its call.
