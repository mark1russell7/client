---
"@procedures/client": patch
---

Each call that a `ProcedureServer` serves has a context with `request.id` and `enduser.id`, the common context keys of `@mark1russell7/otel-ts/context`. The SDK of otel-ts copies them to the host span, the nested spans and the log records of the call. A metric gets neither key.

- `request.id`: a trusted caller keeps its value. Else the call gets a new random id. The server does not use the request id of the transport, because the caller chooses it.
- `enduser.id`: a trusted caller keeps its value. Else the value is the id of the principal of the request. The principal of the server token is not an end user, so it gives no value.
- A caller that is not trusted cannot set the two keys. Its baggage goes, as before (C10).
- A nested call in the process keeps the keys of its outer call. Its own span gives its place in the trace.
- With no SDK, the call operates as before. The extra cost is one random id and one context object.

The client uses `@opentelemetry/api` only, so it writes the two keys as baggage entries. A test holds the names and the longest value equal to the keys of otel-ts. The test dependency on otel-ts goes to `^0.16.6`.

This change is a patch, as the rule for 0.x gives for a new feature.
