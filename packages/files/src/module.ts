/**
 * The procedures of `@mark1russell7/files` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. Thus a procedure cannot drift from its function. Three procedures are written by hand, in
 * `procedures.ts`: `files.findEntriesReport`, `files.path.formatPath` and `files.path.parsePath`.
 */

import * as home from "@mark1russell7/files";
import * as archive from "@mark1russell7/files/archive";
import * as path from "@mark1russell7/files/path";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as archiveManifest } from "./manifests/archive.js";
import { manifest as pathManifest } from "./manifests/path.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as filesManifest,
  archiveManifest as filesArchiveManifest,
  pathManifest as filesPathManifest,
};

const NAME = "@procedures/files";

/** The procedures `files.*`: one for each function of the home with JSON inputs and a JSON output, and the three that are written by hand. */
export const filesModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(archiveManifest, archive, { name: NAME }).procedures,
  ...exportsModule(pathManifest, path, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default filesModule;

/**
 * This function registers the procedures of `@procedures/files` in a registry. The default is
 * the global registry.
 */
export function registerFilesProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [filesModule]);
}
