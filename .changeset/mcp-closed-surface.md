---
"@procedures/client": patch
"@procedures/mcp-server": patch
"@procedures/peer": patch
"@procedures/mcp-dev-tools": patch
---

A wrong option or a second host no longer opens more tools of an MCP server.

- `mcp.serve` refuses a call from MCP, and a process whose stdio has a server already. Its new host opens no procedure outside the expose rule and the capability of its caller.
- The switches `MCP_READ_ONLY`, `MCP_DEBUG` and `MCP_PROGRAM_CHECK` also take `1`, `yes`, `on`, `0`, `no` and `off`, in each case. Each other value stops the start. Before, `MCP_READ_ONLY=True` started a server that can write.
- `mcpFace()` joins the `toolFilter.include` of its caller with the expose rule of the policy. A tool must pass the two.
- A bundle whose `mcpNamespaces` or `mcpExclude` is not a list of texts stops the start. Before, the host made a tool of each procedure.
- A narrowed face keeps the error policy and the logger of its host.
- `@procedures/client` exports `meetExpose()` and `narrowedHandler()`. `@procedures/mcp-server` exports `parseSwitch()`.

PATCH: repairs and new exports, before 1.0.0.
