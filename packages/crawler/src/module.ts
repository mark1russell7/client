/**
 * The procedures of `polite-crawler` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. The hand-written procedures are in `src/procedures.ts`:
 * a crawler is an object with a state, so they take its handle.
 */

import * as home from "polite-crawler";
import * as api from "polite-crawler/api";
import * as classify from "polite-crawler/classify";
import * as hours from "polite-crawler/hours";
import * as html from "polite-crawler/html";
import * as pinned from "polite-crawler/pinned";
import * as politeness from "polite-crawler/politeness";
import * as robots from "polite-crawler/robots";
import * as signals from "polite-crawler/signals";
import * as text from "polite-crawler/text";
import * as urls from "polite-crawler/urls";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type AnyProcedure, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as apiManifest } from "./manifests/api.js";
import { manifest as classifyManifest } from "./manifests/classify.js";
import { manifest as hoursManifest } from "./manifests/hours.js";
import { manifest as htmlManifest } from "./manifests/html.js";
import { manifest as pinnedManifest } from "./manifests/pinned.js";
import { manifest as politenessManifest } from "./manifests/politeness.js";
import { manifest as robotsManifest } from "./manifests/robots.js";
import { manifest as signalsManifest } from "./manifests/signals.js";
import { manifest as textManifest } from "./manifests/text.js";
import { manifest as urlsManifest } from "./manifests/urls.js";
import { createCrawlerProcedures, handWrittenProcedures, type CrawlerOptions } from "./procedures.js";

export { CRAWLER_HANDLE, type CrawlerOptions } from "./procedures.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export { manifest as crawlerManifest, apiManifest as crawlerApiManifest, classifyManifest as crawlerClassifyManifest, hoursManifest as crawlerHoursManifest, htmlManifest as crawlerHtmlManifest, pinnedManifest as crawlerPinnedManifest, politenessManifest as crawlerPolitenessManifest, robotsManifest as crawlerRobotsManifest, signalsManifest as crawlerSignalsManifest, textManifest as crawlerTextManifest, urlsManifest as crawlerUrlsManifest };

const NAME = "@procedures/crawler";

/** The generated procedures: one for each function of the home with JSON inputs and a JSON output. */
const generated: readonly AnyProcedure[] = [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(apiManifest, api, { name: NAME }).procedures,
  ...exportsModule(classifyManifest, classify, { name: NAME }).procedures,
  ...exportsModule(hoursManifest, hours, { name: NAME }).procedures,
  ...exportsModule(htmlManifest, html, { name: NAME }).procedures,
  ...exportsModule(pinnedManifest, pinned, { name: NAME }).procedures,
  ...exportsModule(politenessManifest, politeness, { name: NAME }).procedures,
  ...exportsModule(robotsManifest, robots, { name: NAME }).procedures,
  ...exportsModule(signalsManifest, signals, { name: NAME }).procedures,
  ...exportsModule(textManifest, text, { name: NAME }).procedures,
  ...exportsModule(urlsManifest, urls, { name: NAME }).procedures,
];

/** The procedures `crawler.*`: the generated ones, and the hand-written ones with the defaults of the home. */
export const crawlerModule: ProcedureModule = defineModule(NAME, [...generated, ...handWrittenProcedures]);

/** This function gives the module with the function of the host that opens a crawler. */
export function createCrawlerModule(options: CrawlerOptions = {}): ProcedureModule {
  return defineModule(NAME, [...generated, ...createCrawlerProcedures(options)]);
}

export default crawlerModule;

/**
 * This function registers the procedures of `@procedures/crawler` in a registry. The default is
 * the global registry.
 */
export function registerCrawlerProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [crawlerModule]);
}
