---
"@procedures/client": patch
"@procedures/mcp-server": patch
---

A request with an address that does not parse no longer stops an MCP listener.

- The Streamable HTTP face reads the path of a request with a function that does not throw. Before, one request for `//` without a token ended the process of a plain listener.
- Such a request goes to the other handlers of its listener, as each request for another path.
- `@procedures/client` exports `urlParts()`. It gives the path and the query of a request address and does not throw.

PATCH: a repair and a new export, before 1.0.0.
