---
"@procedures/client": minor
"@procedures/peer": minor
"@procedures/shell": minor
---

Tracing is a default of the procedures host, and each command of `@procedures/shell` is a span.

- `createProcedureHost()` adds `tracingInterceptor` as its outermost interceptor. With an SDK of OpenTelemetry, a host call is a `SERVER` span, and a nested call is an `INTERNAL` span.
- The option `tracing: false` of `createProcedureHost()` and `createPeer()` turns the default off.
- A policy can already have a tracing interceptor that makes spans. Then the host adds no second one, so a call keeps one `SERVER` span.
- `makesApiSpans(interceptor)` of `@procedures/client` tells if an interceptor makes spans of the OpenTelemetry API.
- `runCommand` and `streamCommand` make one span for each program. Its name is the program name.
- The span has `process.executable.name`, `process.pid` and `process.exit.code`. A failure adds `error.type` and the status `ERROR`.
- The span never holds an argument, the environment, the working folder or the output.
- The child gets `TRACEPARENT` and `TRACESTATE` of the span. A variable of the option `env` wins over them.
- With no SDK, the host and the helpers make no span.

The SemVer rule: a new default that adds spans changes the behaviour. Before 1.0.0, a break raises MINOR.

To migrate, remove a tracing interceptor that the app adds by hand, or keep it. The host does not add a second one. Set `tracing: false` to keep the old behaviour.
