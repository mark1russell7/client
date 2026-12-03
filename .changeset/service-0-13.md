---
"@procedures/client": minor
"@procedures/gh": minor
"@procedures/llm": minor
"@procedures/mark": minor
"@procedures/media": minor
"@procedures/mcp-dev-tools": minor
"@procedures/mongo": minor
"@procedures/peer": minor
"@procedures/server": minor
"@procedures/store": minor
"@procedures/systems": minor
"@procedures/notify": patch
---

The packages take `@mark1russell7/service` `^0.13.7` in place of `^0.11.0`. Two changes of service come with it:

- `run()` of service starts the OpenTelemetry context with `startNodeContext()` of `@mark1russell7/otel-ts`. The phase `flush the output` stops it. It starts nothing when `otel-ts` is not installed. It starts nothing when a part of the program registered a context first. Without `OTEL_EXPORTER_OTLP_ENDPOINT`, no span leaves the process.
- The profile `kubernetes()` of service has the phase `flush the output`.

The option `telemetry` of `runProcedureHost()` starts the SDK of the app before `run()`. That SDK registers the context first, so the host does not change.

The optional peer `@mark1russell7/otel-ts` of service is `^0.11.1` or later. Each of these versions needs the OpenTelemetry SDK 3 (`@opentelemetry/sdk-trace` 3, not `@opentelemetry/sdk-trace-base` 2). The optional peer `@mark1russell7/rigor-testkit` of `@procedures/notify` also takes `^0.2.0`.

The version is a MINOR: before 1.0.0, a breaking change raises MINOR. The default of `run()` changes, and the peer range of `otel-ts` gets narrower.

Migration:

- An app that has `@mark1russell7/otel-ts` before `0.11.1` installs `^0.16.1` and the SDK 3 packages of its entries. The README of `otel-ts` gives the packages of each entry.
- An app that does not want the context of service gives `run: { telemetry: false }` to `runProcedureHost()`, or `telemetry: false` to `run()` of service.
- An app with its own profile from `kubernetes()` and its own phase `flush the output` removes that phase. Service throws for a second phase of the same name.
