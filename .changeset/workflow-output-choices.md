---
"@procedures/workflow": patch
"@procedures/apps": patch
"@procedures/mcp-dev-tools": patch
---

`workflow.outputChoices` is a new procedure and a new tool of the dev-tools MCP server. It takes `{ doc, at }` and gives the values of other jobs that `workflow.takeOutput` can write at the path. Each choice has the `label` that `takeOutput` takes. The right `workflows.read` of `@procedures/apps` permits it, because it changes nothing.
