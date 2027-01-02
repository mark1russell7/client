---
"@procedures/mcp-server": patch
---

An MCP session over Streamable HTTP belongs to the principal that started it.

- A request of another principal with the id of the session gets 404, as for a session that does not exist.
- A new token of the same principal keeps the session.
- The principal is the pair of its `id` and its `via`. A request hook must give the same pair for each request of one client.
- A host without principals behaves as before.

PATCH: a repair, before 1.0.0.
