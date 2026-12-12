/**
 * The procedures of the entry `/graph` of `@mark1russell7/collections` as data. An import of this file
 * registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as graph from "@mark1russell7/collections/graph";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as collectionsGraphManifest };

/** The procedures `collections.graph.*`: one for each function of the entry with JSON inputs and a JSON output. */
export const collectionsGraphModule: ProcedureModule = exportsModule(manifest, graph, { name: "@procedures/collections-graph" });

export default collectionsGraphModule;

/**
 * This function registers the procedures of `@procedures/collections-graph` in a registry. The default
 * is the global registry.
 */
export function registerCollectionsGraphProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [collectionsGraphModule]);
}
