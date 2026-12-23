/**
 * The procedures of `@mark1russell7/market-sources` as data. An import of this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. The hand-written procedures are in `src/procedures.ts`: they read a public service
 * with the client of the home, which needs a transport and a pace.
 */

import * as home from "@mark1russell7/market-sources";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { createMarketSourcesProcedures, handWrittenProcedures, type MarketSourcesOptions } from "./procedures.js";

export type { MarketSourcesOptions } from "./procedures.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as marketSourcesManifest };

const NAME = "@procedures/market-sources";

/** The generated procedures: one for each function of the home with JSON inputs and a JSON output. */
const generated: readonly AnyProcedure[] = exportsModule(manifest, home, { name: NAME }).procedures;

/** The procedures `market.sources.*`: the generated ones, and the hand-written ones with the global `fetch`. */
export const marketSourcesModule: ProcedureModule = defineModule(NAME, [...generated, ...handWrittenProcedures]);

/**
 * This function gives the module with the `fetch` and the pace of the host. Give the pace of your
 * other API clients to share it.
 */
export function createMarketSourcesModule(options: MarketSourcesOptions = {}): ProcedureModule {
  return defineModule(NAME, [...generated, ...createMarketSourcesProcedures(options)]);
}

export default marketSourcesModule;

/**
 * This function registers the procedures of `@procedures/market-sources` in a registry. The default is
 * the global registry.
 */
export function registerMarketSourcesProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [marketSourcesModule]);
}
