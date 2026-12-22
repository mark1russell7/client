---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

Two new procedures read each record of a window, one page at a time: `sink.logsPage` (`GET /api/logs/page`) and `sink.tracesPage` (`GET /api/traces/page`).

- Each answer has the records, `total` (the count of all the matches) and `next` (the cursor of the next page, or null).
- The input is the input of `sink.logs` or `sink.traces`, and `cursor`. The request builder refuses a bad cursor before the request.
- They need otel-sink 0.4.20. An older sink gives `SINK_TOO_OLD`.
- The two procedures read only. They are in the registry, but they are not MCP tools of `@procedures/bundle-mcp`.

A patch: the rule for 0.x gives a PATCH for a new feature.
