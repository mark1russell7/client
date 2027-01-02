---
"@procedures/mcp-server": patch
---

`notifications/tools/list_changed` comes after each change of a tool definition.

- Before, the transport compared only the names of the tools. A client kept an old schema, hint, title or task support.
- A refresh that changes no definition sends no notification.

PATCH: a repair, before 1.0.0.
