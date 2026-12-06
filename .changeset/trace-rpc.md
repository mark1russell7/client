---
"@procedures/client": patch
---

The spans of the calls follow the stable RPC semantic conventions of OpenTelemetry (`@opentelemetry/semantic-conventions` 1.45). Each client, host and nested span has `rpc.system.name` and `rpc.method`. The value of `rpc.system.name` is `procedures`. The value of `rpc.method` is the name of the procedure with dots, for example `users.get`.

A client span also has `server.address` and `server.port` when the transport knows them. The `HttpTransport` and the `WebSocketTransport` read them from their URL. The new optional field `serverAddress` of a `Transport` gives them.

A failed span has `error.type`. The value is the error code, else the name of the error class. A failed call with a code also has `rpc.status_code`, and it keeps `procedure.error.code`. An error item of a transport also gives the client span the status of an error. Before, only a thrown error did.

Each retry of a call has the attribute `procedure.request.resend_count`: 1 for the first retry. The conventions have no RPC attribute for a retry.

The span of each try is active while the transport sends. Thus a handler in the process and the instrumentation of the network become its children. With no SDK, the client makes no span, as before.

This change is a patch, as the rule for 0.x gives for a new feature.
