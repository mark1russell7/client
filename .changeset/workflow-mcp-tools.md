---
"@procedures/workflow": patch
"@procedures/bundle-mcp": patch
"@procedures/mcp-dev-tools": patch
---

The operations of the workflow builder are tools of the dev-tools MCP server.

- `bundle-mcp` adds the module of `@procedures/workflow`, and `workflow` joins `mcpNamespaces`. The server gets these tools: `workflow.create`, one tool for each operation of the table `OPERATIONS`, and `workflow.check`.
- Each workflow tool is read only: it gives a new document and stores nothing. Its catalog is the tool list of the call.
- `@procedures/workflow` gives each input field a description. The new export `FIELD_DESCRIPTIONS` holds the texts for the fields of the core table.
- The new parity test of `mcp-dev-tools` fails when an operation of the builder has no procedure, no tool or no pin in the snapshots.

A patch: the rule for 0.x gives a PATCH for a new feature.
