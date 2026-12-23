/**
 * bundle-assistant - the tools of the personal assistant (roadmap R48), for an MCP host that opts
 * in: `MCP_BUNDLES=@procedures/bundle-mcp,@procedures/bundle-assistant`.
 *
 * The bundle has the procedures of `ics`, `mail`, `geo`, `weather` and `exif`. The tools are only
 * the procedures that are pure, or that read a fixed public service:
 *
 * - `ics.parse`, `ics.occurrences`, `ics.write`, `mail.parse`, `geo.distance`, `geo.distanceKm`,
 *   `geo.geohash`: pure. `geo.distance` is deprecated, and `geo.distanceKm` replaces it.
 * - `geo.geocode`, `geo.route`, `geo.soilAtPoint`, `geo.solarAtPoint`, `geo.places`, `geo.table`, `geo.trip`,
 *   `geo.weatherAlerts`, `geo.earthquakes`, `geo.archivedAlerts`, `weather.forecast`: they read one public service each. `geo.places` gives at most 500 places, 50 by default.
 *   `geo.earthquakes` and `geo.archivedAlerts` give at most 1000 events, 50 by default.
 * - `exif.read`: it reads a file of the host.
 *
 * These procedures are not tools:
 *
 * - `ics.fetch` fetches any URL, so a tool call can carry data out in the URL.
 * - `geo.arcgisFeatures` and `geo.ogcFeatures` read a layer of any host, for the same reason. `geo.osmFeatures` can give
 *   megabytes of features for one box, which is too large for a tool result.
 * - `geo.addressPoint` reads the Census Geocoder for scripts. `geo.geocode` already gives the point of an address to a tool call.
 * - `mail.headers` reads a private mailbox.
 * - Each generated procedure of `geo` (`geoManifest`) with a field that has no description
 *   (`proceduresWithoutText` of `@procedures/compiler`). A tool shows the description of each field
 *   to the model, and the home gives these descriptions in its doc comments. When the home gives
 *   the text of each field of a procedure, the procedure becomes a tool. Each generated procedure
 *   of `geo` is pure. Each tool costs approximately 386 tokens in the tool list of a session that
 *   lists each tool. The search listing of the MCP server does not have this cost.
 * - `geo.parseLatLon`, `geo.parseGeometry`, `geo.parseGeoJson` and `geo.lineReference` are pure forms of
 *   functions of the home. The same cost applies to them.
 * - `notify.send` (not in the bundle) posts to any topic of a public server.
 * - `restic.run` and `tailscale.run` (not in the bundle) run destructive commands.
 *
 * The request of `weather.forecast` goes through the default host policy of `@procedures/http`.
 * The policy refuses a `baseUrl` on a loopback, private or link-local address (audit pass 2, O55).
 * `mcpHostModules` gives `geo` and `ics` with the same policy, for an MCP host. The `fetch` of `geo`
 * also sends the POST of `geo.soilAtPoint`, and only to the host of Soil Data Access.
 * That service takes its query only in the body of a POST, and the query only reads.
 *
 * This file has no side effects: an MCP host builds its own registry from `bundleAssistantModules`.
 * `register.ts` registers the same modules in the global registry.
 */

import { definePackage, type ProcedureModule, type PackageDefinition } from "@procedures/client";
import { proceduresWithoutText } from "@procedures/compiler";
import { createHostFetch } from "@procedures/http";
import icsModule, { createIcsModule } from "@procedures/ics/module";
import mailModule from "@procedures/mail/module";
import geoModule, { createGeoModule, geoManifest } from "@procedures/geo/module";
import { SOIL_DATA_ACCESS_HOST } from "@procedures/geo";
import weatherModule from "@procedures/weather/module";
import exifModule from "@procedures/exif/module";

/** The modules of the bundle, for `createRegistry()`. Importing this file registers nothing. */
export const bundleAssistantModules: readonly ProcedureModule[] = [icsModule, mailModule, geoModule, weatherModule, exifModule];

/** The `fetch` of `mcpHostModules`: the default host policy of `@procedures/http`. */
const hostFetch = createHostFetch();

/** The `fetch` of `geo` in `mcpHostModules`: the default host policy, and a POST that only reads to the one host of `geo.soilAtPoint`. */
const geoHostFetch = createHostFetch({ readOnlyPost: [SOIL_DATA_ACCESS_HOST] });

/**
 * The modules of `geo` and `ics` with the default host policy of `@procedures/http`, for an MCP
 * host. The host gives them to `createRegistry()` before the bundle. In one call, the first
 * module of a name counts, so they replace the default modules of `geo` and `ics`.
 *
 * The bundle keeps the default modules. A registry with the default modules (`mark`, the site)
 * refuses a second copy of a procedure with another handler.
 */
export const mcpHostModules: readonly ProcedureModule[] = [createIcsModule({ fetch: hostFetch }), createGeoModule({ fetch: geoHostFetch })];

const bundleAssistantPackage: PackageDefinition = definePackage("@procedures/bundle-assistant", [], bundleAssistantModules);

/** The bundle as one module: no procedures of its own, and the modules above as requirements. */
export const bundleAssistantModule: ProcedureModule = bundleAssistantPackage.module;

export default bundleAssistantModule;

/** The namespaces whose procedures the MCP server gives to Claude as tools. */
export const mcpNamespaces: readonly string[] = ["exif", "geo", "ics", "mail", "weather"];

/**
 * The generated procedures of `geo` that are tools, but have a field with no description.
 * `geo.distanceKm` replaces the deprecated `geo.distance`, so a host can move to it before the
 * removal. Its fields `a` and `b` have no text in the home. When the home gives the text, the key
 * leaves this list, and the list goes.
 */
const geoToolsWithoutText: ReadonlySet<string> = new Set(["geo.distanceKm"]);

/**
 * The procedures of those namespaces that are not tools (see the comment of this file). The
 * generated procedures of `geo` with a field that has no description come from `geoManifest`.
 * Thus a new function of the home with no text is not a tool.
 */
export const mcpExclude: readonly string[] = [
  "ics.fetch",
  "mail.headers",
  "geo.arcgisFeatures",
  "geo.ogcFeatures",
  "geo.osmFeatures",
  "geo.addressPoint",
  "geo.parseLatLon",
  "geo.parseGeometry",
  "geo.parseGeoJson",
  "geo.lineReference",
  ...proceduresWithoutText(geoManifest).filter((key) => !geoToolsWithoutText.has(key)),
];

/**
 * This function registers the procedures of @procedures/bundle-assistant, and of the modules that
 * it requires, in a registry. The default is the global registry.
 */
export const registerBundleAssistantProcedures: PackageDefinition["register"] = bundleAssistantPackage.register;
