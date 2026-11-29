---
"@procedures/llm": patch
---

`parseLlamaBench(output)` reads the output of `llama-bench -o json` of llama.cpp: one record for each test, with the speed in tokens per second. The README tells how the procedures call a local model through `llama-server`, which serves the Messages API.
