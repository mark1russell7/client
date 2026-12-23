/**
 * The procedures of `@mark1russell7/coeval` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * they use the standard machine of the home, because a machine holds functions.
 */

import * as home from "@mark1russell7/coeval";
import * as layers from "@mark1russell7/coeval/layers";
import * as query from "@mark1russell7/coeval/query";
import * as versions from "@mark1russell7/coeval/versions";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as layersManifest } from "./manifests/layers.js";
import { manifest as queryManifest } from "./manifests/query.js";
import { manifest as versionsManifest } from "./manifests/versions.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as coevalManifest, layersManifest as coevalLayersManifest, queryManifest as coevalQueryManifest, versionsManifest as coevalVersionsManifest };

const NAME = "@procedures/coeval";

/** The procedures `coeval.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const coevalModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(layersManifest, layers, { name: NAME }).procedures,
  ...exportsModule(queryManifest, query, { name: NAME }).procedures,
  ...exportsModule(versionsManifest, versions, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default coevalModule;

/**
 * This function registers the procedures of `@procedures/coeval` in a registry. The default is
 * the global registry.
 */
export function registerCoevalProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [coevalModule]);
}
