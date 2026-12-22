---
"@procedures/client": patch
"@procedures/peer": patch
---

The context of a call on the HTTP face and the WebSocket face comes from the scope of its request.
`ctx.scope` is a `call` child of the scope that the HTTP transport of `@mark1russell7/service` makes.
It has the signal, the deadline (the header `timeout-ms` included) and the trace of the request.
`ctx.scope.get(PRINCIPAL)` gives the principal. A nested call runs in a `call` child of the scope of its parent.
`procedureHandler` and `upgradeHandler` accept the scope of a request as an optional last argument.
A host gives it to them for each listener that it owns. When the time of the scope passes, the call ends with `TIMEOUT`.
Without a scope, a call reads these facts from its request as before.
