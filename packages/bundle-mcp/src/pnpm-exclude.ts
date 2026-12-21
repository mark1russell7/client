/**
 * The pnpm procedures that are not tools. The full bundle (`module.ts`) and the bundle with only
 * pnpm (`pnpm/module.ts`) share this list, so the two cannot differ. This file imports no module,
 * so the bundle with only pnpm does not load the other procedures of the full bundle.
 *
 * - `pnpm.run` and `pnpm.exec` start any script of a package and any program of the dependencies.
 * - `pnpm.link` changes the links of a project, also the global links.
 * - `pnpm.pack` writes a tarball and starts the pack scripts of the package.
 * - `pnpm.update` changes many versions of the lockfile in one call, and with `latest` also the
 *   ranges of each `package.json`.
 * - `pnpm.store.path` gives the path of the store for a snapshot or a restore, and no tool uses it.
 */
export const pnpmExclude: readonly string[] = ["pnpm.exec", "pnpm.link", "pnpm.pack", "pnpm.run", "pnpm.store.path", "pnpm.update"];
