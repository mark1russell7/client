/**
 * The procedures of `@mark1russell7/algebra` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 */

import * as algebra from "@mark1russell7/algebra";
import * as availability from "@mark1russell7/algebra/availability";
import * as clock from "@mark1russell7/algebra/clock";
import * as cron from "@mark1russell7/algebra/cron";
import * as openingHours from "@mark1russell7/algebra/opening-hours";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as availabilityManifest } from "./manifests/availability.js";
import { manifest as clockManifest } from "./manifests/clock.js";
import { manifest as cronManifest } from "./manifests/cron.js";
import { manifest as openingHoursManifest } from "./manifests/opening-hours.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as algebraManifest,
  availabilityManifest as algebraAvailabilityManifest,
  clockManifest as algebraClockManifest,
  cronManifest as algebraCronManifest,
  openingHoursManifest as algebraOpeningHoursManifest,
};

const NAME = "@procedures/algebra";

/**
 * The procedures `algebra.*`: one for each function of the home with JSON inputs and a JSON output. The functions of
 * civil time are `algebra.clock.*`. The other entries are `algebra.availability.*`, `algebra.cron.*` and
 * `algebra.openingHours.*`.
 */
export const algebraModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, algebra, { name: NAME }).procedures,
  ...exportsModule(availabilityManifest, availability, { name: NAME }).procedures,
  ...exportsModule(clockManifest, clock, { name: NAME }).procedures,
  ...exportsModule(cronManifest, cron, { name: NAME }).procedures,
  ...exportsModule(openingHoursManifest, openingHours, { name: NAME }).procedures,
]);

export default algebraModule;

/**
 * This function registers the procedures of `@procedures/algebra` in a registry. The default is
 * the global registry.
 */
export function registerAlgebraProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [algebraModule]);
}
