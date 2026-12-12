---
"@procedures/sink": patch
---

A route of a sink that is too old gives a plain message with the version that it needs, not a raw `404`.

- `SINK_ROUTE_SINCE` gives the first sink version of each query route, from the release tags of the sink. For example, `/api/profiles` and `/api/flame` need `0.4.12`.
- On a `404` for a route that came after the first sink version, `readSinkAnswer` throws a `SinkTooOldError`. Its code is `SINK_TOO_OLD` on each face. It has the route, the path, the version that the route needs and the upgrade steps (`SINK_UPGRADE_STEPS`).
- A `404` for a route of the first sink version tells that the server is not a sink.
- `sinkErrorRecord(error)` gives the error record of `@mark1russell7/otel-ts/error`, with the trace, the procedure and the facts of the sink. `isSinkTooOld(error)` finds the code also in a copy of the error from another face.
- `SinkTooOldError` is a subclass of `SinkAnswerError`, and its name stays `SinkAnswerError`. Thus a check of the class or of the name works as before.
- Each error of the reader has its `route`.
- The package has a new dependency: `@mark1russell7/otel-ts`.

A patch, as the rule for 0.x gives for a new feature.
