/**
 * The procedures of @procedures/geo as data. Importing this file registers nothing.
 *
 * The module has two parts. The hand-written procedures call the network (`geo.geocode`,
 * `geo.route`, `geo.osmFeatures`, `geo.arcgisFeatures`, `geo.ogcFeatures`), keep an older form (`geo.distance`, `geo.geohash`), or give a JSON
 * form that the generator cannot make (`geo.parseLatLon`, `geo.parseGeometry`, `geo.parseGeoJson`, `geo.lineReference`). The generated procedures
 * come from the types of `@mark1russell7/geo`: `node scripts/wraps.ts generate` writes
 * `src/manifest.ts` and `src/manifests`, so no generated procedure can drift from its function.
 */

import * as geo from "@mark1russell7/geo";
import * as admin1 from "@mark1russell7/geo/admin1";
import * as fips from "@mark1russell7/geo/fips";
import * as projection from "@mark1russell7/geo/projection";
import * as shapefile from "@mark1russell7/geo/shapefile";
import { defineModule, definePackage, type AnyProcedure, type ProcedureModule, type PackageDefinition } from "@procedures/client/browser";
import { exportsModule } from "@procedures/compiler";
import { manifest } from "./manifest.js";
import { manifest as admin1Manifest } from "./manifests/admin1.js";
import { manifest as fipsManifest } from "./manifests/fips.js";
import { manifest as projectionManifest } from "./manifests/projection.js";
import { manifest as shapefileManifest } from "./manifests/shapefile.js";
import { createGeoProcedures, geoProcedures, type GeoProceduresOptions } from "./procedures.js";

/** The manifests of the generated procedures, one for each entry: the names, the schemas, the effects and each exemption with its reason. */
export {
  manifest as geoManifest,
  admin1Manifest as geoAdmin1Manifest,
  fipsManifest as geoFipsManifest,
  projectionManifest as geoProjectionManifest,
  shapefileManifest as geoShapefileManifest,
};

const NAME = "@procedures/geo";

/**
 * The generated procedures `geo.*`: one for each function of the home with JSON inputs and a JSON output. The other
 * entries are `geo.admin1.*` (states and provinces), `geo.fips.*` (country codes), `geo.projection.*` (map projections)
 * and `geo.shapefile.*` (the bytes of a shapefile).
 */
export const geoHomeProcedures: readonly AnyProcedure[] = [
  ...exportsModule(manifest, geo, { name: NAME }).procedures,
  ...exportsModule(admin1Manifest, admin1, { name: NAME }).procedures,
  ...exportsModule(fipsManifest, fips, { name: NAME }).procedures,
  ...exportsModule(projectionManifest, projection, { name: NAME }).procedures,
  ...exportsModule(shapefileManifest, shapefile, { name: NAME }).procedures,
];

const geoPackage: PackageDefinition = definePackage("@procedures/geo", [...geoProcedures, ...geoHomeProcedures]);

export const geoModule: ProcedureModule = geoPackage.module;

export default geoModule;

/**
 * This function gives the module with the settings of the host: the `fetch` of the procedures
 * that use the network, and the pace of the map data procedures. Without options, it gives `geoModule`. A Node host that takes calls from others
 * gives `createHostFetch()` of `@procedures/http`, so the host policy examines each `baseUrl`.
 *
 * ```ts
 * createRegistry(createGeoModule({ fetch: createHostFetch() }));
 * ```
 */
export function createGeoModule(options: GeoProceduresOptions = {}): ProcedureModule {
  if (options.fetch === undefined && options.pace === undefined) return geoModule;
  return defineModule("@procedures/geo", [...createGeoProcedures(options), ...geoHomeProcedures]);
}

/**
 * This function registers the procedures of @procedures/geo in a registry. The default is the
 * global registry.
 */
export const registerGeoProcedures: PackageDefinition["register"] = geoPackage.register;
