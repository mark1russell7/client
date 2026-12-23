---
"@procedures/client": patch
---

The client calls `send` of a transport in the span of the call.

Before, only the read of the answer was in the span. A transport that starts its request in `send` itself had no parent span, so its request started a second trace. The transports of the package start their request at the first read, and they do not change. A patch: a fix with no change of the API.
