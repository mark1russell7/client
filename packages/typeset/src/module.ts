/**
 * The procedures of `@mark1russell7/typeset/breaking` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * they name a breaker, because the home gives it as an object with a method.
 */

import * as home from "@mark1russell7/typeset/breaking";
import * as segmentation from "@mark1russell7/typeset/segmentation";
import * as bidi from "@mark1russell7/typeset/bidi";
import * as hyphen from "@mark1russell7/typeset/hyphen";
import * as hyphenEnUs from "@mark1russell7/typeset/hyphen/en-us";
import * as hyphenDe from "@mark1russell7/typeset/hyphen/de";
import * as hyphenEs from "@mark1russell7/typeset/hyphen/es";
import * as hyphenFr from "@mark1russell7/typeset/hyphen/fr";
import * as measurer from "@mark1russell7/typeset/measurer";
import * as fonts from "@mark1russell7/typeset/fonts";
import * as fontsInspect from "@mark1russell7/typeset/fonts/inspect";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as segmentationManifest } from "./manifests/segmentation.js";
import { manifest as bidiManifest } from "./manifests/bidi.js";
import { manifest as hyphenManifest } from "./manifests/hyphen.js";
import { manifest as hyphenEnUsManifest } from "./manifests/hyphen-en-us.js";
import { manifest as hyphenDeManifest } from "./manifests/hyphen-de.js";
import { manifest as hyphenEsManifest } from "./manifests/hyphen-es.js";
import { manifest as hyphenFrManifest } from "./manifests/hyphen-fr.js";
import { manifest as measurerManifest } from "./manifests/measurer.js";
import { manifest as fontsManifest } from "./manifests/fonts.js";
import { manifest as fontsInspectManifest } from "./manifests/fonts-inspect.js";
import { handWrittenProcedures } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as typesetManifest, segmentationManifest as typesetSegmentationManifest, bidiManifest as typesetBidiManifest, hyphenManifest as typesetHyphenManifest, hyphenEnUsManifest as typesetHyphenEnUsManifest, hyphenDeManifest as typesetHyphenDeManifest, hyphenEsManifest as typesetHyphenEsManifest, hyphenFrManifest as typesetHyphenFrManifest, measurerManifest as typesetMeasurerManifest, fontsManifest as typesetFontsManifest, fontsInspectManifest as typesetFontsInspectManifest };

const NAME = "@procedures/typeset";

/** The procedures `typeset.*`: one for each function of the home with JSON inputs and a JSON output, and the hand-written ones. */
export const typesetModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(segmentationManifest, segmentation, { name: NAME }).procedures,
  ...exportsModule(bidiManifest, bidi, { name: NAME }).procedures,
  ...exportsModule(hyphenManifest, hyphen, { name: NAME }).procedures,
  ...exportsModule(hyphenEnUsManifest, hyphenEnUs, { name: NAME }).procedures,
  ...exportsModule(hyphenDeManifest, hyphenDe, { name: NAME }).procedures,
  ...exportsModule(hyphenEsManifest, hyphenEs, { name: NAME }).procedures,
  ...exportsModule(hyphenFrManifest, hyphenFr, { name: NAME }).procedures,
  ...exportsModule(measurerManifest, measurer, { name: NAME }).procedures,
  ...exportsModule(fontsManifest, fonts, { name: NAME }).procedures,
  ...exportsModule(fontsInspectManifest, fontsInspect, { name: NAME }).procedures,
  ...handWrittenProcedures,
]);

export default typesetModule;

/**
 * This function registers the procedures of `@procedures/typeset` in a registry. The default is
 * the global registry.
 */
export function registerTypesetProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [typesetModule]);
}
