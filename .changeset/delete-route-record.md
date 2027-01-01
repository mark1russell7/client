---
"@procedures/mongo": patch
---

A delete that reaches the views of each partition now leaves a record.

- `ViewMaterializer` warns once when a delete tells no partition in a source that the start check did not name. The cause is a rule in `storageSources` that fails or reads no partition from the key, or a delete with no pre-image. The line has the count of the partitions, and the error of a rule that fails.
- The new histogram `procedures.mongo.views.broadcast.partitions` has one point for each change that reaches each partition of its source. Its attribute `error.type` has the class of the error of a rule that fails.
- A rule that fails on a replace or an update gives the same warning as on a delete.
- The materializer asks the rule of a source for each change, and not again for each partition. At 1,000 partitions, a delete asks it one time in place of 1,000 times.
- The routes of the changes stay the same. `@opentelemetry/api` is now a dependency of the package.
