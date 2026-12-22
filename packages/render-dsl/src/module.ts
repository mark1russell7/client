/**
 * The procedures of `@mark1russell7/render-dsl` as data. An import of this file registers nothing.
 *
 * The manifest comes from the types of the home: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts`. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as home from "@mark1russell7/render-dsl";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifest of the procedures: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as renderDslManifest };

const NAME = "@procedures/render-dsl";

/** The procedures `render.dsl.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const renderDslModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default renderDslModule;

/**
 * This function registers the procedures of `@procedures/render-dsl` in a registry. The default is
 * the global registry.
 */
export function registerRenderDslProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [renderDslModule]);
}
