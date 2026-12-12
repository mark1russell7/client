/**
 * The procedures of the entry `/testing` of `@mark1russell7/collections` as data. An import of this
 * file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 *
 * A check that fails throws `ContractViolation`, so its procedure fails with the message of the check.
 * Thus a program can stop at the first check that fails.
 */

import * as testing from "@mark1russell7/collections/testing";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as collectionsTestingManifest };

/** The procedures `collections.testing.*`: one for each function of the entry with JSON inputs and a JSON output. */
export const collectionsTestingModule: ProcedureModule = exportsModule({ ...manifest, procedures: manifest.procedures.filter(({ name }) => name !== "deepEqual") }, testing, { name: "@procedures/collections-testing" });

export default collectionsTestingModule;

/**
 * This function registers the procedures of `@procedures/collections-testing` in a registry. The
 * default is the global registry.
 */
export function registerCollectionsTestingProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [collectionsTestingModule]);
}
