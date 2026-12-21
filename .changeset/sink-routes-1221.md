---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

Three new procedures read the routes of otel-sink 0.4.21: `sink.alerts` (`GET /api/alerts`), `sink.serviceGraph` (`GET /api/service-graph`) and `sink.chartEvents` (`GET /api/chart-events`).

- The request builder examines the rules of the sink before a request: a service graph window of at most 24 hours, at most 32 names and 16 tags, and no comma in a name or a tag.
- A sink older than 0.4.21 answers with a `404`, and each procedure gives `SINK_TOO_OLD`.
- The three procedures read only. They are in the registry, but they are not MCP tools of `@procedures/bundle-mcp` yet.
- New tests: the telemetry of each procedure with `captureTelemetry`, property tests of the request builder with seeds from `rigor-generators`, and fault tests of the client with the plans of `rigor-chaos` through `rigor-proxy`.

A patch: the rule for 0.x gives a PATCH for a new feature.
