/**
 * The procedures of `@mark1russell7/quantity` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. So no generated procedure can drift from its function. The entry `/schema` gives Zod schemas, so its
 * three procedures are written by hand in `schemas.ts`. The limit of the decimal places is in `places.ts`.
 */

import * as quantity from "@mark1russell7/quantity";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { manifest as made } from "./manifest.js";
import { manifest as schemaManifest } from "./manifests/schema.js";
import { withPlacesLimit } from "./places.js";
import { quantitySchemaProcedures } from "./schemas.js";

/**
 * The manifest of the procedures `quantity.*`: the names, the schemas, the effects and each exemption with its reason. Each
 * count of decimal places has its limit, which the types of the library do not have.
 */
export const quantityManifest: ExportsManifest = withPlacesLimit(made);

/** The manifest of the entry `/schema` of the library. */
export { schemaManifest as quantitySchemaManifest };

const NAME = "@procedures/quantity";

/** The procedures `quantity.*`: one for each function of the home with JSON inputs and a JSON output, and `quantity.schema.*`. */
export const quantityModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(quantityManifest, quantity, { name: NAME }).procedures,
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
