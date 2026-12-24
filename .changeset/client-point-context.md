---
"@procedures/client": patch
---

Each point of `rpc.server.call.duration`, `procedures.server.call.depth` and `procedures.server.call.nested` has the span of its call in its context. Before, the context had the span of the caller or no span. Thus an SDK with exemplars links a slow point to the trace of that call, and no attribute of the point has an id.
