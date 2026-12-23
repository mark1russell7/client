---
"@procedures/client": patch
---

`metricsInterceptor` and the procedure `host.metrics` tell more of the real traffic of a host.

- `requests` counts the calls that came from a caller of the host, without the nested calls. It has their number, the sum and the maximum of their time, and `waitMs`: the part of the time in which the event loop had no work.
- `steps` of `client.chain` has the sum of the steps of the calls and the steps of the longest program.

Each new field is optional. The new types are `RequestMetrics`, `ChainMetrics` and `MetricsInterceptorOptions`. A PATCH, as the rule for 0.x gives for a new field.
