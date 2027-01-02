---
"@procedures/pnpm": patch
---

The procedures find the pnpm of more install layouts.

- On Windows, the search of `PATH` knows the standalone `pnpm.exe`, the npm packages of pnpm 10, 11 and 12, and corepack. Before, it found only the script of pnpm 10 and older.
- Node has the files of corepack also when corepack is off. They count only when `pnpm.cmd` is in the same folder.
- `npm_execpath` can name `pnpm-native`, the executable that corepack uses for pnpm 12.

PATCH: a repair, before 1.0.0.
