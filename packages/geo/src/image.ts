/**
 * The values of an ArcGIS image service at points, for example the elevation of the USGS 3D Elevation Program (3DEP).
 * The operation is `getSamples` of an `ImageServer`. The request builder and the extractor are pure functions.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { isRecord } from "@mark1russell7/optional/read";
import type { Exchange } from "polite-crawler/api";
import { MAX_URL_LENGTH } from "./features.js";
import { arcgisErrorText, checkPoint, numberIn } from "./service.js";

/** The image service of the USGS 3DEP elevation: the best elevation at each point, in meters above the vertical datum NAVD88. */
export const ELEVATION_URL = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer";

/** The citation of the 3DEP elevation. The data is a work of the US government, in the public domain. */
export const ELEVATION_ATTRIBUTION = "U.S. Geological Survey, 3D Elevation Program (3DEP).";

/** The ways that an image service gives a value between the cells of the image. */
export type ImageInterpolation = "nearest" | "bilinear";

const INTERPOLATIONS: Readonly<Record<ImageInterpolation, string>> = { nearest: "RSP_NearestNeighbor", bilinear: "RSP_BilinearInterpolation" };

/** One point of a sample request: a longitude and a latitude in WGS84. */
export interface ImagePoint {
  readonly lon: number;
  readonly lat: number;
}

/** The value of an image service at one point of the request. */
export interface ImageSample {
  readonly lon: number;
  readonly lat: number;
  /** This value is the value of the image at the point, or null when the image has no data there. */
  readonly value: number | null;
  /** This value is the size of a cell of the image that gave the value, in the units of the service, or null. */
  readonly resolution: number | null;
}

/** These options change `imageSamplesExchange`. */
export interface ImageSamplesOptions {
  /** This value is the URL of the image service. The default is `ELEVATION_URL`. */
  readonly serviceUrl?: string;
  /** This value is the way to give a value between the cells. The default is `bilinear`. */
  readonly interpolation?: ImageInterpolation;
  /**
   * This value is the way to send the points. The default is `GET`: the points are in the URL, up to `MAX_URL_LENGTH`.
   * `POST` sends the same parameters in a form body, so the URL has no points. Some servers refuse a long URL.
   * With `POST`, one request to such a server can hold more points. The POST only reads: give `readOnlyPost` to `geoSend`.
   */
  readonly method?: "GET" | "POST";
}

/** This function tells if a URL is the URL of an ArcGIS image service: a path that ends with `ImageServer`. */
export function isArcgisImageUrl(url: string): boolean {
  if (!URL.canParse(url)) return false;
  const parsed = new URL(url);
  return (parsed.protocol === "https:" || parsed.protocol === "http:") && parsed.search === "" && parsed.hash === "" && /\/ImageServer\/?$/.test(parsed.pathname);
}

/**
 * This function gives the exchange of the values of an image service at points: a GET, or a POST with the option `method`.
 * Each point goes into the request only as two numbers with 6 decimals. The answer gives one value for each point.
 *
 * @throws RangeError when there is no point, or when a point is not on the map.
 * @throws RangeError when the URL is not the URL of an image service.
 * @throws RangeError when the exchange is a GET and its URL is longer than `MAX_URL_LENGTH`.
 */
export function imageSamplesExchange(points: readonly ImagePoint[], userAgent: string, options: ImageSamplesOptions = {}): Exchange {
  const serviceUrl = options.serviceUrl ?? ELEVATION_URL;
  if (!isArcgisImageUrl(serviceUrl)) throw new RangeError("The URL is not the URL of an ArcGIS image service (…/ImageServer)");
  if (points.length === 0) throw new RangeError("Give one point or more");
  for (const [index, { lon, lat }] of points.entries()) checkPoint(lat, lon, `Point ${index}`);
  const url = new URL(serviceUrl);
  url.pathname = `${withoutEndSlash(url.pathname)}/getSamples`;
  const coordinates = points.map(({ lon, lat }) => `[${lon.toFixed(6)},${lat.toFixed(6)}]`).join(",");
  const params: Record<string, string> = {
    geometry: `{"points":[${coordinates}],"spatialReference":{"wkid":4326}}`,
    geometryType: "esriGeometryMultipoint",
    returnFirstValueOnly: "true",
    interpolation: INTERPOLATIONS[options.interpolation ?? "bilinear"],
    f: "json",
  };
  if (options.method === "POST") {
    return {
      method: "POST",
      url: url.toString(),
      headers: { accept: "application/json", "content-type": "application/x-www-form-urlencoded", "user-agent": userAgent },
      body: new URLSearchParams(params).toString(),
    };
  }
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const text = url.toString();
  if (text.length > MAX_URL_LENGTH) throw new RangeError(`The points make a URL of ${text.length} characters, more than ${MAX_URL_LENGTH}: send fewer points in each request`);
  return { method: "GET", url: text, headers: { accept: "application/json", "user-agent": userAgent }, body: null };
}

/**
 * This function gives the number in a field, or null when the field is empty or `NoData`.
 *
 * @throws Error when the field has a different value, for example the list of an image with many bands.
 */
function sampleNumber(field: unknown, name: string): number | null {
  const value = numberIn(field);
  if (value !== undefined) return value;
  const empty = field === undefined || field === null || (typeof field === "string" && /^\s*(?:nodata|nan)?\s*$/i.test(field)) || Number.isNaN(field);
  if (!empty) throw new Error(`The answer of the image service has a ${name} that is not one number: ${String(JSON.stringify(field)).slice(0, 100)}`);
  return null;
}

/**
 * This function gives the value of the image at each point of the request, in the order of the
 * points, from the answer of `imageSamplesExchange`. A point that the answer does not give has the value null.
 *
 * @throws Error when the answer is an ArcGIS error, when it has no list of samples, or when a value is not one number.
 */
export function imageSamples(answer: unknown, points: readonly ImagePoint[]): ImageSample[] {
  const error = arcgisErrorText(answer);
  if (error !== undefined) throw new Error(`The image service refused the request: ${error}`);
  if (!isRecord(answer) || !Array.isArray(answer["samples"])) throw new Error("The answer of the image service has no list of samples");
  const byLocation = new Map<number, { value: number | null; resolution: number | null }>();
  for (const sample of answer["samples"]) {
    if (!isRecord(sample)) throw new Error("The answer of the image service has a sample that is not an object");
    const id = sample["locationId"];
    // With returnFirstValueOnly, the service gives one sample for each point. Keep the first.
    if (typeof id === "number" && Number.isInteger(id) && !byLocation.has(id)) byLocation.set(id, { value: sampleNumber(sample["value"], "value"), resolution: sampleNumber(sample["resolution"], "resolution") });
  }
  return points.map(({ lon, lat }, index) => ({ lon, lat, value: byLocation.get(index)?.value ?? null, resolution: byLocation.get(index)?.resolution ?? null }));
}
