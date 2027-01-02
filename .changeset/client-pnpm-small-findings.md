---
"@procedures/pnpm": patch
---

The pnpm procedures have these repairs and additions.

- `pnpm.store.path` tells if pnpm gave the path: `success`, `exitCode` and `stderr`. The default path follows `PNPM_HOME`, `XDG_DATA_HOME` and the platform, with the newest store format. It also takes a `timeout`.
- The new input `failIfNoMatch` makes a command fail when its `filter` matches no package.
- `pnpm.install` refuses `dev` with no packages, and `pnpm.add` and `pnpm.remove` refuse an empty list. pnpm fails with each of these commands.
- `pnpm.install` with packages does not pass `--no-frozen-lockfile`, which pnpm 10 refuses there.
- `pnpm.link` has a resource model, so a job lease runs it. The typed call of each job procedure has its own options.
- The version check of pnpm follows a link to a shim, and ignores a folder with the name of the program.
- A command with a lease has the attribute `procedure.cli.leased`. The constant `PNPM_LEASE_ATTRIBUTE` is deprecated.
- The package exports the function `pnpmErrorCode`, and the type and the schema of each output.
