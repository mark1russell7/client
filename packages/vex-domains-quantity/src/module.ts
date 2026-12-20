/**
 * The procedures of `@mark1russell7/vex-domains/quantity` as data. An import of this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/vex-domains/quantity";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as vexDomainsQuantityManifest };

/** The procedures `vex.domains.quantity.*`: one for each function of the home with JSON inputs and a JSON output. */
export const vexDomainsQuantityModule: ProcedureModule = exportsModule(manifest, home, { name: "@procedures/vex-domains-quantity" });

export default vexDomainsQuantityModule;

/**
 * This function registers the procedures of `@procedures/vex-domains-quantity` in a registry. The default is
 * the global registry.
 */
export function registerVexDomainsQuantityProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [vexDomainsQuantityModule]);
}
