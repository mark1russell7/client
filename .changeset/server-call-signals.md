---
"@procedures/client": patch
---

A server on Node.js 22 keeps no record of a call after the call ends. Each call with a request signal joined the signal
of the server through `AbortSignal.any`. On Node.js 22, that function keeps a record of each call until the server stops:
approximately 100 bytes of objects for each call. Each call has a signal of its own, and a stop aborts the calls in flight.
