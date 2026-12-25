---
"@procedures/gh": patch
---

A read of GitHub can start again after a fault of GitHub or of the link to it.

- The new entry `@procedures/gh/retry` has `retryRead`. It starts a read again after a time limit, a 5xx status, no link or a cut answer.
- A 4xx status ends the read at once. A write gets one try, because GitHub can have done it before the fault.
- `gh.api` has the new option `tries`. The default is one try, as before.
- Each read has one span with the count of its tries. The metrics are `gh.read.tries` and `gh.read.duration`.
