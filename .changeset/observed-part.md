---
"@procedures/client": patch
"@procedures/pages": patch
---

The entry `@procedures/client/observed` has the span of a part of a call and the time budget of a call of a host. `observedPart` puts a part in a child span with a point of its histogram and a log record of a failure. `withinBudget` ends the wait for a function after its time budget, on a clock that a test can give. The pages use the two functions, and their copy goes away. Their spans, metrics and errors stay the same.

A patch: the rule for 0.x gives a PATCH for a new feature.
