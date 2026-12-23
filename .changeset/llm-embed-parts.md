---
"@procedures/llm": patch
---

`llm.embed` gets back three parts that an earlier join of two versions did not keep.

The duration histograms of the package now have buckets in seconds, from 0.01 s to 81.92 s. The default buckets of the SDK are for milliseconds, so each run below 5 s was in one bucket. `createLlmModule()` now throws a `TypeError` when `embeddings.model` is not a model ID, and not only at the server. The log record of a failed request has `procedure.llm.error.code` and `procedure.llm.error.retryable`. A patch, as the rule for 0.x gives for a fix.
