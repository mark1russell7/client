/**
 * The procedures of `@mark1russell7/market` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/market";
import * as plan from "@mark1russell7/market/plan";
import * as supplies from "@mark1russell7/market/supplies";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as planManifest } from "./manifests/plan.js";
import { manifest as suppliesManifest } from "./manifests/supplies.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as marketManifest, planManifest as marketPlanManifest, suppliesManifest as marketSuppliesManifest };

const NAME = "@procedures/market";

/**
 * The procedures `market.*`: one for each function of the home with JSON inputs and a JSON output. The functions of a
 * buy plan are `market.plan.*`, and the functions of the supplies of a household are `market.supplies.*`.
 */
export const marketModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(planManifest, plan, { name: NAME }).procedures,
  ...exportsModule(suppliesManifest, supplies, { name: NAME }).procedures,
]);

export default marketModule;

/**
 * This function registers the procedures of `@procedures/market` in a registry. The default is
 * the global registry.
 */
export function registerMarketProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [marketModule]);
}
