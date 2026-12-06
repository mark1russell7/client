---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

The new procedure `sink.logql` reads the route `GET /api/logql` of the OTLP sink. It takes a window, a LogQL `query` and an optional `step` in milliseconds. It gives the records of a log query, or the series of a metric query. `sinkRequest` refuses an empty or long query and a bad step before the request.

A `SinkQueryError` also has the `position` of a LogQL problem. The bundle `@procedures/bundle-mcp` keeps `sink.logql` out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
