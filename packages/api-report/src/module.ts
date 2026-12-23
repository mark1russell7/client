/**
 * The procedures of `@mark1russell7/api-report` as data. An import of this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/api-report";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as apiReportManifest };

/** The procedures `apiReport.*`: one for each function of the home with JSON inputs and a JSON output. */
export const apiReportModule: ProcedureModule = exportsModule(manifest, home, { name: "@procedures/api-report" });

export default apiReportModule;

/**
 * This function registers the procedures of `@procedures/api-report` in a registry. The default is
 * the global registry.
 */
export function registerApiReportProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [apiReportModule]);
}
