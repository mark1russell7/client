/**
 * The procedures of `@mark1russell7/stack-setup` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts` for the root entry and `src/manifests/schema.ts` for the entry `./schema`. No
 * procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/stack-setup";
import * as schema from "@mark1russell7/stack-setup/schema";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as schemaManifest } from "./manifests/schema.js";

/** The manifests of the procedures of the two entries: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as stackSetupManifest, schemaManifest as stackSetupSchemaManifest };

const NAME = "@procedures/stack-setup";

/** The procedures `stack.setup.*`: one for each function of the home with JSON inputs and a JSON output. */
export const stackSetupModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(schemaManifest, schema, { name: NAME }).procedures,
]);

export default stackSetupModule;

/**
 * This function registers the procedures of `@procedures/stack-setup` in a registry. The default is
 * the global registry.
 */
export function registerStackSetupProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [stackSetupModule]);
}
