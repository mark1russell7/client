/**
 * The procedures of `@mark1russell7/rigor-testkit` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/rigor-testkit";
import * as behaviorEntry from "@mark1russell7/rigor-testkit/behavior";
import * as childEntry from "@mark1russell7/rigor-testkit/child";
import * as httpEntry from "@mark1russell7/rigor-testkit/http";
import * as outcomePinsEntry from "@mark1russell7/rigor-testkit/outcome-pins";
import * as processStartsEntry from "@mark1russell7/rigor-testkit/process-starts";
import * as rigsEntry from "@mark1russell7/rigor-testkit/rigs";
import * as stopEntry from "@mark1russell7/rigor-testkit/stop";
import * as testCpuEntry from "@mark1russell7/rigor-testkit/test-cpu";
import * as testInputsEntry from "@mark1russell7/rigor-testkit/test-inputs";
import * as testPlanEntry from "@mark1russell7/rigor-testkit/test-plan";
import * as tlsEntry from "@mark1russell7/rigor-testkit/tls";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule, type ExportsManifest } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as testkitBehaviorManifest } from "./manifests/behavior.js";
import { manifest as testkitChildManifest } from "./manifests/child.js";
import { manifest as testkitHttpManifest } from "./manifests/http.js";
import { manifest as testkitOutcomePinsManifest } from "./manifests/outcome-pins.js";
import { manifest as testkitProcessStartsManifest } from "./manifests/process-starts.js";
import { manifest as testkitRigsManifest } from "./manifests/rigs.js";
import { manifest as testkitStopManifest } from "./manifests/stop.js";
import { manifest as testkitTestCpuManifest } from "./manifests/test-cpu.js";
import { manifest as testkitTestInputsManifest } from "./manifests/test-inputs.js";
import { manifest as testkitTestPlanManifest } from "./manifests/test-plan.js";
import { manifest as testkitTlsManifest } from "./manifests/tls.js";

const NAME = "@procedures/testkit";

/** The manifest of the root entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as testkitManifest };

/** The manifest of each other entry of the home that has procedures, by the name of the entry. */
export const testkitEntryManifests: Readonly<Record<string, ExportsManifest>> = {
  "behavior": testkitBehaviorManifest,
  "child": testkitChildManifest,
  "http": testkitHttpManifest,
  "outcome-pins": testkitOutcomePinsManifest,
  "process-starts": testkitProcessStartsManifest,
  "rigs": testkitRigsManifest,
  "stop": testkitStopManifest,
  "test-cpu": testkitTestCpuManifest,
  "test-inputs": testkitTestInputsManifest,
  "test-plan": testkitTestPlanManifest,
  "tls": testkitTlsManifest,
};

/** The procedures of each entry: one for each function with JSON inputs and a JSON output. */
const procedures: readonly AnyProcedure[] = [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(testkitBehaviorManifest, behaviorEntry, { name: NAME }).procedures,
  ...exportsModule(testkitChildManifest, childEntry, { name: NAME }).procedures,
  ...exportsModule(testkitHttpManifest, httpEntry, { name: NAME }).procedures,
  ...exportsModule(testkitOutcomePinsManifest, outcomePinsEntry, { name: NAME }).procedures,
  ...exportsModule(testkitProcessStartsManifest, processStartsEntry, { name: NAME }).procedures,
  ...exportsModule(testkitRigsManifest, rigsEntry, { name: NAME }).procedures,
  ...exportsModule(testkitStopManifest, stopEntry, { name: NAME }).procedures,
  ...exportsModule(testkitTestCpuManifest, testCpuEntry, { name: NAME }).procedures,
  ...exportsModule(testkitTestInputsManifest, testInputsEntry, { name: NAME }).procedures,
  ...exportsModule(testkitTestPlanManifest, testPlanEntry, { name: NAME }).procedures,
  ...exportsModule(testkitTlsManifest, tlsEntry, { name: NAME }).procedures,
];

/** The procedures `testkit.*`: the root entry gives `testkit.<name>`, and each other entry gives `testkit.<entry>.<name>`. */
export const testkitModule: ProcedureModule = defineModule(NAME, procedures);

export default testkitModule;

/**
 * This function registers the procedures of `@procedures/testkit` in a registry. The default is
 * the global registry.
 */
export function registerTestkitProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [testkitModule]);
}
