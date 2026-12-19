---
"@procedures/store": patch
---

A write-through `HybridStorage` sends its queue at once when the remote comes back.

- Before, a queued write waited for the drain timer. After a long outage, the wait was up to 5 minutes.
- A read of the remote that succeeds after a failure starts the send at once. The read is a get, a pull or a delta of the feed. A gap of the feed asks for a pull, so a resubscribe also starts the send.
- A send that succeeds empties the queue and stops the timer. A send that fails keeps the queue, and the next delay grows with the backoff.
- The storage makes one early send for each backoff period. After a failed early send, the next read that succeeds does not send again. The queue waits for the timer.
- An application that calls `syncToRemote()` when its socket connects again can stop that call.

A patch: a fix before 1.0.0.
