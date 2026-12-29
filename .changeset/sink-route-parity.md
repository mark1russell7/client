---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

Each route of the sink now has a procedure or a written reason for none, and a failed request leaves a log record.

- The new procedure `sink.flameSpans` gives the spans of one function of the flame graph. It reads `GET /api/flame/spans` of `@mark1russell7/otel-sink` 0.6.0. It is not an MCP tool of `@procedures/bundle-mcp`.
- A failed request to the sink gives one log record of severity WARN, with the trace link of its span. The record has the method, the path template, the host, the port, the status and the error type. It holds no value of the input.
- A test compares the routes of `@mark1russell7/otel-sink` with the procedures. It fails for a route with no procedure and no reason.
