---
"@procedures/client": patch
---

A batched HTTP call makes one trace again, also in a browser with an instrumentation of `fetch`.

- The batcher keeps the active context of each call. A request of one call starts each step of its transport in that context. So an instrumentation of `fetch` starts its span in the trace of the call.
- A request of many calls starts in the context of its first call. So the request makes no trace of its own.
- Before, the context manager of a browser lost the context of the call between the call and the request. The `traceparent` header then carried a trace that differed from the trace in the metadata.
