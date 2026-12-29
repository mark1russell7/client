---
"@procedures/mongo": minor
---

A partition with many short views, or with a view that becomes slow, no longer holds a normal place of the passes of `ViewMaterializer` until its end.

- A pass that held a normal place for more than 1 s gives it back before its next view, and then waits for one of the slow places. The options, the results and the order of the runs of one partition stay the same.
- A run on a normal place has a limit of 1 s. The server stops a longer run, and the pass runs the view again on a slow place with the full `maxTimeMS`. The counter `procedures.mongo.views.run.stops` counts these runs. A slow view is normal again after a run of at most 500 ms.
- **Breaking:** the order of the runs across partitions changes. Passes of other partitions can run between two views of one pass. A partition whose pass is longer than 1 s can get its last rows later than before.
- A view whose document changes while its pass runs is not run in its old form after the change.
- Each pass has a span `mongo.views.pass`. The histograms `procedures.mongo.views.pass.wait` and `procedures.mongo.views.change.delay` give the wait for a place and the time from a change to the end of its pass.
- `@opentelemetry/api` is now a dependency. Before, it was a dependency of the tests only.
