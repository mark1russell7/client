/**
 * The procedures of `@mark1russell7/layout-contract` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * they make a measurer, because the home takes it as an object with methods.
 */

import * as home from "@mark1russell7/layout-contract";
import * as text from "@mark1russell7/layout-contract/text";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as textManifest } from "./manifests/text.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as layoutContractManifest, textManifest as layoutContractTextManifest };

const NAME = "@procedures/layout-contract";

/** The procedures `layout.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const layoutContractModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(textManifest, text, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default layoutContractModule;

/**
 * This function registers the procedures of `@procedures/layout-contract` in a registry. The default is
 * the global registry.
 */
export function registerLayoutContractProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [layoutContractModule]);
}
