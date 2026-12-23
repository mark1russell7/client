---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

Two procedures write the silences of the alerts of the sink. `sink.addSilence` sends `POST /api/alerts/silences`, and `sink.endSilence` sends `DELETE /api/alerts/silences/{id}`. The host gives the headers of the request hook of the sink with the option `silenceHeaders`. A refusal gives a `SinkSilenceError` with a code. A sink older than otel-sink 0.6.0 gives `SINK_TOO_OLD`. The two procedures are not MCP tools.

A correction: `SINK_ROUTE_SINCE` gave `0.5.1` for `/api/coverage/floors` and `/api/cardinality`. The sink has no release 0.5.1. The first release with these routes is `0.6.0`.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
