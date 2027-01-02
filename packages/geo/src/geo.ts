/**
 * Places on a map: the coordinates of an address (OpenStreetMap Nominatim) and the time and
 * distance of a drive between two points (OSRM).
 */

import type { Exchange } from "polite-crawler/api";
import { isHostRefusal, isOnMap, numberIn, serviceUrl } from "./service.js";

/** A point on the map, in degrees. */
export interface Point {
  readonly lat: number;
  readonly lon: number;
}

export interface GeocodeResult extends Point {
  readonly displayName: string;
}

export interface RouteResult {
  /** The distance in kilometres, rounded to 0.1. `meters` has the value of OSRM. */
  readonly km: number;
  /** The time in whole minutes, 1 or more. `seconds` has the value of OSRM. */
  readonly minutes: number;
  /** The distance in metres, without rounding. */
  readonly meters?: number | undefined;
  /** The time in seconds, without rounding. */
  readonly seconds?: number | undefined;
  /** The points of the route, from the start to the destination. Only when the call asks for the line. */
  readonly line?: readonly Point[];
}

/** The detail of the line of a route: `full` gives each point of the road, `simplified` gives fewer points for a map at the zoom of the route. */
export type RouteLine = "full" | "simplified";

/** The public Nominatim server. Its policy: at most one request each second, and a User-Agent that names the application. */
export const NOMINATIM_URL = "https://nominatim.openstreetmap.org";

/** The public OSRM demonstration server. It has a fair-use limit. A self-hosted OSRM has the same API. */
export const OSRM_URL = "https://router.project-osrm.org";

/**
 * The part of `fetch` that this package uses. A host or a test can give its own function, for
 * example a fetch with a cache or a recorder. The default is the global `fetch`.
 */
export type FetchJson = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal; timeoutMs?: number }
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * This function gets a JSON document, with a time limit and the signal of the call. It sends the request at once, with no pace.
 *
 * @throws The reason of the signal of the call, when that signal stops the request.
 * @throws Error when the service does not answer, or gives a status out of 200 to 299 or a body that is not JSON.
 * @deprecated Use `geoSend` and `answerJson`: they send at the pace of the host. This function goes in version 0.90.0.
 */
export async function getJson(
  url: string,
  options: {
    timeoutMs: number;
    signal?: AbortSignal | undefined;
    headers?: Record<string, string>;
    fetch?: FetchJson | undefined;
  },
  service: string
): Promise<unknown> {
  const signals = [AbortSignal.timeout(options.timeoutMs), ...(options.signal ? [options.signal] : [])];
  const fetchJson: FetchJson = options.fetch ?? fetch;
  let response: Awaited<ReturnType<FetchJson>>;
  try {
    response = await fetchJson(url, { signal: AbortSignal.any(signals), timeoutMs: options.timeoutMs, headers: { accept: "application/json", ...options.headers } });
  } catch (error) {
    // A refusal (the host policy of a `fetch` of `createHostFetch()`) keeps its code and its reason
    if (isHostRefusal(error)) throw error;
    // The caller stopped the request, so the service has no fault
    options.signal?.throwIfAborted();
    const reason = (error as { name?: unknown } | null | undefined)?.name === "TimeoutError" ? `no answer in ${options.timeoutMs} ms` : "the request failed";
    throw new Error(`${service} did not answer: ${reason}`, { cause: error });
  }
  if (!response.ok) throw new Error(`${service} gave HTTP ${response.status}`);
  try {
    return await response.json();
  } catch (error) {
    options.signal?.throwIfAborted();
    const timedOut = (error as { name?: unknown } | null | undefined)?.name === "TimeoutError";
    throw new Error(timedOut ? `${service} did not answer: no answer in ${options.timeoutMs} ms` : `${service} gave a body that is not JSON`, { cause: error });
  }
}

/** The options of a search of Nominatim. */
export interface NominatimSearchOptions {
  /** Find only in these countries (ISO 3166-1 codes, for example `us,ca`). */
  readonly countryCodes?: string | undefined;
  /** Another Nominatim server. The default is `NOMINATIM_URL`. */
  readonly baseUrl?: string | undefined;
}

/**
 * This function gives the URL of a search of Nominatim for the first place of a query. It uses no network.
 *
 * @throws RangeError when the base URL has a query, or is not an HTTP or HTTPS URL.
 */
export function nominatimSearchUrl(query: string, options: NominatimSearchOptions = {}): string {
  const params = new URLSearchParams({ format: "jsonv2", limit: "1", q: query });
  if (options.countryCodes !== undefined) params.set("countrycodes", options.countryCodes);
  return serviceUrl(options.baseUrl ?? NOMINATIM_URL, `search?${params.toString()}`);
}

/** This function gives the GET exchange of a search of Nominatim. Send it with `geoSend`, at the pace of the host. */
export function nominatimExchange(query: string, options: NominatimSearchOptions & { readonly userAgent: string }): Exchange {
  return { method: "GET", url: nominatimSearchUrl(query, options), headers: { accept: "application/json", "user-agent": options.userAgent }, body: null };
}

/**
 * This function reads the first place of an answer of a Nominatim search, or gives `undefined` when the answer has no
 * place with a valid point. A place with no name gets the query as its name. It uses no network.
 */
export function nominatimFirst(rows: unknown, query: string): GeocodeResult | undefined {
  const first = Array.isArray(rows) ? (rows[0] as { lat?: unknown; lon?: unknown; display_name?: unknown } | undefined) : undefined;
  if (first === undefined || first === null || typeof first !== "object") return undefined;
  const lat = numberIn(first.lat);
  const lon = numberIn(first.lon);
  if (lat === undefined || lon === undefined || !isOnMap(lat, lon)) return undefined;
  return { lat, lon, displayName: typeof first.display_name === "string" ? first.display_name : query };
}

/** The options of a route of OSRM. */
export interface OsrmRouteOptions {
  /** Another OSRM server. The default is `OSRM_URL`. */
  readonly baseUrl?: string | undefined;
  /** Also give the points of the route. */
  readonly line?: RouteLine | undefined;
}

/**
 * This function gives the URL of the drive from one point to another, on the route service of OSRM. It uses no network.
 *
 * @throws RangeError when the base URL has a query, or is not an HTTP or HTTPS URL.
 */
export function osrmRouteUrl(from: Point, to: Point, options: OsrmRouteOptions = {}): string {
  const overview = options.line === undefined ? "overview=false" : `overview=${options.line}&geometries=geojson`;
  return serviceUrl(options.baseUrl ?? OSRM_URL, `route/v1/driving/${routePoint(from)};${routePoint(to)}?${overview}`);
}

/** This function gives a point of a route as `lon,lat`, with at most 6 decimals (about 0.1 m). A very small number then has no exponent. */
function routePoint(point: Point): string {
  return `${Number(point.lon.toFixed(6))},${Number(point.lat.toFixed(6))}`;
}

/**
 * This function reads the first route of an answer of the route service of OSRM. It uses no network.
 *
 * @param line - The line that the request asked for. Without it, the result has no line.
 * @throws Error when the answer has no route, or no line when the request asked for the line.
 */
export function osrmRouteResult(body: unknown, line?: RouteLine): RouteResult {
  const answer = (body !== null && typeof body === "object" ? body : {}) as {
    code?: unknown;
    routes?: Array<{ duration?: number; distance?: number; geometry?: { coordinates?: unknown } }>;
  };
  const route = Array.isArray(answer.routes) ? answer.routes[0] : undefined;
  if (answer.code !== "Ok" || typeof route?.duration !== "number" || typeof route.distance !== "number") {
    throw new Error(`OSRM found no route (${typeof answer.code === "string" ? answer.code : "no code"})`);
  }
  const result = {
    km: Math.round((route.distance / 1000) * 10) / 10,
    minutes: Math.max(1, Math.round(route.duration / 60)),
    meters: route.distance,
    seconds: route.duration,
  };
  if (line === undefined) return result;
  const points = routeLine(route.geometry?.coordinates);
  if (points === undefined) throw new Error("OSRM gave no line for the route");
  return { ...result, line: points };
}

/**
 * This function gives the coordinates of an address or a place name, or undefined when Nominatim
 * finds nothing. It sends the request at once, with no pace: a caller that geocodes many places must
 * wait one second between calls. The procedure `geo.geocode` sends at the pace of the host.
 *
 * @deprecated Use `geoGeocode`: it sends at the pace of the host. This function goes in version 0.90.0.
 */
export async function geocode(
  query: string,
  options: {
    userAgent: string;
    countryCodes?: string | undefined;
    baseUrl?: string | undefined;
    timeoutMs: number;
    signal?: AbortSignal | undefined;
    fetch?: FetchJson | undefined;
  }
): Promise<GeocodeResult | undefined> {
  const rows = await getJson(
    nominatimSearchUrl(query, options),
    { timeoutMs: options.timeoutMs, signal: options.signal, headers: { "user-agent": options.userAgent }, fetch: options.fetch },
    "Nominatim"
  );
  return nominatimFirst(rows, query);
}

/**
 * This function gives the time and the distance of a drive from one point to another.
 * With the option `line`, it also gives the points of the route, for example to find the bridges on it.
 * It sends the request at once, with no pace. The procedure `geo.route` sends at the pace of the host.
 *
 * @deprecated Use `geoRoute`: it sends at the pace of the host. This function goes in version 0.90.0.
 */
export async function drivingRoute(
  from: Point,
  to: Point,
  options: {
    baseUrl?: string | undefined;
    timeoutMs: number;
    signal?: AbortSignal | undefined;
    fetch?: FetchJson | undefined;
    line?: RouteLine | undefined;
  }
): Promise<RouteResult> {
  const body = await getJson(osrmRouteUrl(from, to, options), { timeoutMs: options.timeoutMs, signal: options.signal, fetch: options.fetch }, "OSRM");
  return osrmRouteResult(body, options.line);
}

/** This function reads the GeoJSON positions of a route line, or gives `undefined` when a position is not two finite numbers. */
function routeLine(coordinates: unknown): Point[] | undefined {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return undefined;
  const line: Point[] = [];
  for (const position of coordinates) {
    if (!Array.isArray(position)) return undefined;
    const [lon, lat] = position as unknown[];
    if (typeof lon !== "number" || typeof lat !== "number" || !Number.isFinite(lon) || !Number.isFinite(lat)) return undefined;
    line.push({ lat, lon });
  }
  return line;
}
