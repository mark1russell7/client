---
"@procedures/bundle-mcp": patch
"@procedures/mcp-dev-tools": patch
---

The dev-tools server refuses a global pnpm change, and a new bundle serves only the pnpm tools.

- `mcp-dev-tools` refuses each call of a `pnpm` procedure with `global: true`, for example `pnpm.add` and `pnpm.remove`. The error has the code `FORBIDDEN`, and the command does not start. The refusal holds inside a program of `client.chain` too. A call with no `global` option works as before.
- `bundle-mcp` has the new entry `@procedures/bundle-mcp/pnpm`. Its `mcpNamespaces` is `["pnpm"]`, and its `mcpExclude` is the `pnpm.*` list of the full bundle. Set `MCP_BUNDLES=@procedures/bundle-mcp/pnpm` to serve only the six pnpm tools. At start, the host holds approximately 114 MB of resident memory, against approximately 205 MB for the full bundle.
- The exclusions of `pnpm.*` are in `pnpm-exclude.ts`, shared by the two bundles.

A patch: the rule of decision D13 gives a PATCH to an additive change, and the new entry and the refusal do not change a tool of the full bundle.
