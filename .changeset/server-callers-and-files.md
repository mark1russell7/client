---
"@procedures/peer": patch
"@procedures/client": patch
---

A caller of a host cannot hold a call or a file open, and it cannot use the rights of another caller.

- A caller that leaves before the head of a stream call ends the call. Before, the call stayed in flight for ever.
- A request of `staticFace()` that closes before the send leaves no open file.
- An error of a route that is not a procedure goes to the error policy and the log of the host. The caller gets "internal error". Before, it got the text of the error, and the log had no line.
- Each network face drops the metadata key `connectionId` from a request. Before, a caller over HTTP could end the live key of a WebSocket caller.
- The id of a WebSocket connection is random. Before, two faces of one host could give one id to two connections.
- The face with the longer base path gets its requests first. Before, a full face at `/rpc` took the requests of a read-only face at `/rpc/read`.
- A host writes a warning when a listener is not on loopback and the host authenticates no caller.

PATCH: repairs of faults, and a new optional option `server` of `httpTracker()`, before 1.0.0.
