---
"@procedures/client": patch
"@procedures/apps": patch
"@procedures/pages": patch
"@procedures/workflow": patch
---

One home for the telemetry wrapper of a package of procedures.

- The new entry `@procedures/client/observed` has `createProcedureTelemetry`, `errorTypeOf`, `OBSERVED_ATTRIBUTES` and `OBSERVED_DURATION_BUCKETS`. It gives a span, a duration point and a log record for each call.
- The packages `apps`, `pages` and `workflow` each had a copy of `observed`. They now call the new entry. Their names, their metrics and their attributes stay the same.
- A failed call of `pages` now has an exception event with the type of the error only. The event had the message and the stack of the error before. The status of a failed call of `apps` now has the type of the error as its message.

A patch: the rule for 0.x gives a PATCH for a new feature.
