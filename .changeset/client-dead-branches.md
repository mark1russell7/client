---
"@procedures/client": patch
---

The timeout, the retry and the circuit breaker lose branches that no call can reach, and `getRefWhen` and `getRefName` lose a second read of the same field. The behavior is the same.
