---
"@procedures/client": patch
"@procedures/peer": patch
---

A process with an OpenTelemetry SDK and no registered propagator keeps the trace of each call. Before this fix, `propagation.extract` read no `traceparent` in such a process. Thus each call of the host started a new trace, against the doc of the host.

When no registered propagator reads a W3C field, a W3C fallback reads and writes it: `traceparent`, `tracestate` and, on an internal call, `baggage`. The fallback registers no propagator and no context manager. A registered propagator that reads the field keeps its decision. The host accepts baggage only from a trusted caller, as before. A patch, as the rule for 0.x gives for a fix.
