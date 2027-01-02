/**
 * The procedures of the root entry of `@mark1russell7/collections` as data. An import of this file
 * registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 *
 * A collection is an instance of a class, so it is not JSON. A procedure that makes a collection keeps
 * it in the handle scope of the caller and gives a handle. A procedure that reads an iterable takes a
 * handle of each collection class that can be its input. A constructor with a handle makes a copy. A collection inside an
 * output, for example a group of `groupBy`, is the list of its items.
 */

import * as collections from "@mark1russell7/collections";
import { registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { LIMITED_FUNCTIONS } from "./limits.js";
import { manifest } from "./manifest.js";
import { MAP_FUNCTIONS } from "./map-copies.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as collectionsManifest };

/**
 * The procedures `collections.*`: one for each function of the root entry with JSON inputs and a JSON
 * output or a handle.
 */
export const collectionsModule: ProcedureModule = exportsModule(manifest, { ...collections, ...LIMITED_FUNCTIONS, ...MAP_FUNCTIONS }, { name: "@procedures/collections" });

export default collectionsModule;

/**
 * This function registers the procedures of `@procedures/collections` in a registry. The default is
 * the global registry.
 */
export function registerCollectionsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [collectionsModule]);
}
