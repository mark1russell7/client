/**
 * The procedures of `@mark1russell7/highways` as data. An import of this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. Thus a generated procedure cannot drift from its function. `procedures.ts` has the hand-written ones.
 */

import * as home from "@mark1russell7/highways";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as highwaysManifest };

const NAME = "@procedures/highways";

/** The procedures `highways.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const highwaysModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default highwaysModule;

/**
 * This function registers the procedures of `@procedures/highways` in a registry. The default is
 * the global registry.
 */
export function registerHighwaysProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [highwaysModule]);
}
