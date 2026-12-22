---
"@procedures/client": patch
---

A `ProcedureServer` with a `tracingInterceptor` gives one point of `rpc.server.call.duration` for each call, also when the handler does not start.

- A refusal at the door is a point: no credentials, a limit, a drain or a path outside the expose rule of the principal.
- A capability that the server cannot narrow gives a point too.
- A call that its signal or its narrowing stops before the interceptors is a point too.
- A path with no procedure gives `rpc.method` the value `_OTHER`, as the RPC semantic conventions give. A caller cannot make one series for each text that it sends.
- The repeat of a keyed call gets the first result without a handler, and it gives its own point.

Before, these calls gave no point, so the error rate of a host did not show them. A patch: the rule for 0.x gives a PATCH for a new feature. The public API does not change.
