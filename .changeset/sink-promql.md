---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

The new procedure `sink.promql` reads the route `GET /api/promql` of the OTLP sink. It takes a window, a PromQL `query`, an optional `step` in milliseconds and an optional `time`. Without `time`, the answer has the series of a range query. With `time`, each series has one point at that time. `sinkRequest` refuses an empty or long query, a bad step and a bad time before the request.

A `SinkQueryError` also has the `position` of a PromQL problem. The bundle `@procedures/bundle-mcp` keeps `sink.promql` out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
