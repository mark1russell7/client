---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

The procedure `sink.stitchedTrace` reads `GET /api/trace/stitched` of the sink: one trace with each trace that continues its work, and the junctions between them. It takes `id` and `hidden`. `hidden` is the access rule of the caller: the answer has no span and no log record of these services. It is not an MCP tool. A sink older than otel-sink 0.6.0 gives a `SinkTooOldError`.

`sink.events` takes `order`, an attribute key. The events with the largest numbers of the key come first, each with its number in `rank`. An older sink gives no `rank`. The rows of `sink.services` have `lastMs` and `newestMs` when the sink gives them.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
