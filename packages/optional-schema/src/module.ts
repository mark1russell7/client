/**
 * The procedures of the entry `/schema` of `@mark1russell7/optional` as data. An import of this file
 * registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as schema from "@mark1russell7/optional/schema";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as optionalSchemaManifest };

/** The procedures `optional.schema.*`: one for each function of the entry with JSON inputs and a JSON output. */
export const optionalSchemaModule: ProcedureModule = exportsModule(manifest, schema, { name: "@procedures/optional-schema" });

export default optionalSchemaModule;

/**
 * This function registers the procedures of `@procedures/optional-schema` in a registry. The default
 * is the global registry.
 */
export function registerOptionalSchemaProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [optionalSchemaModule]);
}
