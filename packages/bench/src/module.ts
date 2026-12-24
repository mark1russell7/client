/**
 * The procedures of `@mark1russell7/rigor-bench` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 * The first call of a procedure of an entry other than the root loads that entry. The entries of the stamps
 * load a bundler, and a host that calls none of them does not pay for it.
 */

import * as home from "@mark1russell7/rigor-bench";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as bandwidthManifest } from "./manifests/bandwidth.js";
import { manifest as codeStampManifest } from "./manifests/code-stamp.js";
import { manifest as computeManifest } from "./manifests/compute.js";
import { manifest as freshManifest } from "./manifests/fresh.js";
import { manifest as stampGateManifest } from "./manifests/stamp-gate.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as benchManifest,
  bandwidthManifest as benchBandwidthManifest,
  codeStampManifest as benchCodeStampManifest,
  computeManifest as benchComputeManifest,
  freshManifest as benchFreshManifest,
  stampGateManifest as benchStampGateManifest,
};

const NAME = "@procedures/bench";

/** The procedures `bench.*`: one for each function of the home with JSON inputs and a JSON output. */
export const benchModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(bandwidthManifest, () => import("@mark1russell7/rigor-bench/bandwidth"), { name: NAME }).procedures,
  ...exportsModule(codeStampManifest, () => import("@mark1russell7/rigor-bench/code-stamp"), { name: NAME }).procedures,
  ...exportsModule(computeManifest, () => import("@mark1russell7/rigor-bench/compute"), { name: NAME }).procedures,
  ...exportsModule(freshManifest, () => import("@mark1russell7/rigor-bench/fresh"), { name: NAME }).procedures,
  ...exportsModule(stampGateManifest, () => import("@mark1russell7/rigor-bench/stamp-gate"), { name: NAME }).procedures,
]);

export default benchModule;

/**
 * This function registers the procedures of `@procedures/bench` in a registry. The default is
 * the global registry.
 */
export function registerBenchProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [benchModule]);
}
