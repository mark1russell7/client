---
"@procedures/workflow": patch
---

A host can now give an agent the operations of a workflow builder: list, read, save, remove, run and read a run. The host gives its ports to `createWorkflowHostModule`. No server of this release has these procedures by default.

- `createWorkflowHostModule` gives the procedures `workflows.list`, `read`, `save`, `remove`, `run` and `readRun`. The host gives its store, its runner, its run records and its access decision.
- A caller with no right gets an answer with the reason, not an error.
- A save with the `updated` of the read gets the answer `conflict` when a different save came after it.
- A run goes on when the caller loses its connection. A second call with the same `key` gives the same run.
- `builderOperations` and `HOST_OPERATIONS` list the operations of the builder as data. A test compares the list with the procedures and with the tools of an MCP server.
- The span `workflows.run.toEnd` covers a run from its start to its end, in the trace of the call.

`workflowModule` and `@procedures/workflow/register` do not change.
