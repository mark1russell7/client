---
"@procedures/pnpm": patch
"@procedures/bundle-mcp": patch
"@procedures/mcp-dev-tools": patch
---

Six pnpm procedures are tools of the dev-tools MCP server, and a host can run each install under a lease.

- `createPnpmModule({ lease })` of `@procedures/pnpm/module` gives the module of a host with a lease.
- A lease is a program that starts pnpm, for example after a wait for free memory.
- The lease is a list of words: the program, then its first arguments. Each word is one argument, and no shell reads them.
- The lease runs `pnpm.install`, `pnpm.add`, `pnpm.remove` and `pnpm.update`. With the lease `["lease", "run", "--"]`, `pnpm.install` starts `lease run -- <pnpm> install`.
- Without a lease, `createPnpmModule()` gives `pnpmModule`, and each command runs as before.
- `pnpmInstall`, `pnpmAdd`, `pnpmRemove` and `pnpmUpdate` take the lease as an optional third parameter.
- `@procedures/bundle-mcp` has `pnpmModule`, and `pnpm` is in `mcpNamespaces`.
- The new tools are `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.list`, `pnpm.why` and `pnpm.outdated`.
- `mcpExclude` keeps six pnpm procedures out of the tools: `pnpm.run`, `pnpm.exec`, `pnpm.link`, `pnpm.pack`, `pnpm.update` and `pnpm.store.path`.
- Each pnpm tool declares the effects `writes: ["fs", "process"]`. Thus a read-only host has none of them. A host with a root of the files refuses each one.
- `@procedures/mcp-dev-tools` reads the lease from the variable `MCP_PNPM_LEASE`: a JSON array of the program and its first arguments.
- A value that is not such an array stops the server at the start. Thus a mistake does not start an install with no lease.
- `McpServerConfig` and `DevToolsHost` have the field `pnpmLease`.
- The descriptions of the six tools name the dependencies of a project, so the tool search finds them.
- The server has 123 tools. `tools.snapshot.txt` and the pins of the effects, the schemas, the reach and the search record the six new tools.

This change is a patch, as the rule for 0.x gives for a new feature. It adds tools and removes nothing.

To use the lease, set `MCP_PNPM_LEASE` in the environment of the server. On Windows, give an `.exe` file, or `node` and the script of the lease.
