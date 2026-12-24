---
"@procedures/client": minor
"@procedures/mongo": minor
"@procedures/store": minor
"@procedures/comments": minor
"@procedures/copilot": minor
"@procedures/datastore": minor
"@procedures/eventlog": minor
"@procedures/gh": minor
"@procedures/llm": minor
"@procedures/mark": minor
"@procedures/mcp-dev-tools": minor
"@procedures/media": minor
"@procedures/peer": minor
"@procedures/server": minor
"@procedures/service": minor
"@procedures/systems": minor
---

Each package takes `@mark1russell7/service` `^0.15.1` in place of `^0.13.7`, and `@mark1russell7/otel-ts` `^0.16.9`.

`@procedures/client`, `@procedures/copilot`, `@procedures/eventlog` and `@procedures/llm` take `@mark1russell7/quantity` `^0.6.0`, the version of service. Thus a browser bundle holds one copy of it.

A minor, because the change breaks a host that has service 0.13. `@procedures/peer`, `@procedures/server`, `@procedures/copilot` and `@procedures/mcp-dev-tools` have service as a peer, and the new range does not hold 0.13 or 0.14. No export and no type of these packages changes.

To move a host:

1. Set `@mark1russell7/service` to `^0.15.1` in the host.
2. If the host has `@mark1russell7/otel-ts`, set it to `>=0.16.9 <0.22.0`, the peer range of service 0.15.
3. Install, and read the lockfile: one process must have one copy of service. Two copies do not share the state of a lifecycle.

New for a host with a tracer provider: `run()` of service makes the spans of requests, workers and jobs without code. The listeners of `createProcedureHost()` keep their own call context, so a call has one server span as before. The HTTP server of `runDevToolsServer()` had no span. With service 0.15 it has one server span for each request.
