/**
 * The procedures of `@mark1russell7/vex-compiler/module` as data. An import of this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. It has no procedure, because each function takes functions. The procedures are
 * written by hand in `src/procedures.ts`: they name the domains that the home takes as functions.
 */

import * as home from "@mark1russell7/vex-compiler/module";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as vexCompilerManifest };

const NAME = "@procedures/vex-compiler";

/** The procedures `vex.compiler.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const vexCompilerModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default vexCompilerModule;

/**
 * This function registers the procedures of `@procedures/vex-compiler` in a registry. The default is
 * the global registry.
 */
export function registerVexCompilerProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [vexCompilerModule]);
}
