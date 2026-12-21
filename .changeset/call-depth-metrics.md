---
"@procedures/client": patch
---

Each call gives the metrics of its depth, next to `rpc.server.call.duration` and `rpc.client.call.duration`.

- `procedures.server.call.depth` and `procedures.server.call.nested`: the depth of the deepest nested call and the number of nested calls of each call of a host.
- `procedures.server.handler.duration`: the time of the handler of each call of a host with a value. The part of the interceptors and the validation is the call duration less this time.
- `procedures.call.refusals`: each refused call, with its reason (`procedures.refusal.reason`). A refusal that goes up through its callers counts one time.
- `procedures.call.deadline_hits`: each call that a timeout or the deadline of a capability ended.
- `procedures.client.call.retries`: each try of a client after the first try of a call.
- `procedures.client.queue.duration`: the wait of a call in the queue of the rate limit middleware.

A patch: the rule for 0.x gives a PATCH for a new feature. The public API does not change. With no meter provider, the API records nothing.
