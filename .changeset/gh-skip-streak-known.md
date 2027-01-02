---
"@procedures/gh": patch
---

A row of `countGreenSkips` has the new field `streakKnown`. It is false when the case gave no streak. Then the streak 1 is the least value, not a measured one.

PATCH: a new output field, before 1.0.0.
