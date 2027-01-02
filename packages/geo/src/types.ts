/**
 * Type definitions of the procedures of this package
 */

import type { SoilComponent } from "./soil.js";
import type { ArchivedAlert, Earthquake, WeatherAlert } from "./hazards.js";
import type { CensusMatch } from "./census.js";
import { PVGIS_DATABASES, PVGIS_VERSIONS, pvgisHasDatabase, type PvgisDatabase, type PvgisVersion, type SolarRadiation } from "./solar.js";
import * as z from "zod";
import type { Point } from "./geo.js";
import type { GeoError, GeohashCell, LatLon, NearestOnLine, Position } from "@mark1russell7/geo";

const point = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });

// =============================================================================
// geo.distance Types - Give the great-circle distance between two points
// =============================================================================

/** The input of `geo.distance`: two points. */
export interface GeoDistanceInput {
  from: Point;
  to: Point;
}

/** The output of `geo.distance`: the great-circle distance in kilometres, without rounding. */
export interface GeoDistanceOutput {
  km: number;
}

export const GeoDistanceInputSchema: z.ZodType<GeoDistanceInput> = z.object({
  from: point.describe("The first point (degrees)"),
  to: point.describe("The second point (degrees)"),
});

export const GeoDistanceOutputSchema: z.ZodType<GeoDistanceOutput> = z.object({
  km: z.number().describe("The great-circle distance in kilometres (haversine, Earth radius 6371 km), without rounding"),
});

// =============================================================================
// geo.geohash Types - Give the geohash of a point
// =============================================================================

/** The input of `geo.geohash`: a point and the number of characters. */
export interface GeoGeohashInput {
  point: Point;
  precision: number;
}

/** The output of `geo.geohash`: the geohash and its cell. */
export interface GeoGeohashOutput {
  hash: string;
  cell: GeohashCell;
}

export const GeoGeohashInputSchema: z.ZodType<GeoGeohashInput, { point: Point; precision?: number | undefined }> = z.object({
  point: point.describe("The point (degrees)"),
  precision: z.number().int().min(1).max(12).default(7).describe("The number of characters, from 1 to 12 (default: 7)"),
});

export const GeoGeohashOutputSchema: z.ZodType<GeoGeohashOutput> = z.object({
  hash: z.string().describe("The geohash"),
  cell: z
    .object({
      south: z.number(),
      west: z.number(),
      north: z.number(),
      east: z.number(),
      center: z.object({ lat: z.number(), lon: z.number() }),
    })
    .describe("The cell of the geohash: its edges and its center (degrees)"),
});


// =============================================================================
// geo.parseLatLon, geo.parseGeometry and geo.parseGeoJson Types - examine an unknown value
// =============================================================================

/** The input of the `geo.parse*` procedures: a value of any shape. */
export interface GeoParseInput {
  value?: unknown;
}

/** A `GeoError` of `@mark1russell7/geo` as a record. */
export interface GeoErrorRecord {
  name: string;
  code: GeoError["code"];
  path: string;
  message: string;
}

/** The output of a `geo.parse*` procedure: the typed value, or the reason of the refusal. */
export type GeoParseOutput<T> = { tag: "ok"; value: T } | { tag: "err"; error: GeoErrorRecord };

export const GeoParseInputSchema: z.ZodType<GeoParseInput> = z.object({
  value: z.unknown().describe("The value to examine, for example the result of JSON.parse"),
});

const geoErrorRecord = z
  .object({
    name: z.string().describe("The class of the error"),
    code: z.string().describe("The reason of the refusal"),
    path: z.string().describe("The location of the incorrect value in the input. The root is empty"),
    message: z.string().describe("The text for a person"),
  })
  .describe("The GeoError of the refusal, as a record");

/** The output schema of a parse with a value of the schema. */
const geoParseResult = (value: z.ZodType) =>
  z.discriminatedUnion("tag", [
    z.object({ tag: z.literal("ok"), value }),
    z.object({ tag: z.literal("err"), error: geoErrorRecord }),
  ]);

export const GeoParseLatLonOutputSchema: z.ZodType = geoParseResult(
  z.object({ lat: z.number(), lon: z.number() }).describe("The point, with a normalized longitude"),
);

// A loose object: a GeoJSON object keeps its foreign members
export const GeoParseGeoJsonOutputSchema: z.ZodType = geoParseResult(
  z.looseObject({ type: z.string() }).describe("The input object, with each of its members"),
);

// =============================================================================
// geo.lineReference Types - many queries of one line
// =============================================================================

/** The input of `geo.lineReference`: a line, and the queries of that line. */
export interface GeoLineReferenceInput {
  line: Position[];
  nearestTo: LatLon[];
  pointsAt: { alongMeters: number; offsetMeters?: number | undefined }[];
}

/** The output of `geo.lineReference`: the length of the line and one answer for each query. */
export interface GeoLineReferenceOutput {
  lengthMeters: number;
  nearest: NearestOnLine[];
  points: LatLon[];
}

// The home examines the ranges, as it does for geo.nearestOnLine
const linePoint = z.object({ lat: z.number(), lon: z.number() });

export const GeoLineReferenceInputSchema: z.ZodType<
  GeoLineReferenceInput,
  { line: number[][]; nearestTo?: LatLon[] | undefined; pointsAt?: GeoLineReferenceInput["pointsAt"] | undefined }
> = z.object({
  line: z
    .array(z.array(z.number()).min(2))
    .describe("The positions of the line, two or more: longitude, latitude")
    .transform((line) => line as unknown as Position[]),
  nearestTo: z.array(linePoint).default([]).describe("The points for which to give the nearest point of the line"),
  pointsAt: z
    .array(
      z.object({
        alongMeters: z.number().describe("The distance from the first position"),
        offsetMeters: z.number().optional().describe("The offset to the left. A negative value goes to the right"),
      }),
    )
    .default([])
    .describe("The distances for which to give the point of the line"),
});

export const GeoLineReferenceOutputSchema: z.ZodType<GeoLineReferenceOutput> = z.object({
  lengthMeters: z.number().describe("The length of the line on the plane"),
  nearest: z
    .array(
      z.object({
        point: linePoint,
        meters: z.number(),
        alongMeters: z.number(),
        side: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
      }),
    )
    .describe("The nearest point of the line for each point of nearestTo"),
  points: z.array(linePoint).describe("The point of the line for each distance of pointsAt"),
});

// =============================================================================
// geo.osmFeatures, geo.arcgisFeatures and geo.ogcFeatures Types - the map data of a box
// =============================================================================

/** A box on the map, in degrees. When `west` is more than `east`, the box crosses the antimeridian. */
export interface GeoBox {
  west: number;
  south: number;
  east: number;
  north: number;
}

const lon = z.number().min(-180).max(180);
const lat = z.number().min(-90).max(90);
const box: z.ZodType<GeoBox> = z
  .object({ west: lon, south: lat, east: lon, north: lat })
  .refine((value) => value.south <= value.north, "The south of the box is north of its north")
  .describe("The box (degrees). When west is more than east, the box crosses the antimeridian");
const userAgent = z
  .string()
  .min(3)
  .max(300)
  .regex(/^[\x20-\x7e]+$/, "The User-Agent has a character that is not printable ASCII")
  .describe("The User-Agent that names your application and a contact. The policies of the public servers require it");
const noControl = /^[^\u0000-\u001f\u007f]+$/;

/** A feature in the output: GeoJSON (RFC 7946), in WGS84 longitude and latitude. */
export interface GeoFeatureOutput {
  type: "Feature";
  id?: string | number | undefined;
  geometry?: unknown;
  properties: Readonly<Record<string, unknown>> | null;
}

/** A collection of features in the output. */
export interface GeoFeatureCollectionOutput {
  type: "FeatureCollection";
  features: readonly GeoFeatureOutput[];
}

const featureCollection: z.ZodType<GeoFeatureCollectionOutput> = z
  .object({
    type: z.literal("FeatureCollection"),
    features: z.array(
      z.object({
        type: z.literal("Feature"),
        id: z.union([z.string(), z.number()]).optional(),
        geometry: z.unknown().describe("A GeoJSON geometry, or null"),
        properties: z.record(z.string(), z.unknown()).nullable(),
      })
    ),
  })
  .describe("The features as a GeoJSON feature collection (RFC 7946)");

/** The input of `geo.osmFeatures`: a box, the selectors of the elements, and the server. */
export interface GeoOsmFeaturesInput {
  bbox: GeoBox;
  selectors: { key: string; values?: string[] | undefined; kinds?: ("node" | "way" | "relation")[] | undefined }[];
  userAgent: string;
  baseUrl?: string | undefined;
  timeoutSeconds?: number | undefined;
}

/** The selectors of OpenStreetMap elements of `geo.osmFeatures` and `geo.places`. */
const osmSelectors = z
  .array(
    z.object({
      key: z.string().min(1).max(100).regex(noControl).describe("A tag key, for example amenity"),
      values: z.array(z.string().min(1).max(255).regex(noControl)).min(1).max(50).optional().describe("The values of the key (default: each value)"),
      kinds: z.array(z.enum(["node", "way", "relation"])).min(1).optional().describe("The kinds of elements (default: each kind)"),
    })
  )
  .min(1)
  .max(20)
  .describe("The selectors. An element that one selector selects is in the output");

export const GeoOsmFeaturesInputSchema: z.ZodType<GeoOsmFeaturesInput> = z.object({
  bbox: box,
  selectors: osmSelectors,
  userAgent,
  baseUrl: z.url().optional().describe("Another Overpass server (default: the main public server)"),
  timeoutSeconds: z.number().int().min(1).max(180).optional().describe("The time limit of the query on the server, in seconds (default: 60)"),
});

/** The output of `geo.osmFeatures`: the features, the elements with no feature, and the facts of the data. */
export interface GeoOsmFeaturesOutput {
  collection: GeoFeatureCollectionOutput;
  skipped: readonly { id: string; reason: string }[];
  dataAt?: string | undefined;
  attribution: string;
}

export const GeoOsmFeaturesOutputSchema: z.ZodType<GeoOsmFeaturesOutput> = z.object({
  collection: featureCollection,
  skipped: z.array(z.object({ id: z.string(), reason: z.string() })).describe("The elements with no feature or with an incomplete feature, and the reason"),
  dataAt: z.string().optional().describe("The time of the OpenStreetMap data of the server"),
  attribution: z.string().describe("The copyright text of the data. A map of the data shows it"),
});

/** The input of `geo.arcgisFeatures`: a layer, a box, a condition, the fields and the limits. */
export interface GeoArcgisFeaturesInput {
  layerUrl: string;
  bbox: GeoBox;
  where?: string | undefined;
  outFields?: string[] | undefined;
  returnGeometry?: boolean | undefined;
  maxAllowableOffset?: number | undefined;
  userAgent: string;
  pageSize?: number | undefined;
  maxFeatures?: number | undefined;
  timeoutMs?: number | undefined;
}

export const GeoArcgisFeaturesInputSchema: z.ZodType<GeoArcgisFeaturesInput> = z.object({
  layerUrl: z.url().describe("The URL of the layer, for example https://host/arcgis/rest/services/Name/FeatureServer/0"),
  bbox: box,
  where: z.string().min(1).max(2000).regex(noControl).optional().describe("The SQL condition of the query (default: 1=1, each feature)"),
  outFields: z.array(z.string().min(1).max(100).regex(/^[A-Za-z0-9_.]+$/)).max(100).optional().describe("The fields of each feature (default: each field)"),
  returnGeometry: z.boolean().optional().describe("False for features with no geometry, a smaller answer (default: true)"),
  maxAllowableOffset: z.number().positive().max(1).optional().describe("The largest distance in degrees between a geometry and its simplified form (default: no simplification)"),
  userAgent,
  pageSize: z.number().int().min(1).max(2000).optional().describe("The largest number of features of one request (default: 1000)"),
  maxFeatures: z.number().int().min(1).max(100_000).optional().describe("The largest number of features of the output (default: 10000)"),
  timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of one request, in milliseconds (default: 30000)"),
});

/** The output of `geo.arcgisFeatures`: the features, the number of requests, and if the limit stopped the pages. */
export interface GeoArcgisFeaturesOutput {
  collection: GeoFeatureCollectionOutput;
  requests: number;
  truncated: boolean;
  skipped?: { id: string; reason: string }[] | undefined;
}

/** The features with a geometry that is not valid. The other features of the page are in the collection. */
const skippedFeatures = z
  .array(z.object({ id: z.string(), reason: z.string() }))
  .optional()
  .describe("The features with a geometry that is not valid, and the reason. They are not in the collection. Absent when there is none");

export const GeoArcgisFeaturesOutputSchema: z.ZodType<GeoArcgisFeaturesOutput> = z.object({
  collection: featureCollection,
  requests: z.number().int().describe("The number of requests to the layer"),
  truncated: z.boolean().describe("True when the layer has more features than maxFeatures, or when it stopped the pages"),
  skipped: skippedFeatures,
});

/** The input of `geo.ogcFeatures`: the items of a collection, a box, the filters, the properties and the limits. */
export interface GeoOgcFeaturesInput {
  itemsUrl: string;
  bbox: GeoBox;
  params?: Record<string, string> | undefined;
  filter?: string | undefined;
  filterLang?: "cql2-text" | "cql2-json" | undefined;
  datetime?: string | undefined;
  properties?: string[] | undefined;
  userAgent: string;
  pageSize?: number | undefined;
  maxFeatures?: number | undefined;
  timeoutMs?: number | undefined;
}

const ogcName = /^[A-Za-z0-9_.:-]+$/;

export const GeoOgcFeaturesInputSchema: z.ZodType<GeoOgcFeaturesInput> = z.object({
  itemsUrl: z.url().describe("The URL of the items of a collection, for example https://host/ogcapi/collections/streams/items"),
  bbox: box,
  params: z
    .record(z.string().min(1).max(100).regex(ogcName), z.string().max(500).regex(noControl))
    .refine((value) => Object.keys(value).length <= 30, "The params have more than 30 parameters")
    .optional()
    .describe("The other query parameters, for example a filter on a property: { site_type: \"spring\" }"),
  filter: z.string().min(1).max(2000).regex(noControl).optional().describe("A CQL2 filter (OGC API Features Part 3). The server must support it"),
  filterLang: z.enum(["cql2-text", "cql2-json"]).optional().describe("The language of the filter (default: cql2-text)"),
  datetime: z.string().min(1).max(100).regex(noControl).optional().describe("The time or the interval of the query, for example 2024-01-01T00:00:00Z/.."),
  properties: z.array(z.string().min(1).max(100).regex(ogcName)).max(100).optional().describe("The properties of each feature (default: each property)"),
  userAgent,
  pageSize: z.number().int().min(1).max(10_000).optional().describe("The largest number of features of one request (default: 1000). The server can give fewer"),
  maxFeatures: z.number().int().min(1).max(100_000).optional().describe("The largest number of features of the output (default: 10000)"),
  timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of one request, in milliseconds (default: 30000)"),
});

/** The output of `geo.ogcFeatures`: the features, the number of requests, and if the limit stopped the pages. */
export interface GeoOgcFeaturesOutput {
  collection: GeoFeatureCollectionOutput;
  requests: number;
  truncated: boolean;
  skipped?: { id: string; reason: string }[] | undefined;
}

export const GeoOgcFeaturesOutputSchema: z.ZodType<GeoOgcFeaturesOutput> = z.object({
  collection: featureCollection,
  requests: z.number().int().describe("The number of requests to the server"),
  truncated: z.boolean().describe("True when the collection has more features than maxFeatures, or when the pages do not end"),
  skipped: skippedFeatures,
});

/** The input of `geo.soilAtPoint`: a point, and the User-Agent of the request. */
export interface GeoSoilAtPointInput {
  lat: number;
  lon: number;
  userAgent: string;
  timeoutMs?: number | undefined;
}

export const GeoSoilAtPointInputSchema: z.ZodType<GeoSoilAtPointInput> = z.object({
  lat: z.number().min(-90).max(90).describe("The latitude of the point, in degrees (WGS84)"),
  lon: z.number().min(-180).max(180).describe("The longitude of the point, in degrees (WGS84)"),
  userAgent,
  timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of the request, in milliseconds (default: 30000)"),
});

/** The output of `geo.soilAtPoint`: the major components of the map unit at the point, and the citation of the data. */
export interface GeoSoilAtPointOutput {
  components: SoilComponent[];
  attribution: string;
}

const nullableNumber = z.number().nullable();

export const GeoSoilAtPointOutputSchema: z.ZodType<GeoSoilAtPointOutput> = z.object({
  components: z
    .array(
      z.object({
        mukey: z.string().describe("The key of the map unit"),
        mapUnit: z.string().describe("The name of the map unit"),
        component: z.string().describe("The name of the component"),
        percent: nullableNumber.describe("The percent of the map unit that the component covers"),
        septic: z.enum(["Not limited", "Somewhat limited", "Very limited"]).nullable().describe("The rating class for septic tank absorption fields"),
        septicValue: nullableNumber.describe("The septic rating from 0 (no limit) to 1 (the most limit)"),
        slope: z.object({ low: nullableNumber, representative: nullableNumber, high: nullableNumber }).describe("The slope of the component, in percent"),
        drainage: z.string().nullable().describe("The drainage class, for example Somewhat poorly drained"),
        hydric: z.string().nullable().describe("The hydric rating: Yes, No or Unranked"),
      })
    )
    .describe("The major components of the map unit at the point, the largest first. An empty list: the survey has no map unit at the point"),
  attribution: z.string().describe("The citation of the soil data (SSURGO, public domain)"),
});

/** The input of `geo.elevation`: the points, and the User-Agent of the request. */
export interface GeoElevationInput {
  points: { lat: number; lon: number }[];
  interpolation?: "nearest" | "bilinear" | undefined;
  userAgent: string;
  timeoutMs?: number | undefined;
}

export const GeoElevationInputSchema: z.ZodType<GeoElevationInput> = z.object({
  points: z
    .array(z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) }))
    .min(1)
    .max(1000)
    .describe("The points, in degrees (WGS84). Each 100 points are one request"),
  interpolation: z.enum(["nearest", "bilinear"]).optional().describe("The way to give a value between the cells of the image (default: bilinear)"),
  userAgent,
  timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of one request, in milliseconds (default: 30000)"),
});

/** The output of `geo.elevation`: the elevation of each point, in the order of the input, and the citation of the data. */
export interface GeoElevationOutput {
  points: { lat: number; lon: number; meters: number | null; resolution: number | null; noSample?: true | undefined }[];
  attribution: string;
}

export const GeoElevationOutputSchema: z.ZodType<GeoElevationOutput> = z.object({
  points: z
    .array(
      z.object({
        lat: z.number(),
        lon: z.number(),
        meters: nullableNumber.describe("The elevation in metres above the vertical datum NAVD88, or null when the service has no data at the point"),
        resolution: nullableNumber.describe("The size of a cell of the image that gave the value, in the units of the service, or null"),
        noSample: z.literal(true).optional().describe("True when the answer of the service has no sample for the point: the elevation is not known, so ask again. Absent for the other points"),
      })
    )
    .describe("The elevation of each point, in the order of the input"),
  attribution: z.string().describe("The citation of the elevation data (USGS 3DEP, public domain)"),
});

/** The input of `geo.addressPoint`: a street address of the United States in parts, and the User-Agent of the request. */
export interface GeoAddressPointInput {
  street: string;
  city?: string | undefined;
  state?: string | undefined;
  zip?: string | undefined;
  userAgent: string;
  timeoutMs?: number | undefined;
}

const addressPart = (what: string) => z.string().trim().min(1).max(200).optional().describe(what);

export const GeoAddressPointInputSchema: z.ZodType<GeoAddressPointInput> = z
  .object({
    street: z.string().trim().min(1).max(200).describe("The house number and the street name, for example 12 Main St"),
    city: addressPart("The city or the town"),
    state: addressPart("The state, as a code (for example VT) or as a name"),
    zip: z.string().regex(/^\d{5}(-\d{4})?$/).optional().describe("The ZIP code"),
    userAgent,
    timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of the request, in milliseconds (default: 30000)"),
  })
  .refine((input) => input.city !== undefined || input.zip !== undefined, { message: "Give the city or the ZIP code of the address", path: ["city"] });

/** The output of `geo.addressPoint`: the matches of the geocoder (an empty list: no match), and the citation of the data. */
export interface GeoAddressPointOutput {
  matches: CensusMatch[];
  attribution: string;
}

export const GeoAddressPointOutputSchema: z.ZodType<GeoAddressPointOutput> = z.object({
  matches: z
    .array(
      z.object({
        lat: z.number().describe("The latitude of the point on the address range, in degrees"),
        lon: z.number().describe("The longitude of the point on the address range, in degrees"),
        matchedAddress: z.string().describe("The address that the geocoder matched"),
        side: z.enum(["L", "R"]).nullable().describe("The side of the street line that holds the number"),
        tigerLineId: z.string().nullable().describe("The id of the TIGER/Line edge of the address range"),
      })
    )
    .describe("The matches of the geocoder. The point is on the street line, not in the lot. An empty list: no address range holds the address"),
  attribution: z.string().describe("The citation of the data of the Census Geocoder"),
});

/** The input of `geo.solarAtPoint`: a point, the options of PVGIS, and the User-Agent of the request. */
export interface GeoSolarAtPointInput {
  lat: number;
  lon: number;
  version?: PvgisVersion | undefined;
  database?: PvgisDatabase | undefined;
  angle?: number | undefined;
  userAgent: string;
  timeoutMs?: number | undefined;
}

export const GeoSolarAtPointInputSchema: z.ZodType<GeoSolarAtPointInput> = z
  .object({
    lat: z.number().min(-90).max(90).describe("The latitude of the point, in degrees (WGS84)"),
    lon: z.number().min(-180).max(180).describe("The longitude of the point, in degrees (WGS84)"),
    version: z.enum(PVGIS_VERSIONS).optional().describe("The version of the PVGIS API (default: 5.2). Only 5.2 has PVGIS-NSRDB"),
    database: z
      .enum(PVGIS_DATABASES)
      .optional()
      .describe("The radiation database (default: PVGIS-NSRDB, the Americas from 60°N to 20°S). PVGIS-SARAH3 needs version 5.3"),
    angle: z
      .number()
      .min(0)
      .max(90)
      .optional()
      .describe("The slope of a plane in degrees, from 0 (horizontal) to 90 (vertical). The plane faces south (azimuth 0). The output then has its irradiation"),
    userAgent,
    timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of the request, in milliseconds (default: 30000)"),
  })
  .refine((input) => pvgisHasDatabase(input.version ?? "5.2", input.database ?? "PVGIS-NSRDB"), {
    message: "This version of the PVGIS API has no such database: PVGIS-NSRDB needs version 5.2, and PVGIS-SARAH3 needs version 5.3",
    path: ["database"],
  });

// =============================================================================
// geo.places Types - the places of a kind or a brand near a point
// =============================================================================

/** The input of `geo.places`: the center, the radius, the selectors, the limit and the server. */
export interface GeoPlacesInput {
  center: Point;
  radiusKm: number;
  selectors: { key: string; values?: string[] | undefined; kinds?: ("node" | "way" | "relation")[] | undefined }[];
  limit?: number | undefined;
  userAgent: string;
  baseUrl?: string | undefined;
  timeoutSeconds?: number | undefined;
}

export const GeoPlacesInputSchema: z.ZodType<GeoPlacesInput> = z.object({
  center: point.describe("The center of the search (degrees)"),
  radiusKm: z.number().positive().max(50).describe("The radius of the search, in kilometres, at most 50"),
  selectors: osmSelectors.describe(
    "The selectors, for example [{ key: \"brand\", values: [\"Pandora\"] }] or [{ key: \"shop\", values: [\"cosmetics\", \"perfumery\"] }]. A place that one selector selects is in the output"
  ),
  limit: z.number().int().min(1).max(500).optional().describe("The largest number of places, nearest first (default: 50)"),
  userAgent,
  baseUrl: z.url().optional().describe("Another Overpass server (default: the main public server)"),
  timeoutSeconds: z.number().int().min(1).max(180).optional().describe("The time limit of the query on the server, in seconds (default: 60)"),
});

/** A place in the output of `geo.places`. */
export interface GeoPlaceOutput {
  id: string;
  name?: string | undefined;
  brand?: string | undefined;
  kind?: string | undefined;
  point: Point;
  km: number;
  address: { housenumber?: string | undefined; street?: string | undefined; city?: string | undefined; state?: string | undefined; postcode?: string | undefined; text: string };
  openingHours?: string | undefined;
  phone?: string | undefined;
  website?: string | undefined;
  tags: Record<string, string>;
}

/** The output of `geo.places`: the places nearest first, the elements with no place, and the facts of the data. */
export interface GeoPlacesOutput {
  places: GeoPlaceOutput[];
  skipped: { id: string; reason: string }[];
  truncated: boolean;
  dataAt?: string | undefined;
  attribution: string;
}

export const GeoPlacesOutputSchema: z.ZodType<GeoPlacesOutput> = z.object({
  places: z
    .array(
      z.object({
        id: z.string().describe("The OpenStreetMap id, for example node/123 or way/456"),
        name: z.string().optional(),
        brand: z.string().optional(),
        kind: z.string().optional().describe("The kind of the place as key=value, for example shop=cosmetics"),
        point: point.describe("A point of the place: the node, or the center of the box of a building or an area"),
        km: z.number().describe("The distance from the center of the search, in kilometres: 0 when the center is in the area of the place"),
        address: z
          .object({
            housenumber: z.string().optional(),
            street: z.string().optional(),
            city: z.string().optional(),
            state: z.string().optional(),
            postcode: z.string().optional(),
            text: z.string().describe("The parts in one line, or an empty text"),
          })
          .describe("The address from the addr:* tags"),
        openingHours: z.string().optional().describe("The opening_hours tag as the map has it, not parsed"),
        phone: z.string().optional(),
        website: z.string().optional(),
        tags: z.record(z.string(), z.string()).describe("Each tag of the element"),
      })
    )
    .describe("The places within the radius, nearest first"),
  skipped: z.array(z.object({ id: z.string(), reason: z.string() })).describe("The elements with no place, and the reason"),
  truncated: z.boolean().describe("True when more places were in the radius than the limit"),
  dataAt: z.string().optional().describe("The time of the OpenStreetMap data of the server"),
  attribution: z.string().describe("The copyright text of the data. A map or a list of the places shows it"),
});

// =============================================================================
// geo.table and geo.trip Types - the drive-time matrix and the trip of OSRM
// =============================================================================

/** The common input of `geo.table` and `geo.trip`: the points, the server and the User-Agent. */
export interface GeoOsrmInput {
  points: Point[];
  userAgent: string;
  baseUrl?: string | undefined;
  profile?: "driving" | "walking" | "cycling" | undefined;
  timeoutMs?: number | undefined;
}

const osrmInput = {
  points: z.array(point).min(2).max(100).describe("The points (degrees), from 2 to 100. The public server can have a smaller limit"),
  userAgent,
  baseUrl: z.url().optional().describe("Another OSRM server (default: the public demonstration server, with a fair-use limit)"),
  profile: z.enum(["driving", "walking", "cycling"]).optional().describe("The profile (default: driving). The public demonstration server serves only driving"),
  timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of the request, in milliseconds (default: 30000)"),
};

/** The input of `geo.table`: the points. */
export type GeoTableInput = GeoOsrmInput;

export const GeoTableInputSchema: z.ZodType<GeoTableInput> = z.object(osrmInput);

/** A point of the input after OSRM moved it onto the nearest road. */
export interface GeoSnapOutput {
  point: Point;
  meters: number;
  road: string;
}

const snapped = z
  .array(
    z.object({
      point: point.describe("The point on the road"),
      meters: z.number().describe("The distance from the input point to the point on the road, in metres"),
      road: z.string().describe("The name of the road, or an empty string"),
    })
  )
  .describe("The points on the road, in the order of the input. A large distance tells that an input point is far from each road");

/** The output of `geo.table`: the matrices of time and distance, and the points on the road. */
export interface GeoTableOutput {
  seconds: (number | null)[][];
  meters: (number | null)[][];
  snapped: GeoSnapOutput[];
  attribution: string;
}

const matrix = (what: string) => z.array(z.array(z.number().nullable())).describe(what);

export const GeoTableOutputSchema: z.ZodType<GeoTableOutput> = z.object({
  seconds: matrix("The drive times in seconds: row i is the drive from point i, column j the drive to point j. null: no route"),
  meters: matrix("The drive distances in metres: row i is the drive from point i, column j the drive to point j. null: no route"),
  snapped,
  attribution: z.string().describe("The copyright text of the road data. A map or a list of the results shows it"),
});

/** The input of `geo.trip`: the points, with the first point as the start, and the ends of the trip. */
export interface GeoTripInput extends GeoOsrmInput {
  roundtrip?: boolean | undefined;
  fixedEnd?: boolean | undefined;
}

export const GeoTripInputSchema: z.ZodType<GeoTripInput> = z
  .object({
    ...osrmInput,
    roundtrip: z.boolean().optional().describe("True: the trip ends at its start, the first point (default: true)"),
    fixedEnd: z.boolean().optional().describe("True: the trip ends at the last point. Give it with roundtrip false (default: false)"),
  })
  .refine((input) => (input.roundtrip ?? true) !== (input.fixedEnd ?? false), {
    message: "A trip ends at its start (roundtrip) or at the last point (roundtrip false and fixedEnd true): OSRM supports no other ends",
    path: ["fixedEnd"],
  });

/** The output of `geo.trip`: the order of the points, the legs, the totals and the points on the road. */
export interface GeoTripOutput {
  order: number[];
  legs: { from: number; to: number; seconds: number; meters: number }[];
  seconds: number;
  meters: number;
  snapped: GeoSnapOutput[];
  attribution: string;
}

export const GeoTripOutputSchema: z.ZodType<GeoTripOutput> = z.object({
  order: z.array(z.number().int()).describe("The indexes of the input points in the order of the trip, from the start. A round trip does not repeat the start"),
  legs: z
    .array(z.object({ from: z.number().int(), to: z.number().int(), seconds: z.number(), meters: z.number() }))
    .describe("The legs in the order of the trip: the indexes of the two points in the input, the drive time in seconds and the distance in metres"),
  seconds: z.number().describe("The drive time of the full trip, in seconds"),
  meters: z.number().describe("The drive distance of the full trip, in metres"),
  snapped,
  attribution: z.string().describe("The copyright text of the road data. A map or a list of the results shows it"),
});

/** The output of `geo.solarAtPoint`: the monthly radiation at the point, and the citation of the data. */
export interface GeoSolarAtPointOutput extends SolarRadiation {
  attribution: string;
}

const kwh = z.number().describe("The irradiation in kWh/m²");
const planeKwh = z.number().nullable().describe("The irradiation on the plane at the angle of the input in kWh/m², or null with no angle");

export const GeoSolarAtPointOutputSchema: z.ZodType<GeoSolarAtPointOutput> = z.object({
  database: z.string().describe("The radiation database of the answer, for example PVGIS-NSRDB"),
  years: z.object({ first: z.number().int(), last: z.number().int() }).describe("The first and the last year of the rows"),
  optimalAngle: z.number().nullable().describe("The optimal slope of PVGIS in degrees, or null"),
  planeAngle: z.number().nullable().describe("The slope of the plane of the input in degrees, or null with no angle"),
  rows: z
    .array(z.object({ year: z.number().int(), month: z.number().int().min(1).max(12), horizontal: kwh, optimal: kwh, plane: planeKwh }))
    .describe("One row for each month of each year: the irradiation on a horizontal plane, on the optimal plane and on the plane of the input"),
  means: z
    .array(z.object({ month: z.number().int().min(1).max(12), horizontal: kwh, optimal: kwh, plane: planeKwh }))
    .describe("The mean of each month over the years, from January to December, rounded to 0.01"),
  yearly: z.object({ horizontal: kwh, optimal: kwh, plane: planeKwh }).describe("The sum of the 12 monthly means, rounded to 0.01"),
  attribution: z.string().describe("The citation of the PVGIS data (CC BY 4.0) and the changes of this package"),
});

// =============================================================================
// geo.weatherAlerts, geo.earthquakes and geo.archivedAlerts Types - Give the hazards at a point
// =============================================================================

/** The input of `geo.weatherAlerts`: a point. */
export interface GeoWeatherAlertsInput {
  lat: number;
  lon: number;
  userAgent: string;
  timeoutMs?: number | undefined;
}

/** The output of `geo.weatherAlerts`: the active alerts at the point. */
export interface GeoWeatherAlertsOutput {
  alerts: WeatherAlert[];
  updated?: string | undefined;
  attribution: string;
}

const latitude = z.number().min(-90).max(90).describe("The latitude of the point, in degrees (WGS84)");
const longitude = z.number().min(-180).max(180).describe("The longitude of the point, in degrees (WGS84)");
const feedTimeout = z.number().int().positive().max(120_000).optional().describe("The time limit of the request, in milliseconds (default: 20000)");

export const GeoWeatherAlertsInputSchema: z.ZodType<GeoWeatherAlertsInput> = z.object({
  lat: latitude,
  lon: longitude,
  userAgent,
  timeoutMs: feedTimeout,
});

const optionalText = z.string().optional();

export const GeoWeatherAlertsOutputSchema: z.ZodType<GeoWeatherAlertsOutput> = z.object({
  alerts: z
    .array(
      z.object({
        id: z.string(),
        event: z.string().describe("The kind of event, for example Tornado Warning"),
        severity: z.string().describe("Extreme, Severe, Moderate, Minor or Unknown"),
        urgency: z.string(),
        certainty: z.string(),
        area: z.string(),
        status: optionalText.describe("Actual, or a kind of test or exercise"),
        messageType: optionalText,
        headline: optionalText,
        description: optionalText,
        instruction: optionalText,
        sent: optionalText,
        effective: optionalText,
        onset: optionalText,
        expires: optionalText,
        ends: optionalText,
        sender: optionalText,
      }),
    )
    .describe("The active alerts, in the sequence of the service"),
  updated: optionalText.describe("The time of the last change of the list"),
  attribution: z.string(),
});

/** The input of `geo.archivedAlerts`: a point, a time window and the kind of the messages. */
export interface GeoArchivedAlertsInput {
  lat: number;
  lon: number;
  since?: string | undefined;
  until?: string | undefined;
  status?: "Actual" | "Exercise" | "System" | undefined;
  limit?: number | undefined;
  userAgent: string;
  timeoutMs?: number | undefined;
}

/** The output of `geo.archivedAlerts`: the messages, newest first. */
export interface GeoArchivedAlertsOutput {
  alerts: ArchivedAlert[];
  /** True when the answer has as many messages as the limit. The archive can have more. */
  limitReached: boolean;
  attribution: string;
}

export const GeoArchivedAlertsInputSchema: z.ZodType<GeoArchivedAlertsInput> = z.object({
  lat: latitude,
  lon: longitude,
  since: z.iso.datetime({ offset: true }).optional().describe("The start of the time window, ISO 8601 (default: 30 days before its end)"),
  until: z.iso.datetime({ offset: true }).optional().describe("The end of the time window, ISO 8601 (default: now). The archive gets a message 24 hours after its sent time"),
  status: z.enum(["Actual", "Exercise", "System"]).optional().describe("The kind of the messages (default: Actual)"),
  limit: z.number().int().min(1).max(1000).optional().describe("The most messages (default: 50)"),
  userAgent,
  timeoutMs: z.number().int().positive().max(120_000).optional().describe("The time limit of the request, in milliseconds (default: 60000)"),
});

export const GeoArchivedAlertsOutputSchema: z.ZodType<GeoArchivedAlertsOutput> = z.object({
  alerts: z
    .array(
      z.object({
        id: z.string().describe("The id of the row in the archive"),
        identifier: z.string().describe("The identifier of the CAP message"),
        sender: z.string(),
        sent: z.string().describe("The time of the message, in UTC"),
        status: z.string().describe("Actual, Exercise or System"),
        messageType: z.string().describe("Alert, Update, Cancel or Ack"),
        infos: z
          .array(
            z.object({
              event: z.string().describe("The kind of event, for example Flash Flood Warning"),
              severity: z.string().describe("Extreme, Severe, Moderate, Minor or Unknown"),
              urgency: z.string(),
              certainty: z.string(),
              areas: z.array(z.string()).describe("The description of each area"),
              language: optionalText,
              headline: optionalText,
              description: optionalText,
              instruction: optionalText,
              effective: optionalText,
              onset: optionalText,
              expires: optionalText,
              senderName: optionalText,
            }),
          )
          .describe("The text of the message, one block for each language or event"),
      }),
    )
    .describe("The messages, newest first"),
  limitReached: z.boolean().describe("True when the answer has as many messages as the limit"),
  attribution: z.string(),
});

/** The input of `geo.earthquakes`: a point, a radius and the filters. */
export interface GeoEarthquakesInput {
  lat: number;
  lon: number;
  radiusKm?: number | undefined;
  minMagnitude?: number | undefined;
  since?: string | undefined;
  limit?: number | undefined;
  userAgent: string;
  timeoutMs?: number | undefined;
}

/** The output of `geo.earthquakes`: the earthquakes, newest first. */
export interface GeoEarthquakesOutput {
  earthquakes: Earthquake[];
  /** True when the answer has as many events as the limit. The catalog can have more. */
  limitReached: boolean;
  attribution: string;
}

export const GeoEarthquakesInputSchema: z.ZodType<GeoEarthquakesInput> = z.object({
  lat: latitude,
  lon: longitude,
  radiusKm: z.number().positive().max(20001.6).optional().describe("The radius around the point, in kilometres (default: 500)"),
  minMagnitude: z.number().min(-1).max(10).optional().describe("The least magnitude (default: 2.5)"),
  since: z.iso.datetime({ offset: true }).optional().describe("The start of the time window, ISO 8601 (default: 30 days ago)"),
  limit: z.number().int().min(1).max(1000).optional().describe("The most events (default: 50)"),
  userAgent,
  timeoutMs: feedTimeout,
});

export const GeoEarthquakesOutputSchema: z.ZodType<GeoEarthquakesOutput> = z.object({
  earthquakes: z
    .array(
      z.object({
        id: z.string(),
        magnitude: z.number().nullable(),
        time: z.number().describe("Milliseconds since the epoch"),
        lat: z.number(),
        lon: z.number(),
        depthKm: z.number().nullable(),
        tsunami: z.boolean().describe("True when the USGS marks the event for a tsunami message"),
        place: optionalText,
        type: optionalText,
        status: optionalText,
        alert: optionalText,
        url: optionalText,
      }),
    )
    .describe("The earthquakes, newest first"),
  limitReached: z.boolean().describe("True when the answer has as many events as the limit"),
  attribution: z.string(),
});
