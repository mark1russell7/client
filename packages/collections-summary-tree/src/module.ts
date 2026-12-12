/**
 * The procedures of the entry `/summary-tree` of `@mark1russell7/collections` as data. An import of
 * this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 *
 * A tree is a record with the functions of its summary, so it is not JSON. The procedure `of` keeps
 * the tree in the handle scope of the caller and gives a handle. The other procedures take the handle.
 */

import * as summaryTree from "@mark1russell7/collections/summary-tree";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as collectionsSummaryTreeManifest };

/**
 * The procedures `collections.summaryTree.*`: one for each function of the entry with JSON inputs
 * and a JSON output or a handle. The module also brings `handle.list` and `handle.close`.
 */
export const collectionsSummaryTreeModule: ProcedureModule = exportsModule(manifest, summaryTree, { name: "@procedures/collections-summary-tree" });

export default collectionsSummaryTreeModule;

/**
 * This function registers the procedures of `@procedures/collections-summary-tree` in a registry.
 * The default is the global registry.
 */
export function registerCollectionsSummaryTreeProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [collectionsSummaryTreeModule]);
}
