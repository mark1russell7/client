/**
 * The procedures of `@mark1russell7/conventions` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/conventions";
import * as permissions from "@mark1russell7/conventions/permissions";
import * as select from "@mark1russell7/conventions/select";
import * as workspace from "@mark1russell7/conventions/workspace";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as permissionsManifest } from "./manifests/permissions.js";
import { manifest as selectManifest } from "./manifests/select.js";
import { manifest as workspaceManifest } from "./manifests/workspace.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as conventionsManifest,
  permissionsManifest as conventionsPermissionsManifest,
  selectManifest as conventionsSelectManifest,
  workspaceManifest as conventionsWorkspaceManifest,
};

const NAME = "@procedures/conventions";

/** The procedures `conventions.*`: one for each function of the home with JSON inputs and a JSON output. */
export const conventionsModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(permissionsManifest, permissions, { name: NAME }).procedures,
  ...exportsModule(selectManifest, select, { name: NAME }).procedures,
  ...exportsModule(workspaceManifest, workspace, { name: NAME }).procedures,
]);

export default conventionsModule;

/**
 * This function registers the procedures of `@procedures/conventions` in a registry. The default is
 * the global registry.
 */
export function registerConventionsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [conventionsModule]);
}
