/**
 * The procedures of `@mark1russell7/netdiag` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * a visit starts programs and sends packets, so it takes a clock and a host of the tools.
 */

import * as home from "@mark1russell7/netdiag";
import * as tools from "@mark1russell7/netdiag/tools";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as toolsManifest } from "./manifests/tools.js";
import { createNetdiagProcedures, handWrittenProcedures, type NetdiagOptions } from "./procedures.js";

export { type NetdiagOptions } from "./procedures.js";
export { NETDIAG_CONTRACT_ERROR, NETDIAG_DURATION, NETDIAG_FAILURE_EVENT, NETDIAG_OUTCOME, NETDIAG_PROBE_DURATION, NETDIAG_SCOPE, NETDIAG_SEND_SPAN, NETDIAG_VISIT_ATTRIBUTES } from "./telemetry.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as netdiagManifest, toolsManifest as netdiagToolsManifest };

const NAME = "@procedures/netdiag";

/** The generated procedures: one for each function of the home with JSON inputs and a JSON output. */
const generated: readonly AnyProcedure[] = [...exportsModule(manifest, home, { name: NAME }).procedures, ...exportsModule(toolsManifest, tools, { name: NAME }).procedures];

/** The procedures `netdiag.*`: the generated ones, and the hand-written ones with the defaults of the home. */
export const netdiagModule: ProcedureModule = defineModule(NAME, [...generated, ...handWrittenProcedures]);

/** This function gives the module with the tools, the clock and the probes of a host. */
export function createNetdiagModule(options: NetdiagOptions = {}): ProcedureModule {
  return defineModule(NAME, [...generated, ...createNetdiagProcedures(options)]);
}

export default netdiagModule;

/**
 * This function registers the procedures of `@procedures/netdiag` in a registry. The default is
 * the global registry.
 */
export function registerNetdiagProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [netdiagModule]);
}
