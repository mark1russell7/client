---
"@procedures/sink": patch
"@procedures/bundle-mcp": patch
---

New procedures for the coverage of the context keys, the series, the exemplars and the retired services of the OTLP sink.

- `sink.coverage` reads `GET /api/coverage`: how many records of each service and signal carry each attribute key. `sink.coverageFloors` reads `GET /api/coverage/floors`: the floors, the budgets of the series and the newest check.
- `sink.cardinality` reads `GET /api/cardinality`: the count of the series and the points of each metric.
- `sink.exemplars` reads `GET /api/exemplars`: the exemplars of the series that a PromQL query reads.
- `sink.retiredServices` reads `GET /api/trace-shape/retired`, and `sink.retireService` adds a record with `POST` on the same path.
- A fix: `SINK_ROUTE_SINCE` and `CHART_EVENTS_SINK_VERSION` gave `0.4.21` for the alerts, the service graph, the events of the charts and the notes. The release tags show that otel-sink `0.5.0` is the first version with these routes. Thus `SINK_TOO_OLD` now names a version that has the route.
- A fix: a write that passes its time limit now gives "no answer in <limit> ms" and the error type `timeout`, as a read does. Before, it gave `request_failed`.
- `@procedures/bundle-mcp` keeps the six new procedures out of the MCP tools.

A patch, as the rule for 0.x gives for a new feature and a fix.
