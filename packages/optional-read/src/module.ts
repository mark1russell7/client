/**
 * The procedures of the entry `/read` of `@mark1russell7/optional` as data. An import of this file
 * registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as read from "@mark1russell7/optional/read";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as optionalReadManifest };

/** The procedures `optional.read.*`: one for each function of the entry with JSON inputs and a JSON output. */
export const optionalReadModule: ProcedureModule = exportsModule(manifest, read, { name: "@procedures/optional-read" });

export default optionalReadModule;

/**
 * This function registers the procedures of `@procedures/optional-read` in a registry. The default
 * is the global registry.
 */
export function registerOptionalReadProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [optionalReadModule]);
}
