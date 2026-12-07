# @procedures/sink

## 0.71.5

### Patch Changes

- 89e7385: The new procedures `sink.profiles` and `sink.flame` read the routes `GET /api/profiles` and `GET /api/flame` of the OTLP sink. `sink.profiles` gives the profiles of a window, the newest first. `sink.flame` gives the flame graph of their samples, for an optional `type` and `unit` of the values. `sinkRequest` refuses an empty or long type or unit before the request.
  
  The bundle `@procedures/bundle-mcp` keeps the two procedures out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.71.5
  - @procedures/http@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/http@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/http@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/http@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/http@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/http@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/http@0.70.11

## 0.70.10

### Patch Changes

- 6bd9498: The new procedure `sink.promql` reads the route `GET /api/promql` of the OTLP sink. It takes a window, a PromQL `query`, an optional `step` in milliseconds and an optional `time`. Without `time`, the answer has the series of a range query. With `time`, each series has one point at that time. `sinkRequest` refuses an empty or long query, a bad step and a bad time before the request.
  
  A `SinkQueryError` also has the `position` of a PromQL problem. The bundle `@procedures/bundle-mcp` keeps `sink.promql` out of its MCP tools. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.10
  - @procedures/http@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/http@0.70.9

## 0.70.8

### Patch Changes

- 4144f49: The new procedure `sink.logql` reads the route `GET /api/logql` of the OTLP sink. It takes a window, a LogQL `query` and an optional `step` in milliseconds. It gives the records of a log query, or the series of a metric query. `sinkRequest` refuses an empty or long query and a bad step before the request.
  
  A `SinkQueryError` also has the `position` of a LogQL problem. The MCP server of the dev tools gives `sink.logql` as a read-only tool. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.8
  - @procedures/http@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/http@0.70.7

## 0.70.6

### Patch Changes

- 7fe94aa: The procedures `sink.traces` and `sink.names` read the routes `GET /api/traces` and `GET /api/names` of the sink. The procedure `sink.logs` takes `text`: only the records whose body contains the text. A patch, as the rule for 0.x gives for a new feature.
- @procedures/client@0.70.6
  - @procedures/http@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/http@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/http@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/http@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/http@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/http@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/http@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/http@0.69.10

## 0.69.9

### Patch Changes

- 55a2a7e: Six new procedures read the other query routes of the sink: `sink.events`, `sink.points`, `sink.logs`, `sink.slo`, `sink.metrics` and `sink.links`. The window takes an optional `until`. A log record keeps its `eventName`. Thus the procedures cover each query route of the sink.
- @procedures/client@0.69.9
  - @procedures/http@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/http@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/http@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/http@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/http@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/http@0.69.4

## 0.69.3

### Patch Changes

- Updated dependencies [2db33f1]
  - @procedures/http@0.69.3
  - @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/http@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/http@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/http@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/http@0.68.19

## 0.68.18

### Patch Changes

- 9323692: The new package @procedures/sink gives the HTTP queries of the OTLP sink as five procedures: sink.slowest, sink.errors, sink.services, sink.trace and sink.stats. Each one reads the network and changes nothing.
  
  bundle-mcp adds the namespace sink to the tools of the MCP server, and mcp-dev-tools records the five tools in its snapshots.
  
  PATCH: before 1.0.0, a backward-compatible feature raises PATCH. The change adds tools and removes nothing.
- @procedures/client@0.68.18
  - @procedures/http@0.68.18
