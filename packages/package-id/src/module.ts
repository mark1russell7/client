/**
 * The procedures of `@mark1russell7/package-id` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/package-id";
import * as lockfile from "@mark1russell7/package-id/lockfile";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as lockfileManifest } from "./manifests/lockfile.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as packageIdManifest, lockfileManifest as packageIdLockfileManifest };

const NAME = "@procedures/package-id";

/**
 * The procedures `packageId.*`: one for each function of the home with JSON inputs and a JSON output. The functions of
 * a pnpm lockfile are `packageId.lockfile.*`.
 */
export const packageIdModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(lockfileManifest, lockfile, { name: NAME }).procedures,
]);

export default packageIdModule;

/**
 * This function registers the procedures of `@procedures/package-id` in a registry. The default is
 * the global registry.
 */
export function registerPackageIdProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [packageIdModule]);
}
