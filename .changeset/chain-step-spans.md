---
"@procedures/client": patch
---

A composed procedure gives one child span for each step, and its trace has the shape of its static graph.

- Each step of `client.chain` gives an `INTERNAL` span `client.chain step`. Each task of `client.parallel` gives a span `client.parallel task`. The branch of `client.conditional` that runs gives a span `client.conditional branch`. Each span has the attributes `procedure.step.index`, `procedure.step.id` (the `$name`, else the index) and `procedure.step.method`.
- The calls of a step are children of its span. The tracing interceptor gives a nested call the active span as its parent, when that span is in the trace of the parent. Before, the parent was always the span of the parent invocation.
- `CallEffect` has the new optional field `trace`: the trace context of the step of the call.
- The shape gate (`src/tracing/chain-shape.ts`, not exported) reads the static graph of a program and compares the step spans of a trace with it.

A patch: the rule for 0.x gives a PATCH for a new feature. With no SDK of OpenTelemetry, no span starts and no behaviour changes.
