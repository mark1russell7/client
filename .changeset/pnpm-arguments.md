---
"@procedures/pnpm": patch
---

pnpm gets the arguments that the caller gives.

- `pnpm.run` no longer puts `--` before `args`. pnpm passed that `--` to the script, so a script such as `vitest run` read `--coverage` as the name of a file.
- Each package, script, program and path must have text. Before, `pnpm.add` with an empty name started a pnpm 12 that did not end.

PATCH: two repairs. A caller that gave `--` in `args` itself removes it.
