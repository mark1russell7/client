/**
 * The procedures of `@mark1russell7/quantity` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. So no generated procedure can drift from its function. The entry `/schema` gives Zod schemas, so its
 * three procedures are written by hand in `schemas.ts`.
 */

import * as quantity from "@mark1russell7/quantity";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as schemaManifest } from "./manifests/schema.js";
import { quantitySchemaProcedures } from "./schemas.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as quantityManifest,
  schemaManifest as quantitySchemaManifest,
};

const NAME = "@procedures/quantity";

/** The procedures `quantity.*`: one for each function of the home with JSON inputs and a JSON output, and `quantity.schema.*`. */
export const quantityModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, quantity, { name: NAME }).procedures,
  ...quantitySchemaProcedures,
]);

export default quantityModule;

/**
 * This function registers the procedures of `@procedures/quantity` in a registry. The default is
 * the global registry.
 */
export function registerQuantityProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [quantityModule]);
}
