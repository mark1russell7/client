/**
 * The drive-time matrix and the trip of OSRM (the Open Source Routing Machine).
 *
 * - The table service gives the drive time and the distance between each pair of points, in one request.
 * - The trip service gives the order of the points that makes the shortest drive, with a fixed start and, optionally, a fixed end.
 *
 * These functions make the requests and read the answers. They use no network, so a browser bundle can use them.
 * The procedures `geo.table` and `geo.trip` send the requests through `polite-crawler/api`, at the pace of the host.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { withPrivateMessage } from "@procedures/client/browser";
import type { Exchange, Reply } from "polite-crawler/api";
import { answerError } from "./answer-error.js";
import { OSRM_URL, type Point } from "./geo.js";

/** The copyright text of the road data of the public OSRM server: OpenStreetMap, under the ODbL. A map or a list of the results shows it. */
export const OSRM_ATTRIBUTION = "Routes © OpenStreetMap contributors (ODbL), OSRM";

/** The largest number of points of one table request. The public server can have a smaller limit. */
export const OSRM_MAX_TABLE_POINTS = 100;

/** The largest number of points of one trip request. The public server can have a smaller limit. */
export const OSRM_MAX_TRIP_POINTS = 100;

/** The profiles of OSRM. The public demonstration server serves only `driving`. */
export type OsrmProfile = "driving" | "walking" | "cycling";

/** The options of the requests of the table and the trip. */
export interface OsrmRequestOptions {
  /** The User-Agent that names the application. The policy of the public server requires it. */
  readonly userAgent: string;
  /** Another OSRM server. The default is `OSRM_URL`. */
  readonly baseUrl?: string | undefined;
  /** The profile. The default is `driving`. */
  readonly profile?: OsrmProfile | undefined;
}

/** A point of the input after OSRM moved it onto the nearest road. */
export interface OsrmSnap {
  /** The point on the road. */
  readonly point: Point;
  /** The distance from the input point to the point on the road, in metres. A large distance tells that the input point is far from each road. */
  readonly meters: number;
  /** The name of the road, or an empty string. */
  readonly road: string;
}

/** The drive-time matrix of N points. Row i is the drive from point i. Column j is the drive to point j. */
export interface OsrmTable {
  /** The drive times in seconds, without rounding. `null`: OSRM found no route between the two points. */
  readonly seconds: readonly (readonly (number | null)[])[];
  /** The drive distances in metres, without rounding. `null`: OSRM found no route between the two points. */
  readonly meters: readonly (readonly (number | null)[])[];
  /** The points on the road, in the order of the input. */
  readonly snapped: readonly OsrmSnap[];
}

/** One leg of a trip: the drive from one point of the input to the next point of the trip. */
export interface OsrmLeg {
  /** The index of the start point of the leg in the input. */
  readonly from: number;
  /** The index of the end point of the leg in the input. */
  readonly to: number;
  readonly seconds: number;
  readonly meters: number;
}

/** A trip: the order of the points, and the legs. */
export interface OsrmTrip {
  /** The indexes of the input points, in the order of the trip. A round trip does not repeat the start at the end. */
  readonly order: readonly number[];
  /** The legs in the order of the trip. A round trip has a last leg back to the start. */
  readonly legs: readonly OsrmLeg[];
  /** The drive time of the full trip, in seconds. */
  readonly seconds: number;
  /** The drive distance of the full trip, in metres. */
  readonly meters: number;
  /** The points on the road, in the order of the input. */
  readonly snapped: readonly OsrmSnap[];
}

/** The ends of a trip. */
export interface OsrmTripEnds {
  /** True: the trip ends at its start. The default is true. */
  readonly roundtrip?: boolean | undefined;
  /** True: the trip ends at the last point of the input. Not with `roundtrip`. The default is false. */
  readonly fixedEnd?: boolean | undefined;
}

/** This function examines the points of a request. */
function checkPoints(points: readonly Point[], max: number): void {
  if (points.length < 2) throw new RangeError("Give 2 or more points");
  if (points.length > max) throw new RangeError(`Give at most ${max} points in one request`);
  for (const [index, point] of points.entries()) {
    const { lat, lon } = point;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      throw new RangeError(`Point ${index} is not on the map: the latitude is from -90 to 90 and the longitude from -180 to 180`);
    }
  }
}

/** This function gives a URL with no slash at its end. It uses a loop, not a regular expression, so its time is linear in the length. */
function withoutTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end--;
  return url.slice(0, end);
}

/** This function gives the path part of the points: `lon,lat;lon,lat`, with 6 decimals (about 0.1 m). */
function coordinates(points: readonly Point[]): string {
  return points.map((point) => `${point.lon.toFixed(6)},${point.lat.toFixed(6)}`).join(";");
}

/** This function gives a GET exchange of OSRM. */
function osrmExchange(service: "table" | "trip", points: readonly Point[], query: string, options: OsrmRequestOptions): Exchange {
  const profile = options.profile ?? "driving";
  const url = `${withoutTrailingSlashes(options.baseUrl ?? OSRM_URL)}/${service}/v1/${profile}/${coordinates(points)}?${query}`;
  return { method: "GET", url, headers: { accept: "application/json", "user-agent": options.userAgent }, body: null };
}

/**
 * This function gives the request of the drive-time matrix of the points: one GET to the table service.
 *
 * @throws RangeError when there are fewer than 2 points, more than `OSRM_MAX_TABLE_POINTS`, or a point that is not on the map.
 */
export function osrmTableExchange(points: readonly Point[], options: OsrmRequestOptions): Exchange {
  checkPoints(points, OSRM_MAX_TABLE_POINTS);
  return osrmExchange("table", points, "annotations=duration,distance", options);
}

/**
 * This function gives the request of the trip of the points: one GET to the trip service. The first point is the start.
 * OSRM finds a trip that is open at its end only when the end is fixed: so `roundtrip: false` needs `fixedEnd: true`.
 *
 * @throws RangeError when there are fewer than 2 points, more than `OSRM_MAX_TRIP_POINTS`, a point that is not on the map,
 * or ends that OSRM does not support.
 */
export function osrmTripExchange(points: readonly Point[], options: OsrmRequestOptions & OsrmTripEnds): Exchange {
  checkPoints(points, OSRM_MAX_TRIP_POINTS);
  const roundtrip = options.roundtrip ?? true;
  const fixedEnd = options.fixedEnd ?? false;
  if (roundtrip && fixedEnd) throw new RangeError("A round trip ends at its start: give roundtrip false for a fixed end");
  if (!roundtrip && !fixedEnd) throw new RangeError("OSRM finds a trip that does not end at its start only with a fixed end: give fixedEnd true");
  const query = [`roundtrip=${String(roundtrip)}`, "source=first", `destination=${fixedEnd ? "last" : "any"}`, "overview=false", "steps=false"];
  return osrmExchange("trip", points, query.join("&"), options);
}

/**
 * This function gives the body of an answer of OSRM as JSON. OSRM gives a fault of the query as JSON with HTTP 400.
 *
 * @throws Error when the status is not 200 or 400, or when the body is not JSON.
 */
export function osrmJson(reply: Reply): unknown {
  if (reply.status !== 200 && reply.status !== 400) throw answerError(reply, `OSRM gave HTTP ${reply.status}`);
  try {
    return JSON.parse(reply.body) as unknown;
  } catch (error) {
    if (reply.status !== 200) throw answerError(reply, `OSRM gave HTTP ${reply.status} with a body that is not JSON`);
    throw new Error(`OSRM gave HTTP ${reply.status} with a body that is not JSON`, { cause: error });
  }
}

/**
 * This function gives the body of an answer of OSRM as an object with the code `Ok`. OSRM gives an error as JSON with
 * HTTP 400 and a code, for example `NoTable`, `NoTrips` or `InvalidQuery`.
 *
 * @throws Error when the status is not 200 or 400, when the body is not JSON, or when the code is not `Ok`.
 */
export function osrmAnswer(reply: Reply): Record<string, unknown> {
  const body = osrmJson(reply);
  if (!isRecord(body)) throw new Error("OSRM gave a body that is not an object");
  if (body["code"] !== "Ok") {
    const code = typeof body["code"] === "string" ? body["code"] : "no code";
    const message = typeof body["message"] === "string" ? `: ${body["message"]}` : "";
    // The message is a text of the server, so the caller gets it and the telemetry does not
    throw withPrivateMessage(new Error(`OSRM gave the code ${code}${message}`));
  }
  return body;
}

/** This function reads the waypoints of an answer: one for each input point. */
function readSnaps(value: unknown, count: number): { snaps: OsrmSnap[]; records: Record<string, unknown>[] } {
  if (!Array.isArray(value) || value.length !== count) throw new Error(`OSRM gave ${Array.isArray(value) ? value.length : "no"} waypoints for ${count} points`);
  const snaps: OsrmSnap[] = [];
  const records: Record<string, unknown>[] = [];
  for (const [index, waypoint] of value.entries()) {
    if (!isRecord(waypoint)) throw new Error(`Waypoint ${index} of OSRM is not an object`);
    const location = waypoint["location"];
    const distance = waypoint["distance"];
    if (!Array.isArray(location) || typeof location[0] !== "number" || typeof location[1] !== "number" || !Number.isFinite(location[0]) || !Number.isFinite(location[1])) {
      throw new Error(`Waypoint ${index} of OSRM has no location`);
    }
    snaps.push({
      point: { lat: location[1], lon: location[0] },
      meters: typeof distance === "number" && Number.isFinite(distance) ? distance : 0,
      road: typeof waypoint["name"] === "string" ? waypoint["name"] : "",
    });
    records.push(waypoint);
  }
  return { snaps, records };
}

/** This function reads an N×N matrix of numbers or nulls. */
function readMatrix(value: unknown, count: number, name: string): (number | null)[][] {
  if (!Array.isArray(value) || value.length !== count) throw new Error(`OSRM gave no ${name} matrix of ${count} rows`);
  return value.map((row: unknown, i) => {
    if (!Array.isArray(row) || row.length !== count) throw new Error(`Row ${i} of the ${name} matrix of OSRM does not have ${count} values`);
    return row.map((cell: unknown, j) => {
      if (cell === null) return null;
      if (typeof cell !== "number" || !Number.isFinite(cell) || cell < 0) throw new Error(`The ${name} from point ${i} to point ${j} of OSRM is not a number from 0`);
      return cell;
    });
  });
}

/**
 * This function gives the drive-time matrix from the answer of `osrmTableExchange`.
 *
 * @param count - The number of points of the request.
 * @throws Error when the answer is not a table of `count` points.
 */
export function osrmTable(reply: Reply, count: number): OsrmTable {
  const body = osrmAnswer(reply);
  const { snaps } = readSnaps(body["sources"], count);
  return { seconds: readMatrix(body["durations"], count, "duration"), meters: readMatrix(body["distances"], count, "distance"), snapped: snaps };
}

/**
 * This function gives the trip from the answer of `osrmTripExchange`.
 *
 * @param count - The number of points of the request.
 * @param roundtrip - True when the request asked for a round trip.
 * @throws Error when the answer is not one trip over the `count` points.
 */
export function osrmTrip(reply: Reply, count: number, roundtrip: boolean): OsrmTrip {
  const body = osrmAnswer(reply);
  const { snaps, records } = readSnaps(body["waypoints"], count);
  const order: (number | undefined)[] = new Array<number | undefined>(count).fill(undefined);
  for (const [input, waypoint] of records.entries()) {
    const position = waypoint["waypoint_index"];
    if (waypoint["trips_index"] !== 0) throw new Error("OSRM gave more than one trip: a point has no route to the others");
    if (typeof position !== "number" || !Number.isInteger(position) || position < 0 || position >= count || order[position] !== undefined) {
      throw new Error(`Waypoint ${input} of OSRM has no valid place in the trip`);
    }
    order[position] = input;
  }
  const visits = order as number[];
  const trips = body["trips"];
  const trip = Array.isArray(trips) && trips.length === 1 ? (trips[0] as unknown) : undefined;
  if (!isRecord(trip) || !Array.isArray(trip["legs"])) throw new Error("OSRM gave no trip with legs");
  const legCount = roundtrip ? count : count - 1;
  if (trip["legs"].length !== legCount) throw new Error(`OSRM gave ${trip["legs"].length} legs for a trip of ${legCount} legs`);
  const legs = trip["legs"].map((leg: unknown, k): OsrmLeg => {
    const seconds = isRecord(leg) ? leg["duration"] : undefined;
    const meters = isRecord(leg) ? leg["distance"] : undefined;
    if (typeof seconds !== "number" || typeof meters !== "number" || !Number.isFinite(seconds) || !Number.isFinite(meters)) throw new Error(`Leg ${k} of OSRM has no duration or distance`);
    return { from: visits[k] as number, to: visits[(k + 1) % count] as number, seconds, meters };
  });
  return {
    order: visits,
    legs,
    seconds: legs.reduce((sum, leg) => sum + leg.seconds, 0),
    meters: legs.reduce((sum, leg) => sum + leg.meters, 0),
    snapped: snaps,
  };
}
