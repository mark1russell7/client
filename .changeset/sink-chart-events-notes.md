---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

New procedures for the events of the time charts of the OTLP sink (otel-sink 0.4.21 and later).

- `sink.chartEvents` reads `GET /api/chart-events`: the event records of the logs and the notes of persons in a window, with the count of each kind. It takes `names`, `notes`, `tags` and `matchAny`.
- `sink.addNote`, `sink.changeNote` and `sink.deleteNote` write a note through `POST /api/annotations`, `PATCH /api/annotations/{id}` and `DELETE /api/annotations/{id}`.
- The new option `writeFetch` sends the note writes. Its default is `defaultSinkWriteFetch()`, with the loopback hosts of the sink. The new option `noteHeaders` gives the headers for the request hook of the sink.
- A refused note write gives a `SinkNoteError` with a code. A sink with no note route gives `SINK_TOO_OLD`, with the version that the route needs.
- Each request to the sink is now a client span `{method} {url.template}` and one value of `http.client.request.duration`. The request carries the trace context.
- `@procedures/bundle-mcp` keeps the four new procedures out of the MCP tools.
- `@opentelemetry/api` is now a dependency of `@procedures/sink`.

A patch, as the rule for 0.x gives for a new feature.
