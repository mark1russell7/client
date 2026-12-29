---
"@procedures/vitest": patch
"@procedures/pnpm": patch
"@procedures/mcp-dev-tools": patch
---

`vitest.run` and `pnpm.install` take the options that people type most, so a typed call can do the work of a typed command.

- `vitest.run` has the new optional inputs `maxWorkers`, `config`, `root`, `dir`, `projects`, `testNamePattern` and `bail`, and the reporter `dot`.
- `pnpm.install` has the new optional inputs `noFrozen`, `offline`, `preferOffline`, `ignoreScripts` and `lockfileOnly`. It refuses `frozen` together with `noFrozen`.
- Each new input is in the resource model `metadata.job`. A broker of leases keeps a run with one worker apart from a run with eight.

The tools `vitest.run` and `pnpm.install` of the dev-tools MCP server show the same new inputs.

A call with none of the new inputs starts the same command as before, and its key does not change.
