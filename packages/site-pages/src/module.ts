/**
 * The procedures of `@mark1russell7/site-pages` as data. An import of this file registers nothing.
 *
 * The manifests come from the types of the home: `node scripts/wraps.ts generate` writes them, one
 * file for each entry. No procedure is written by hand, so no procedure can drift from its function.
 * The first call of a procedure of an entry other than the root loads that entry. Thus only a call of
 * `sitePages.react.*` needs React.
 */

import * as home from "@mark1russell7/site-pages";
import { defineModule, registerModules, PROCEDURE_REGISTRY, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as chromeManifest } from "./manifests/chrome.js";
import { manifest as configManifest } from "./manifests/config.js";
import { manifest as explorerManifest } from "./manifests/explorer.js";
import { manifest as offlineManifest } from "./manifests/offline.js";
import { manifest as reactManifest } from "./manifests/react.js";
import { manifest as viteManifest } from "./manifests/vite.js";

/** The manifests of the procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as sitePagesManifest,
  chromeManifest as sitePagesChromeManifest,
  configManifest as sitePagesConfigManifest,
  explorerManifest as sitePagesExplorerManifest,
  offlineManifest as sitePagesOfflineManifest,
  reactManifest as sitePagesReactManifest,
  viteManifest as sitePagesViteManifest,
};

const NAME = "@procedures/site-pages";

/** The procedures `sitePages.*`: one for each function of the home with JSON inputs and a JSON output. */
export const sitePagesModule: ProcedureModule = defineModule(NAME, [
  ...exportsModule(manifest, home, { name: NAME }).procedures,
  ...exportsModule(chromeManifest, () => import("@mark1russell7/site-pages/chrome"), { name: NAME }).procedures,
  ...exportsModule(configManifest, () => import("@mark1russell7/site-pages/config"), { name: NAME }).procedures,
  ...exportsModule(explorerManifest, () => import("@mark1russell7/site-pages/explorer"), { name: NAME }).procedures,
  ...exportsModule(offlineManifest, () => import("@mark1russell7/site-pages/offline"), { name: NAME }).procedures,
  ...exportsModule(reactManifest, () => import("@mark1russell7/site-pages/react"), { name: NAME }).procedures,
  ...exportsModule(viteManifest, () => import("@mark1russell7/site-pages/vite"), { name: NAME }).procedures,
]);

export default sitePagesModule;

/**
 * This function registers the procedures of `@procedures/site-pages` in a registry. The default is
 * the global registry.
 */
export function registerSitePagesProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [sitePagesModule]);
}
