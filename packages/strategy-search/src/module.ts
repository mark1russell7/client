/**
 * The procedures of `@mark1russell7/strategy-search` as data. An import of this file registers nothing.
 *
 * The module has two parts. The generated procedures come from the types of the home:
 * `node scripts/wraps.ts generate` writes `src/manifest.ts`, so no generated procedure can drift from its
 * function. The hand-written streaming procedures of `./stream.ts` give the record of a run one row or pick
 * at a time. They use the generated procedures.
 */

import * as home from "@mark1russell7/strategy-search";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { streamProcedures } from "./stream.js";

export type { EvolveStreamItem, GreedyStreamItem, SweepStreamItem } from "./stream.js";

/** The manifest of the generated procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as strategySearchManifest };

/** The procedures `strategy.search.*`: the generated procedures of the home and the streaming runs. */
export const strategySearchModule: ProcedureModule = defineModule("@procedures/strategy-search", [
  ...exportsModule(manifest, home, { name: "@procedures/strategy-search" }).procedures,
  ...streamProcedures,
]);

export default strategySearchModule;

/**
 * This function registers the procedures of `@procedures/strategy-search` in a registry. The default is
 * the global registry.
 */
export function registerStrategySearchProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [strategySearchModule]);
}
