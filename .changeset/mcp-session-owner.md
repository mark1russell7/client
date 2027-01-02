---
"@procedures/mcp-server": minor
---

This release has breaking changes. An MCP session over Streamable HTTP belongs to the principal that started it.

- A request of another principal with the id of the session gets 404, as for a session that does not exist.
- A new token of the same principal keeps the session.
- The principal is the pair of its `id` and its `via`. The log gets a line at the level `warn` for each refusal.
- A handler with no `admission()` gives the principal with `identify()`. An error of `identify()` gives 500 and a line of the log at the level `error`.
- A host without principals behaves as before.

Migration: examine the request hook `principalOf` and the authenticate function of the host. They must give the same `id` and `via` for each request of one client. Is a fact of one connection in the `id`, for example its port? Move it to `claims`.

MINOR: a breaking change, before 1.0.0.
