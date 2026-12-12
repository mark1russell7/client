---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

A new procedure: `sink.traceShapeRatchet` reads the route `GET /api/trace-shape/ratchet` of the OTLP sink (otel-sink 0.4.16 and later).

- The sink checks the shape of the traces each day. The procedure gives the count of the checks, the time of the newest check, the ratchet of each measure of each service, and the losses.
- The reader also takes the silence fields of a newer sink: `silentRuns`, `longestGap` and `quiet`. A verdict of an older sink has no silence fields.
- A sink older than 0.4.16 answers `404`, and the procedure throws `SINK_TOO_OLD` with the upgrade steps.
- `@procedures/bundle-mcp` keeps `sink.traceShapeRatchet` out of the MCP tools, as `sink.flame`. A separate change can add it to the pins of the tool list.

A patch, as the rule for 0.x gives for a new feature.
