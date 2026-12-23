---
"@procedures/better-auth": patch
"@procedures/lib": patch
"@procedures/mark": patch
"@procedures/mcp": patch
"@procedures/mcp-dev-tools": patch
"@procedures/mcp-server": patch
"@procedures/peer": patch
"@procedures/server": patch
"@procedures/shell": patch
---

The diagnostics of these packages are log records with the trace context, and they do not go to the console.

- `@procedures/shell`, `@procedures/peer`, `@procedures/mcp`, `@procedures/mcp-server`, `@procedures/lib` and `@procedures/better-auth` give their diagnostics to `diagnostics()` of `@mark1russell7/otel-ts/log`. A program with no logger provider gets no line.
- The default of `warn` of `SessionPrincipals` is a log record of the severity WARN.
- `lib.rename` gives its progress as log records. The first and the last record have the severity INFO.
- The servers and `mark` write their lines for a person through the printer of `@mark1russell7/text/print`. The printer hides each known form of a token.
- `mark --verbose` writes its lines about the load of the packages to stderr. Before, some lines went to stdout.
- The debug line of the MCP server with its configuration does not show the token of the HTTP endpoint.

A patch: no export and no type changes.
