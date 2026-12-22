---
"@procedures/mcp-server": patch
"@procedures/mcp-dev-tools": patch
---

`@procedures/mcp-server` has the bin `procedures-mcp`: a lean MCP server for the bundles of `MCP_BUNDLES`, with no default bundle. A package of tools can start it from npm, and it does not install the developer tools. The settings of the full server, for example `MCP_FS_ROOT`, stop its start. The package also exports the loader of the module files.
