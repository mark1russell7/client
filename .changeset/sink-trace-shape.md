---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

The new procedure `sink.traceShape` reads `GET /api/trace-shape` of the sink: the shape of the traces of each service in a window. It takes `since`, `until`, `limit` and `service`, as the other window routes. A sink older than otel-sink 0.4.14 gives `SINK_TOO_OLD`. The procedure reads only, and it is not an MCP tool of `@procedures/bundle-mcp` yet.

A patch: the rule for 0.x gives a PATCH for a new feature.
