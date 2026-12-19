---
"@procedures/client": patch
---

`tracingInterceptor` records each call of a host in the histogram `rpc.server.call.duration` of the OpenTelemetry API. A point has the procedure and the status of the call, and no attribute of high cardinality. With no SDK, nothing changes.
