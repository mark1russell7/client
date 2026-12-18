---
"@procedures/client": patch
"@procedures/peer": patch
---

Each log line of a host is also a log record of OpenTelemetry, with the trace and the keys of its call.

- A host without a `logger` makes a log record of each line, through the log bridge of `@mark1russell7/otel-ts`. The console gets the same lines as before. With no logger provider, a record goes nowhere.
- A failure goes to the log in the context of its call, also after the SERVER span ended. Thus its record has the trace id, the span id, `request.id` and `enduser.id`. The hook `onError` runs in the same context.
- `recordLogger(logger)` of `@procedures/peer` makes the records and gives the lines to a logger of the app. `logger: false` gives the console only.
- `Logger` has the new optional field `keepsConsole`: the logger gets each line, and the console keeps its lines.

A patch: the rule for 0.x gives a PATCH for a new feature. The new field and the new option value are optional.
