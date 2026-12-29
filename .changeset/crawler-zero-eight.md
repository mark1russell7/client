---
"@procedures/llm": patch
---

The dependency `polite-crawler` is `^0.8.0`. Its transport reads at most 64 MiB of an answer, so an endless answer of an embedding server cannot fill the memory. PATCH: the public API does not change.
