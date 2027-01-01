---
"@procedures/mongo": minor
---

The passes of `ViewMaterializer` share a fixed count of places. A partition with many short views no longer holds a normal place until its last view. The same is true for a view that becomes slow.

- A pass that held a normal place for more than 1 s gives it back before its next view. Then it waits for one of the slow places. The options, the results and the order of the runs of one partition stay the same.
- A run on a normal place has a limit of 1 s. The server stops a longer run, and the pass runs the view again on a slow place with the full `maxTimeMS`. The counter `procedures.mongo.views.run.stops` counts these runs. A slow view is normal again after a whole run of at most 500 ms.
- **Breaking:** the order of the runs across partitions changes. Passes of other partitions can run between two views of one pass. A partition whose pass is longer than 1 s can get its last rows later than before.
- This text of the README stays true: "A pass computes only the views whose sources changed, in the order of their dependencies." The runs of one partition also stay one at a time.
- **Migration:** a host changes no code and no option. A host must not read the end of a pass of one partition as the end of a pass of another one. The known callers are one application, and it does not do that. This count has only the code that the author of the change can read.
- A pass can give way because another process holds the view. Then the histogram gets the delay of the change one time, at the end of the pass that writes it. The view does not run again later when another pass wrote it before.
- After `stopIntake()`, a pass that waits for a place starts no view, and a pass that runs ends after its current view. The next start runs each view.
- The attribute `error.type` of a failed view has the class of the cause, for example `MongoServerError`.
- A view whose document changes while its pass runs is not run in its old form after the change.
- Each pass has a span `mongo.views.pass`. The histograms `procedures.mongo.views.pass.wait` and `procedures.mongo.views.change.delay` give the wait for a place and the time from a change to the end of its pass.
- `@opentelemetry/api` is now a dependency. Before, it was a dependency of the tests only.
