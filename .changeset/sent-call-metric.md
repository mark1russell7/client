---
"@procedures/client": patch
"@procedures/peer": patch
---

`Client` records each try that it sends in the histogram `rpc.client.call.duration` of the OpenTelemetry API. A point has the procedure, the status of the try and the address of the server. A failed try also has `error.type`. With no meter provider, the client records nothing. The docs of the `tracing` option of `createProcedureHost()` name the points of the host.
