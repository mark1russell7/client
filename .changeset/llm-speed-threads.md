---
---

The script packages/llm/bench/speed-run.ts skips a count of threads above the count of processors, and it takes the CPU name of llama-bench when Node gives "unknown". The script is not in the package.
