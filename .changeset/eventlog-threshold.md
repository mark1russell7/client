---
"@procedures/eventlog": patch
---

The event type `telemetry.threshold.crossed`: a burn alert of an SLO that starts or stops becomes an event with its evidence.

- The new entry `@procedures/eventlog/threshold` has the rule, the line of a crossing, the state of the alerts, the fact and the catalog entry. A page can use it.
- `thresholdProcedures` gives the pure procedures `eventlog.threshold.check`, `lines`, `state` and `facts`. A host adds them to its module.
