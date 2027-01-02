/**
 * The hand-written procedures of `@procedures/geo`: the functions of `src/procedures/geo` with their schemas and texts.
 *
 * The procedures that use the network send their requests with the `fetch` of the module. The default is
 * the global `fetch`, so the root stays safe for a browser. A Node host that takes calls from
 * others gives `createHostFetch()` of `@procedures/http` to `createGeoModule()`. Then the host
 * policy refuses a `baseUrl` on a loopback, private or link-local address.
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client/browser";
import * as z from "zod";
import type { Pace } from "polite-crawler/api";
import type { GeocodeResult } from "./geo.js";
import { DEFAULT_SHORT_TIMEOUT_MS } from "./defaults.js";
import { geoPace, type GeoFetch, type MapDataContext } from "./polite.js";
import { geoAddressPoint } from "./procedures/geo/addressPoint.js";
import { geoArcgisFeatures } from "./procedures/geo/arcgisFeatures.js";
import { geoDistance } from "./procedures/geo/distance.js";
import { geoGeocode } from "./procedures/geo/geocode.js";
import { geoGeohash } from "./procedures/geo/geohash.js";
import { geoLineReference } from "./procedures/geo/lineReference.js";
import { geoParseGeoJson, geoParseGeometry, geoParseLatLon } from "./procedures/geo/parse.js";
import { geoOgcFeatures } from "./procedures/geo/ogcFeatures.js";
import { geoOsmFeatures } from "./procedures/geo/osmFeatures.js";
import { geoSoilAtPoint } from "./procedures/geo/soilAtPoint.js";
import { geoSolarAtPoint } from "./procedures/geo/solarAtPoint.js";
import { geoWeatherAlerts } from "./procedures/geo/weatherAlerts.js";
import { geoArchivedAlerts } from "./procedures/geo/archivedAlerts.js";
import { geoEarthquakes } from "./procedures/geo/earthquakes.js";
import { geoPlaces } from "./procedures/geo/places.js";
import { geoRoute } from "./procedures/geo/route.js";
import { geoTable } from "./procedures/geo/table.js";
import { geoTrip } from "./procedures/geo/trip.js";
import { httpUrl, point, userAgent } from "./schemas.js";
import {
  GeoPlacesInputSchema,
  GeoPlacesOutputSchema,
  GeoTableInputSchema,
  GeoTableOutputSchema,
  GeoTripInputSchema,
  GeoTripOutputSchema,
  GeoAddressPointInputSchema,
  GeoAddressPointOutputSchema,
  GeoArcgisFeaturesInputSchema,
  GeoArcgisFeaturesOutputSchema,
  GeoOgcFeaturesInputSchema,
  GeoOgcFeaturesOutputSchema,
  GeoOsmFeaturesInputSchema,
  GeoOsmFeaturesOutputSchema,
  GeoDistanceInputSchema,
  GeoDistanceOutputSchema,
  GeoGeohashInputSchema,
  GeoGeohashOutputSchema,
  GeoSoilAtPointInputSchema,
  GeoSoilAtPointOutputSchema,
  GeoSolarAtPointInputSchema,
  GeoWeatherAlertsInputSchema,
  GeoWeatherAlertsOutputSchema,
  GeoEarthquakesInputSchema,
  GeoEarthquakesOutputSchema,
  GeoArchivedAlertsInputSchema,
  GeoArchivedAlertsOutputSchema,
  GeoSolarAtPointOutputSchema,
  type GeoDistanceInput,
  type GeoDistanceOutput,
  type GeoGeohashInput,
  type GeoGeohashOutput,
  GeoLineReferenceInputSchema,
  GeoLineReferenceOutputSchema,
  GeoParseGeoJsonOutputSchema,
  GeoParseInputSchema,
  GeoParseLatLonOutputSchema,
  type GeoLineReferenceInput,
  type GeoLineReferenceOutput,
  type GeoParseInput,
} from "./types.js";

const NETWORK_READ = { reads: ["network"], writes: [] };
const PURE = { reads: [], writes: [] };
const timeoutMs = z.number().int().positive().max(120_000).default(DEFAULT_SHORT_TIMEOUT_MS).describe(`The time limit, in milliseconds (default: ${DEFAULT_SHORT_TIMEOUT_MS})`);

/** The settings of the host for the procedures of this package. The procedure input cannot change them. */
export interface GeoProceduresOptions {
  /**
   * The function that sends the requests of the procedures that use the network. The default is
   * the global `fetch`. A Node host gives `createHostFetch()` of `@procedures/http`. A
   * `FetchJson` is sufficient for each procedure: the transport reads the body with `json()` when the response has
   * no `text()`. With the headers of the response, the pace also obeys `Retry-After`.
   */
  readonly fetch?: GeoFetch | undefined;
  /**
   * The pace of the procedures that use the network: one request in progress for each host, and a rest between
   * two requests. The default is the pace of the process (`geoPace()`). Give the pace of your other API clients to share it.
   */
  readonly pace?: Pace | undefined;
}

/** This function sends a request with the global `fetch` of the time of the call. */
const globalFetch: GeoFetch = (url, init) => fetch(url, init);

/** A builder of a procedure that uses the network, with the `fetch` and the pace of a host. Without them, it uses the defaults. */
type NetworkProcedure = (fetch: GeoFetch | undefined, pace: Pace | undefined) => AnyProcedure;

/** This function gives the builder of a procedure from its record: its name, its schemas, its text and the function that answers it. */
const networkProcedure =
  <I, O>(record: {
    readonly name: string;
    readonly input: z.ZodType<I>;
    readonly output: z.ZodType<O>;
    readonly description: string;
    readonly run: (input: I, context: MapDataContext) => Promise<O>;
  }): NetworkProcedure =>
  (fetch, pace) =>
    createProcedure()
      .path(["geo", record.name])
      .input(record.input)
      .output(record.output)
      .meta({ description: record.description, output: "json", effects: NETWORK_READ })
      .handler(async (input: I, ctx?: ProcedureContext): Promise<O> => record.run(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal }))
      .build();

// =============================================================================
// geo.geocode
// =============================================================================

const GeocodeInputSchema = z.object({
  query: z.string().min(1).describe("An address or a place name"),
  userAgent: userAgent.describe("The User-Agent that names your application. The Nominatim policy requires it, and it limits each application by it."),
  countryCodes: z.string().regex(/^[a-z]{2}(,[a-z]{2})*$/).optional().describe("Find only in these countries (ISO 3166-1 codes, for example us,ca)"),
  baseUrl: httpUrl.optional().describe("Another Nominatim server (default: the public server)"),
  timeoutMs,
});
type GeocodeInput = z.infer<typeof GeocodeInputSchema>;

interface GeocodeOutput {
  found: boolean;
  result?: GeocodeResult | undefined;
}
const GeocodeOutputSchema = z.object({
  found: z.boolean(),
  result: z.object({ lat: z.number(), lon: z.number(), displayName: z.string() }).optional(),
});

function geocodeProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "geocode"])
    .input(GeocodeInputSchema)
    .output(GeocodeOutputSchema)
    .meta({
      description: "Find the coordinates of an address or a place name (OpenStreetMap Nominatim)",
      args: ["query"],
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(async (input: GeocodeInput, ctx?: ProcedureContext): Promise<GeocodeOutput> => {
      const result = await geoGeocode(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal });
      return result === undefined ? { found: false } : { found: true, result };
    })
    .build();
}

// =============================================================================
// geo.route
// =============================================================================

const RouteInputSchema = z.object({
  from: point.describe("The start"),
  to: point.describe("The destination"),
  baseUrl: httpUrl.optional().describe("Another OSRM server (default: the public demonstration server)"),
  line: z.enum(["full", "simplified"]).optional().describe("Also give the points of the route: each point of the road (full) or fewer points (simplified)"),
  userAgent: userAgent.optional().describe("The User-Agent that names your application (default: @procedures/geo). The policy of the public OSRM server asks for it."),
  timeoutMs,
});
type RouteInput = z.infer<typeof RouteInputSchema>;
const RouteOutputSchema = z.object({
  km: z.number().describe("The distance, rounded to 0.1 km: a drive of less than 50 m gives 0"),
  minutes: z.number().describe("The time of the drive, in whole minutes, 1 or more"),
  meters: z.number().optional().describe("The distance in metres, without rounding"),
  seconds: z.number().optional().describe("The time of the drive in seconds, without rounding"),
  line: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
});
type RouteOutput = z.infer<typeof RouteOutputSchema>;

function routeProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "route"])
    .input(RouteInputSchema)
    .output(RouteOutputSchema)
    .meta({
      description: "Give the time and the distance of a drive between two points (OSRM)",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: RouteInput, ctx?: ProcedureContext): Promise<RouteOutput> => {
        const route = await geoRoute(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal });
        // The output schema has a mutable array, so the line is a copy of the readonly line of the result.
        const { line, ...sums } = route;
        return line === undefined ? sums : { ...sums, line: [...line] };
      }
    )
    .build();
}

// =============================================================================
// geo.osmFeatures, geo.arcgisFeatures and geo.ogcFeatures
// =============================================================================

const osmFeaturesProcedure: NetworkProcedure = networkProcedure({
  name: "osmFeatures",
  input: GeoOsmFeaturesInputSchema,
  output: GeoOsmFeaturesOutputSchema,
  description:
    "Give the features of OpenStreetMap in a box as GeoJSON (the Overpass API), for example the shelters or the roads of a town",
  run: geoOsmFeatures,
});

const arcgisFeaturesProcedure: NetworkProcedure = networkProcedure({
  name: "arcgisFeatures",
  input: GeoArcgisFeaturesInputSchema,
  output: GeoArcgisFeaturesOutputSchema,
  description:
    "Give the features of an ArcGIS layer in a box as GeoJSON, for example the evacuation zones of an official map service",
  run: geoArcgisFeatures,
});

const ogcFeaturesProcedure: NetworkProcedure = networkProcedure({
  name: "ogcFeatures",
  input: GeoOgcFeaturesInputSchema,
  output: GeoOgcFeaturesOutputSchema,
  description:
    "Give the items of an OGC API Features collection in a box as GeoJSON, for example the streams or the springs of a hydrography service",
  run: geoOgcFeatures,
});

const soilAtPointProcedure: NetworkProcedure = networkProcedure({
  name: "soilAtPoint",
  input: GeoSoilAtPointInputSchema,
  output: GeoSoilAtPointOutputSchema,
  description:
    "Give the soil at a point from USDA Soil Data Access (SSURGO): the major components of the map unit, with the septic rating, the slope, the drainage and the hydric rating",
  run: geoSoilAtPoint,
});

const addressPointProcedure: NetworkProcedure = networkProcedure({
  name: "addressPoint",
  input: GeoAddressPointInputSchema,
  output: GeoAddressPointOutputSchema,
  description:
    "Find the point of a street address of the United States on its address range (the Census Geocoder). The point is on the street line, near the road, not in the lot",
  run: geoAddressPoint,
});

const placesProcedure: NetworkProcedure = networkProcedure({
  name: "places",
  input: GeoPlacesInputSchema,
  output: GeoPlacesOutputSchema,
  description:
    "Give the places of a kind or a brand within a radius of a point, nearest first, from OpenStreetMap (the Overpass API): name, brand, address, opening hours and distance, for example each Pandora shop within 10 km",
  run: geoPlaces,
});

const tableProcedure: NetworkProcedure = networkProcedure({
  name: "table",
  input: GeoTableInputSchema,
  output: GeoTableOutputSchema,
  description:
    "Give the drive time and the distance between each pair of points in one request (the OSRM table service), for example the matrix of a trip of errands",
  run: geoTable,
});

const tripProcedure: NetworkProcedure = networkProcedure({
  name: "trip",
  input: GeoTripInputSchema,
  output: GeoTripOutputSchema,
  description:
    "Give the order of the points that makes the shortest drive from the first point (the OSRM trip service): a round trip, or a trip to a fixed end. It has no time windows",
  run: geoTrip,
});

const solarAtPointProcedure: NetworkProcedure = networkProcedure({
  name: "solarAtPoint",
  input: GeoSolarAtPointInputSchema,
  output: GeoSolarAtPointOutputSchema,
  description:
    "Give the monthly solar irradiation at a point from PVGIS (kWh/m²): on a horizontal plane, on the optimal plane and on a plane at an angle, with the monthly means and the yearly total",
  run: geoSolarAtPoint,
});

const weatherAlertsProcedure: NetworkProcedure = networkProcedure({
  name: "weatherAlerts",
  input: GeoWeatherAlertsInputSchema,
  output: GeoWeatherAlertsOutputSchema,
  description:
    "Give the active weather alerts of the US National Weather Service at a point",
  run: geoWeatherAlerts,
});

const earthquakesProcedure: NetworkProcedure = networkProcedure({
  name: "earthquakes",
  input: GeoEarthquakesInputSchema,
  output: GeoEarthquakesOutputSchema,
  description:
    "Give the earthquakes around a point from the U.S. Geological Survey, newest first",
  run: geoEarthquakes,
});

const archivedAlertsProcedure: NetworkProcedure = networkProcedure({
  name: "archivedAlerts",
  input: GeoArchivedAlertsInputSchema,
  output: GeoArchivedAlertsOutputSchema,
  description:
    "Give the archived public alerts of FEMA IPAWS whose area has a point, newest first",
  run: geoArchivedAlerts,
});

export const geoWeatherAlertsProcedure: AnyProcedure = weatherAlertsProcedure(undefined, undefined);

export const geoEarthquakesProcedure: AnyProcedure = earthquakesProcedure(undefined, undefined);

export const geoArchivedAlertsProcedure: AnyProcedure = archivedAlertsProcedure(undefined, undefined);

export const geoGeocodeProcedure: AnyProcedure = geocodeProcedure(undefined, undefined);

export const geoRouteProcedure: AnyProcedure = routeProcedure(undefined, undefined);

export const geoOsmFeaturesProcedure: AnyProcedure = osmFeaturesProcedure(undefined, undefined);

export const geoArcgisFeaturesProcedure: AnyProcedure = arcgisFeaturesProcedure(undefined, undefined);

export const geoOgcFeaturesProcedure: AnyProcedure = ogcFeaturesProcedure(undefined, undefined);

export const geoSoilAtPointProcedure: AnyProcedure = soilAtPointProcedure(undefined, undefined);

export const geoAddressPointProcedure: AnyProcedure = addressPointProcedure(undefined, undefined);

export const geoSolarAtPointProcedure: AnyProcedure = solarAtPointProcedure(undefined, undefined);

export const geoPlacesProcedure: AnyProcedure = placesProcedure(undefined, undefined);

export const geoTableProcedure: AnyProcedure = tableProcedure(undefined, undefined);

export const geoTripProcedure: AnyProcedure = tripProcedure(undefined, undefined);

// =============================================================================
// geo.distance
// =============================================================================

/**
 * The procedure `geo.distance`.
 *
 * @deprecated Use the generated procedure `geo.distanceKm` with `{ a, b, radiusKm: 6371 }`. It gives the same value.
 * The default radius of `geo.distanceKm` is 6371.0088 km. This procedure goes in version 0.90.0.
 */
export const geoDistanceProcedure: AnyProcedure = createProcedure()
  .path(["geo", "distance"])
  .input(GeoDistanceInputSchema)
  .output(GeoDistanceOutputSchema)
  .meta({
    description:
      "Give the great-circle distance between two points in kilometres (haversine), without the network. Deprecated: use geo.distanceKm with radiusKm 6371",
    output: "json",
    effects: PURE,
    deprecated: true,
  })
  .handler(async (input: GeoDistanceInput): Promise<GeoDistanceOutput> => geoDistance(input))
  .build();

// =============================================================================
// geo.geohash
// =============================================================================

export const geoGeohashProcedure: AnyProcedure = createProcedure()
  .path(["geo", "geohash"])
  .input(GeoGeohashInputSchema)
  .output(GeoGeohashOutputSchema)
  .meta({
    description: "Give the geohash of a point and the cell of that geohash, without the network",
    output: "json",
    effects: PURE,
  })
  .handler(async (input: GeoGeohashInput): Promise<GeoGeohashOutput> => geoGeohash(input))
  .build();

// =============================================================================
// geo.parseLatLon, geo.parseGeometry, geo.parseGeoJson and geo.lineReference
// =============================================================================

/** This function builds a pure procedure that examines a value with a parse of the home. */
const parseProcedure = (name: string, description: string, output: z.ZodType, parse: (input: GeoParseInput) => Promise<unknown>): AnyProcedure =>
  createProcedure()
    .path(["geo", name])
    .input(GeoParseInputSchema)
    .output(output)
    .meta({ description, output: "json", effects: PURE })
    .handler(async (input: GeoParseInput): Promise<unknown> => parse(input))
    .build();

export const geoParseLatLonProcedure: AnyProcedure = parseProcedure(
  "parseLatLon",
  "Read a point { lat, lon } from a value of any shape. It gives the point, or the GeoError as a record",
  GeoParseLatLonOutputSchema,
  geoParseLatLon,
);

export const geoParseGeometryProcedure: AnyProcedure = parseProcedure(
  "parseGeometry",
  "Examine a value against the rules of a GeoJSON geometry. It gives the geometry, or the GeoError as a record",
  GeoParseGeoJsonOutputSchema,
  geoParseGeometry,
);

export const geoParseGeoJsonProcedure: AnyProcedure = parseProcedure(
  "parseGeoJson",
  "Examine a value against RFC 7946 (GeoJSON). It gives the object, or the GeoError as a record",
  GeoParseGeoJsonOutputSchema,
  geoParseGeoJson,
);

export const geoLineReferenceProcedure: AnyProcedure = createProcedure()
  .path(["geo", "lineReference"])
  .input(GeoLineReferenceInputSchema)
  .output(GeoLineReferenceOutputSchema)
  .meta({
    description:
      "Put a line on a plane one time, and give its length, the nearest point of the line to each point and the point at each distance. For one query, use geo.nearestOnLine or geo.pointAlongLine",
    output: "json",
    effects: PURE,
  })
  .handler(async (input: GeoLineReferenceInput): Promise<GeoLineReferenceOutput> => geoLineReference(input))
  .build();

/** The hand-written procedures with no effect. They do not use the settings of the host. */
const pureProcedures: readonly AnyProcedure[] = [
  geoDistanceProcedure,
  geoGeohashProcedure,
  geoParseLatLonProcedure,
  geoParseGeometryProcedure,
  geoParseGeoJsonProcedure,
  geoLineReferenceProcedure,
];

/** The procedures that use the network, each with its builder. A new procedure has its record above and one line here. */
const networkProcedures: readonly (readonly [AnyProcedure, NetworkProcedure])[] = [
  [geoGeocodeProcedure, geocodeProcedure],
  [geoRouteProcedure, routeProcedure],
  [geoOsmFeaturesProcedure, osmFeaturesProcedure],
  [geoArcgisFeaturesProcedure, arcgisFeaturesProcedure],
  [geoOgcFeaturesProcedure, ogcFeaturesProcedure],
  [geoSoilAtPointProcedure, soilAtPointProcedure],
  [geoAddressPointProcedure, addressPointProcedure],
  [geoSolarAtPointProcedure, solarAtPointProcedure],
  [geoWeatherAlertsProcedure, weatherAlertsProcedure],
  [geoEarthquakesProcedure, earthquakesProcedure],
  [geoArchivedAlertsProcedure, archivedAlertsProcedure],
  [geoPlacesProcedure, placesProcedure],
  [geoTableProcedure, tableProcedure],
  [geoTripProcedure, tripProcedure],
];

export const geoProcedures: AnyProcedure[] = [...networkProcedures.map(([procedure]) => procedure), ...pureProcedures];

/**
 * This function gives the procedures of this package with the settings of the host. Without a
 * `fetch` and a `pace`, it gives `geoProcedures`.
 */
export function createGeoProcedures(options: GeoProceduresOptions = {}): AnyProcedure[] {
  if (options.fetch === undefined && options.pace === undefined) return geoProcedures;
  return [...networkProcedures.map(([, build]) => build(options.fetch, options.pace)), ...pureProcedures];
}
