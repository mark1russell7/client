---
"@procedures/sink": patch
---

Six new procedures read the other query routes of the sink: `sink.events`, `sink.points`, `sink.logs`, `sink.slo`, `sink.metrics` and `sink.links`. The window takes an optional `until`. A log record keeps its `eventName`. Thus the procedures cover each query route of the sink.
