---
"@procedures/client": patch
---

The client applies the policy of `callShape` at each call through its transport, on HTTP, WebSocket, a port and in the process. A usual call stays a child span.

- `callEdge` of `ClientOptions` and `CallOptions` gives the facts of a call, for example `{ crossesWorkspace: true }`. `callShapePolicy` replaces the default rules.
- For a link or a junction, the host starts a new trace with a link to the client span. For a junction, the client span also links to the new trace.
- A batch of 32 or more remote calls now gives one junction for each call.

SemVer: PATCH. Before 1.0.0, a new feature raises PATCH.
