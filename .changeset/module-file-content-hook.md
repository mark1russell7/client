---
"@procedures/mcp-server": patch
"@procedures/mcp-dev-tools": patch
---

A bundle or a module file of the one procedures server can export `mcpContent`, a content hook. The hook makes the text blocks of the results of its tools.

- `mergeContent` of `@procedures/mcp-server` joins the hooks of some bundles into one hook. The hook of a bundle with `mcpNamespaces` gets the tools of these namespaces only. The first hook that gives content counts.
- The dev-tools server gives the joined hook to its MCP host, and `DevToolsHost.content` holds it.
- Thus the tools of another repository keep the text blocks of their own server, for example the text of web pages in a block of its own.
