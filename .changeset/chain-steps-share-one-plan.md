---
"@procedures/client": patch
---

A step of `client.chain` allocates fewer bytes on the host. A chain of 200 steps allocates approximately 4.0 MB more than a chain of one step. Before, this number was 6.8 MB.

- All the chains whose steps are calls share one compiled plan. Before, the kernel compiled a new document for each chain. The plan holds no data of a caller, so two chains with the same text and a different scope each get their own result.
- A nested call has fewer asynchronous layers and makes fewer copies of its context, its metadata and its options.
- **Repair:** `metricsInterceptor()` does not change `metadata.traceparent`. Before, it made a hidden span, and the handler got the id of that span. No exporter had this span, so the trace of a nested call could point to a parent that does not exist.
- A nested call with the signal of its caller adds no listener to that signal. The scope of the caller gives it the abort.
