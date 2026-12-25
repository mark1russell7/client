---
"@procedures/client": patch
---

`watchFailure(next, failed)` tells an interceptor each failure of a call: the error of the call, and the error of a later step of its stream.

A `catch` around `next()` sees no failure of a stream after its first item.
