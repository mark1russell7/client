---
"@procedures/eventlog": patch
---

The follow of a live query, and the event type `db.document.changed`.

- The new function `followStep` gives the events of a topic after the cursor of a live query. A resume after a restart of the host thus gives only the changes. A cursor that the log does not know gives a reset with the head. Each step applies the access rule of the reader.
- Each step is a span `eventlog.follow` and a point of the histogram `procedures.eventlog.follow.duration`. `@opentelemetry/api` moves to the dependencies.
- The new functions `documentChangedEntry`, `documentChangedFact` and `documentChangedData` give the catalog entry and the fact of one write of a document. The fact names the changed fields and holds no field value. The JSON Schema of the data refuses each other field.
- The new function `changedRows` folds events into one change for each row.

A patch: the rule for 0.x gives a PATCH for a new feature.
