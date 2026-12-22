/**
 * The procedures of `ireko` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * they make an engine, because the home gives it as an object with methods.
 */

import * as home from "ireko";
import * as render from "ireko/render";
import * as svg from "ireko/svg";
import * as text from "ireko/text";
import * as shapes from "ireko/shapes";
import * as strategiesForce from "ireko/strategies/force";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as renderManifest } from "./manifests/render.js";
import { manifest as svgManifest } from "./manifests/svg.js";
import { manifest as textManifest } from "./manifests/text.js";
import { manifest as shapesManifest } from "./manifests/shapes.js";
import { manifest as strategiesForceManifest } from "./manifests/strategies-force.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as irekoManifest, renderManifest as irekoRenderManifest, svgManifest as irekoSvgManifest, textManifest as irekoTextManifest, shapesManifest as irekoShapesManifest, strategiesForceManifest as irekoStrategiesForceManifest };

const NAME = "@procedures/ireko";

/** The procedures `ireko.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const irekoModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(renderManifest, render, { name: NAME }).procedures,
  ...exportsModule(svgManifest, svg, { name: NAME }).procedures,
  ...exportsModule(textManifest, text, { name: NAME }).procedures,
  ...exportsModule(shapesManifest, shapes, { name: NAME }).procedures,
  ...exportsModule(strategiesForceManifest, strategiesForce, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default irekoModule;

/**
 * This function registers the procedures of `@procedures/ireko` in a registry. The default is
 * the global registry.
 */
export function registerIrekoProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [irekoModule]);
}
