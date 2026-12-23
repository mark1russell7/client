/**
 * The procedures of `@mark1russell7/vex` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * they name the domains that the home takes as functions.
 */

import * as home from "@mark1russell7/vex";
import * as query from "@mark1russell7/vex/query";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as queryManifest } from "./manifests/query.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as vexManifest, queryManifest as vexQueryManifest };

const NAME = "@procedures/vex";

/** The procedures `vex.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const vexModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(queryManifest, query, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default vexModule;

/**
 * This function registers the procedures of `@procedures/vex` in a registry. The default is
 * the global registry.
 */
export function registerVexProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [vexModule]);
}
