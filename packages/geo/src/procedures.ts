/**
 * The procedures of `@procedures/geo`: `geo.geocode`, `geo.route`, `geo.osmFeatures`,
 * `geo.arcgisFeatures`, `geo.ogcFeatures`, `geo.soilAtPoint`, `geo.elevation`, `geo.addressPoint`, `geo.solarAtPoint`,
 * `geo.weatherAlerts`, `geo.earthquakes`, `geo.archivedAlerts`, `geo.places`, `geo.table`, `geo.trip`, `geo.distance`, `geo.geohash`,
 * `geo.parseLatLon`, `geo.parseGeometry`, `geo.parseGeoJson` and `geo.lineReference`.
 *
 * The procedures that use the network send their requests with the `fetch` of the module. The default is
 * the global `fetch`, so the root stays safe for a browser. A Node host that takes calls from
 * others gives `createHostFetch()` of `@procedures/http` to `createGeoModule()`. Then the host
 * policy refuses a `baseUrl` on a loopback, private or link-local address (audit pass 2, O55).
 */

import { createProcedure, type AnyProcedure, type ProcedureContext } from "@procedures/client/browser";
import * as z from "zod";
import type { Pace } from "polite-crawler/api";
import { OSM_ATTRIBUTION } from "./features.js";
import type { GeocodeResult } from "./geo.js";
import { OSRM_ATTRIBUTION } from "./osrm.js";
import { geoPace, type GeoFetch } from "./polite.js";
import { geoAddressPoint } from "./procedures/geo/addressPoint.js";
import { geoArcgisFeatures } from "./procedures/geo/arcgisFeatures.js";
import { geoDistance } from "./procedures/geo/distance.js";
import { geoElevation } from "./procedures/geo/elevation.js";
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
import {
  GeoPlacesInputSchema,
  GeoPlacesOutputSchema,
  type GeoPlacesInput,
  type GeoPlacesOutput,
  GeoTableInputSchema,
  GeoTableOutputSchema,
  type GeoTableInput,
  type GeoTableOutput,
  GeoTripInputSchema,
  GeoTripOutputSchema,
  type GeoTripInput,
  type GeoTripOutput,
  GeoAddressPointInputSchema,
  GeoAddressPointOutputSchema,
  type GeoAddressPointInput,
  type GeoAddressPointOutput,
  GeoArcgisFeaturesInputSchema,
  GeoArcgisFeaturesOutputSchema,
  GeoOgcFeaturesInputSchema,
  GeoOgcFeaturesOutputSchema,
  GeoOsmFeaturesInputSchema,
  GeoOsmFeaturesOutputSchema,
  type GeoArcgisFeaturesInput,
  type GeoArcgisFeaturesOutput,
  type GeoOgcFeaturesInput,
  type GeoOgcFeaturesOutput,
  type GeoOsmFeaturesInput,
  type GeoOsmFeaturesOutput,
  GeoDistanceInputSchema,
  GeoDistanceOutputSchema,
  GeoGeohashInputSchema,
  GeoGeohashOutputSchema,
  GeoSoilAtPointInputSchema,
  GeoSoilAtPointOutputSchema,
  type GeoSoilAtPointInput,
  type GeoSoilAtPointOutput,
  GeoElevationInputSchema,
  GeoElevationOutputSchema,
  type GeoElevationInput,
  type GeoElevationOutput,
  GeoSolarAtPointInputSchema,
  GeoWeatherAlertsInputSchema,
  GeoWeatherAlertsOutputSchema,
  type GeoWeatherAlertsInput,
  type GeoWeatherAlertsOutput,
  GeoEarthquakesInputSchema,
  GeoEarthquakesOutputSchema,
  type GeoEarthquakesInput,
  type GeoEarthquakesOutput,
  GeoArchivedAlertsInputSchema,
  GeoArchivedAlertsOutputSchema,
  type GeoArchivedAlertsInput,
  type GeoArchivedAlertsOutput,
  GeoSolarAtPointOutputSchema,
  type GeoSolarAtPointInput,
  type GeoSolarAtPointOutput,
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
const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
const timeoutMs = z.number().int().positive().max(120_000).default(20_000).describe("The time limit, in milliseconds (default: 20000)");

/** The settings of the host for the procedures of this package. The procedure input cannot change them. */
export interface GeoProceduresOptions {
  /**
   * The function that sends the requests of the procedures that use the network. The default is
   * the global `fetch`. A Node host gives `createHostFetch()` of `@procedures/http`. A
   * `FetchJson` is sufficient for `geo.geocode` and `geo.route`: the transport reads the body with
   * `json()` when the response has no `text()`. The map data procedures also read `text()` and the headers.
   */
  readonly fetch?: GeoFetch | undefined;
  /**
   * The pace of the procedures that use the network (`geo.geocode`, `geo.route`, `geo.osmFeatures`, `geo.arcgisFeatures`,
   * `geo.ogcFeatures`, `geo.soilAtPoint`, `geo.elevation`, `geo.addressPoint`, `geo.solarAtPoint`, `geo.weatherAlerts`, `geo.earthquakes`, `geo.archivedAlerts`, `geo.places`, `geo.table`, `geo.trip`): one request in progress for each host, and a rest between two requests. The default is the pace of the process
   * (`geoPace()`). Give the pace of your other API clients to share it.
   */
  readonly pace?: Pace | undefined;
}

/** This function sends a request with the global `fetch` of the time of the call. */
const globalFetch: GeoFetch = (url, init) => fetch(url, init);

// =============================================================================
// geo.geocode
// =============================================================================

const GeocodeInputSchema = z.object({
  query: z.string().min(1).describe("An address or a place name"),
  userAgent: z
    .string()
    .min(3)
    .describe("The User-Agent that names your application. The Nominatim policy requires it, and it limits each application by it."),
  countryCodes: z.string().regex(/^[a-z]{2}(,[a-z]{2})*$/).optional().describe("Find only in these countries (ISO 3166-1 codes, for example us,ca)"),
  baseUrl: z.url().optional().describe("Another Nominatim server (default: the public server)"),
  timeoutMs,
});
type GeocodeInput = z.infer<typeof GeocodeInputSchema>;

interface GeocodeOutput {
  found: boolean;
  result?: GeocodeResult | undefined;
  attribution?: string | undefined;
}
const GeocodeOutputSchema = z.object({
  found: z.boolean(),
  result: z.object({ lat: z.number(), lon: z.number(), displayName: z.string() }).optional(),
  attribution: z.string().optional().describe("The copyright text of the data, when there is a result. A map or a list of the results shows it"),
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
      return result === undefined ? { found: false } : { found: true, result, attribution: OSM_ATTRIBUTION };
    })
    .build();
}

// =============================================================================
// geo.route
// =============================================================================

const RouteInputSchema = z.object({
  from: point.describe("The start"),
  to: point.describe("The destination"),
  baseUrl: z.url().optional().describe("Another OSRM server (default: the public demonstration server)"),
  line: z.enum(["full", "simplified"]).optional().describe("Also give the points of the route: each point of the road (full) or fewer points (simplified)"),
  userAgent: z.string().min(3).optional().describe("The User-Agent that names your application (default: @procedures/geo). The policy of the public OSRM server asks for it."),
  timeoutMs,
});
type RouteInput = z.infer<typeof RouteInputSchema>;
const RouteOutputSchema = z.object({
  km: z.number(),
  minutes: z.number(),
  line: z.array(z.object({ lat: z.number(), lon: z.number() })).optional(),
  attribution: z.string().describe("The copyright text of the road data. A map or a list of the results shows it"),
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
        const output = { km: route.km, minutes: route.minutes, attribution: OSRM_ATTRIBUTION };
        return route.line ? { ...output, line: [...route.line] } : output;
      }
    )
    .build();
}

// =============================================================================
// geo.osmFeatures, geo.arcgisFeatures and geo.ogcFeatures
// =============================================================================

function osmFeaturesProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "osmFeatures"])
    .input(GeoOsmFeaturesInputSchema)
    .output(GeoOsmFeaturesOutputSchema)
    .meta({
      description: "Give the features of OpenStreetMap in a box as GeoJSON (the Overpass API), for example the shelters or the roads of a town",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoOsmFeaturesInput, ctx?: ProcedureContext): Promise<GeoOsmFeaturesOutput> =>
        geoOsmFeatures(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function arcgisFeaturesProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "arcgisFeatures"])
    .input(GeoArcgisFeaturesInputSchema)
    .output(GeoArcgisFeaturesOutputSchema)
    .meta({
      description: "Give the features of an ArcGIS layer in a box as GeoJSON, for example the evacuation zones of an official map service",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoArcgisFeaturesInput, ctx?: ProcedureContext): Promise<GeoArcgisFeaturesOutput> =>
        geoArcgisFeatures(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function ogcFeaturesProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "ogcFeatures"])
    .input(GeoOgcFeaturesInputSchema)
    .output(GeoOgcFeaturesOutputSchema)
    .meta({
      description: "Give the items of an OGC API Features collection in a box as GeoJSON, for example the streams or the springs of a hydrography service",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoOgcFeaturesInput, ctx?: ProcedureContext): Promise<GeoOgcFeaturesOutput> =>
        geoOgcFeatures(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function soilAtPointProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "soilAtPoint"])
    .input(GeoSoilAtPointInputSchema)
    .output(GeoSoilAtPointOutputSchema)
    .meta({
      description:
        "Give the soil at a point from USDA Soil Data Access (SSURGO): the major components of the map unit, with the septic rating, the slope, the drainage and the hydric rating",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoSoilAtPointInput, ctx?: ProcedureContext): Promise<GeoSoilAtPointOutput> =>
        geoSoilAtPoint(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function elevationProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "elevation"])
    .input(GeoElevationInputSchema)
    .output(GeoElevationOutputSchema)
    .meta({
      description: "Give the elevation in metres at one or more points of the United States, from the USGS 3D Elevation Program (3DEP)",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoElevationInput, ctx?: ProcedureContext): Promise<GeoElevationOutput> =>
        geoElevation(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function addressPointProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "addressPoint"])
    .input(GeoAddressPointInputSchema)
    .output(GeoAddressPointOutputSchema)
    .meta({
      description:
        "Find the point of a street address of the United States on its address range (the Census Geocoder). The point is on the street line, near the road, not in the lot",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoAddressPointInput, ctx?: ProcedureContext): Promise<GeoAddressPointOutput> =>
        geoAddressPoint(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function placesProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "places"])
    .input(GeoPlacesInputSchema)
    .output(GeoPlacesOutputSchema)
    .meta({
      description:
        "Give the places of a kind or a brand within a radius of a point, nearest first, from OpenStreetMap (the Overpass API): name, brand, address, opening hours and distance, for example each Pandora shop within 10 km",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoPlacesInput, ctx?: ProcedureContext): Promise<GeoPlacesOutput> =>
        geoPlaces(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function tableProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "table"])
    .input(GeoTableInputSchema)
    .output(GeoTableOutputSchema)
    .meta({
      description:
        "Give the drive time and the distance between each pair of points in one request (the OSRM table service), for example the matrix of a trip of errands",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoTableInput, ctx?: ProcedureContext): Promise<GeoTableOutput> =>
        geoTable(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function tripProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "trip"])
    .input(GeoTripInputSchema)
    .output(GeoTripOutputSchema)
    .meta({
      description:
        "Give the order of the points that makes the shortest drive from the first point (the OSRM trip service): a round trip, or a trip to a fixed end. It has no time windows",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoTripInput, ctx?: ProcedureContext): Promise<GeoTripOutput> =>
        geoTrip(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function solarAtPointProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "solarAtPoint"])
    .input(GeoSolarAtPointInputSchema)
    .output(GeoSolarAtPointOutputSchema)
    .meta({
      description:
        "Give the monthly solar irradiation at a point from PVGIS (kWh/m²): on a horizontal plane, on the optimal plane and on a plane at an angle, with the monthly means and the yearly total",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoSolarAtPointInput, ctx?: ProcedureContext): Promise<GeoSolarAtPointOutput> =>
        geoSolarAtPoint(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function weatherAlertsProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "weatherAlerts"])
    .input(GeoWeatherAlertsInputSchema)
    .output(GeoWeatherAlertsOutputSchema)
    .meta({
      description: "Give the active weather alerts of the US National Weather Service at a point",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoWeatherAlertsInput, ctx?: ProcedureContext): Promise<GeoWeatherAlertsOutput> =>
        geoWeatherAlerts(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function earthquakesProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "earthquakes"])
    .input(GeoEarthquakesInputSchema)
    .output(GeoEarthquakesOutputSchema)
    .meta({
      description: "Give the earthquakes around a point from the U.S. Geological Survey, newest first",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoEarthquakesInput, ctx?: ProcedureContext): Promise<GeoEarthquakesOutput> =>
        geoEarthquakes(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

function archivedAlertsProcedure(fetch: GeoFetch | undefined, pace: Pace | undefined): AnyProcedure {
  return createProcedure()
    .path(["geo", "archivedAlerts"])
    .input(GeoArchivedAlertsInputSchema)
    .output(GeoArchivedAlertsOutputSchema)
    .meta({
      description: "Give the archived public alerts of FEMA IPAWS whose area has a point, newest first",
      output: "json",
      effects: NETWORK_READ,
    })
    .handler(
      async (input: GeoArchivedAlertsInput, ctx?: ProcedureContext): Promise<GeoArchivedAlertsOutput> =>
        geoArchivedAlerts(input, { fetch: fetch ?? globalFetch, pace: pace ?? geoPace(), signal: ctx?.signal })
    )
    .build();
}

export const geoWeatherAlertsProcedure: AnyProcedure = weatherAlertsProcedure(undefined, undefined);

export const geoEarthquakesProcedure: AnyProcedure = earthquakesProcedure(undefined, undefined);

export const geoArchivedAlertsProcedure: AnyProcedure = archivedAlertsProcedure(undefined, undefined);

export const geoGeocodeProcedure: AnyProcedure = geocodeProcedure(undefined, undefined);

export const geoRouteProcedure: AnyProcedure = routeProcedure(undefined, undefined);

export const geoOsmFeaturesProcedure: AnyProcedure = osmFeaturesProcedure(undefined, undefined);

export const geoArcgisFeaturesProcedure: AnyProcedure = arcgisFeaturesProcedure(undefined, undefined);

export const geoOgcFeaturesProcedure: AnyProcedure = ogcFeaturesProcedure(undefined, undefined);

export const geoSoilAtPointProcedure: AnyProcedure = soilAtPointProcedure(undefined, undefined);

export const geoElevationProcedure: AnyProcedure = elevationProcedure(undefined, undefined);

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
 * The default radius of `geo.distanceKm` is 6371.0088 km. This procedure goes at a later MINOR of the client group.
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

export const geoProcedures: AnyProcedure[] = [
  geoGeocodeProcedure,
  geoRouteProcedure,
  geoOsmFeaturesProcedure,
  geoArcgisFeaturesProcedure,
  geoOgcFeaturesProcedure,
  geoSoilAtPointProcedure,
  geoElevationProcedure,
  geoAddressPointProcedure,
  geoSolarAtPointProcedure,
  geoWeatherAlertsProcedure,
  geoEarthquakesProcedure,
  geoArchivedAlertsProcedure,
  geoPlacesProcedure,
  geoTableProcedure,
  geoTripProcedure,
  ...pureProcedures,
];

/**
 * This function gives the procedures of this package with the settings of the host. Without a
 * `fetch` and a `pace`, it gives `geoProcedures`.
 */
export function createGeoProcedures(options: GeoProceduresOptions = {}): AnyProcedure[] {
  if (options.fetch === undefined && options.pace === undefined) return geoProcedures;
  return [
    geocodeProcedure(options.fetch, options.pace),
    routeProcedure(options.fetch, options.pace),
    osmFeaturesProcedure(options.fetch, options.pace),
    arcgisFeaturesProcedure(options.fetch, options.pace),
    ogcFeaturesProcedure(options.fetch, options.pace),
    soilAtPointProcedure(options.fetch, options.pace),
    elevationProcedure(options.fetch, options.pace),
    addressPointProcedure(options.fetch, options.pace),
    solarAtPointProcedure(options.fetch, options.pace),
    weatherAlertsProcedure(options.fetch, options.pace),
    earthquakesProcedure(options.fetch, options.pace),
    archivedAlertsProcedure(options.fetch, options.pace),
    placesProcedure(options.fetch, options.pace),
    tableProcedure(options.fetch, options.pace),
    tripProcedure(options.fetch, options.pace),
    ...pureProcedures,
  ];
}
