---
"@procedures/client": patch
"@procedures/http": patch
"@procedures/mcp-server": patch
"@procedures/mcp-dev-tools": patch
---

The tool of a running peer keeps its tool metadata on the server that forwards it.

- The entry of a manifest has the new field `tool`: the title, the task support, the untrusted fields and the tool hints. A stub of `forwardedModule` and `peerModule` has them. Before, the manifest left them out. Thus a forwarded tool lost its task support, and its text from outside had no envelope. A mark of `markUntrusted()` at run time does not go over the wire, so declare `metadata.untrusted`.
- The full server and the lean server have a task store. A tool with `taskSupport` can run as an MCP task on them, and its normal call continues to work.
- The option `tasks` of `createMcpHost` has the new field `normalCalls`: a tool with `taskSupport: "required"` also runs as a normal call.
- `@procedures/http` has the new function `longFetch`: a `fetch` with no time limit for the answer. A connection that does not open in 10 seconds is an error, and TCP keep-alive finds a dead host. The full server uses it for its peers, so `MCP_TOOL_TIMEOUT_MS` is the limit of a call. Before, the global `fetch` ended a call after 300 seconds without an answer.
- The tool search ignores the words of a question, for example "how", "much" and "does".
