---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

The procedure `sink.traceql` sends a TraceQL query to `GET /api/traceql` of the sink. It takes the window, `query`, `spans` and `hidden`. `hidden` is the access rule of the caller: the query does not see the spans of these services. A sink older than otel-sink 0.4.17 gives a `SinkTooOldError`. `sink.traceql` is not an MCP tool.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
