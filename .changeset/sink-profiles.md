---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

The new procedures `sink.profiles` and `sink.flame` read the routes `GET /api/profiles` and `GET /api/flame` of the OTLP sink. `sink.profiles` gives the profiles of a window, the newest first. `sink.flame` gives the flame graph of their samples, for an optional `type` and `unit` of the values. `sinkRequest` refuses an empty or long type or unit before the request.

The bundle `@procedures/bundle-mcp` keeps the two procedures out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
