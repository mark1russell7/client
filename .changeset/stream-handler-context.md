---
"@procedures/client": patch
---

The body of a streaming handler runs in the context of its call.

- The reader of a stream takes its items after the call returned. Before this change, the body of the handler thus ran in the context of the reader.
- Now each step of the handler has the span, `request.id`, `enduser.id` and the other context keys of its call. Its log records, nested calls and `finally` block have them too.
- With no SDK of OpenTelemetry, the stream is the same as before.

A patch: the change corrects a bug and changes no type.
