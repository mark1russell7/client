/**
 * Two feeds of hazards at a point: the active alerts of the National Weather Service (NWS) of the
 * United States, and the earthquakes of the U.S. Geological Survey (USGS).
 *
 * Each request and each check of an answer is data: a document of the format `api-operation/1`
 * (`@procedures/compiler/api`). The request goes at the pace of its host, through `polite-crawler`.
 * Neither service takes a key.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { buildApiRequest, extractApiResponse, type ApiFailureKind, type ApiOperation, type ApiSuccess, type ApiTerm } from "@procedures/compiler/api";
import { geoSend, type MapDataContext } from "./polite.js";

/** The source line of the alerts. */
export const NWS_ATTRIBUTION = "National Weather Service (weather.gov)";
/** The source line of the earthquakes. */
export const USGS_ATTRIBUTION = "U.S. Geological Survey (earthquake.usgs.gov)";

const ref = (...path: string[]): ApiTerm => ({ type: "ref", value: ["names", ...path] });
const httpReason: ApiTerm = { type: ["ops", "concat"], value: ["HTTP ", { type: ["ops", "text"], value: [ref("status")] }] };
const point = { lat: { type: "number", minimum: -90, maximum: 90 }, lon: { type: "number", minimum: -180, maximum: 180 } };
const errorRules = {
  statuses: [
    { from: 429, to: 429, kind: "rate-limited", reason: httpReason },
    { from: 400, to: 499, kind: "refused", reason: httpReason },
  ],
  otherwise: { kind: "server", reason: httpReason },
} as const;
/** The body of both feeds: a GeoJSON collection with a list of features. */
const collection = { type: "object", required: ["features"], properties: { features: { type: "array" } } };

/** The operation of the active alerts at a point. The input `point` is `lat,lon` with at most 4 decimals. */
export const NWS_ALERTS_OPERATION: ApiOperation = {
  format: "api-operation/1",
  name: "geo.weatherAlerts",
  service: { origin: "https://api.weather.gov", errors: { ...errorRules, message: ref("body", "detail") } },
  input: { type: "object", required: ["point"], properties: { point: { type: "string", pattern: "^-?[0-9]+(\\.[0-9]{1,4})?,-?[0-9]+(\\.[0-9]{1,4})?$" } } },
  request: { method: "GET", path: "/alerts/active", query: [["point", ref("input", "point")]], headers: [["accept", "application/geo+json"]] },
  response: {
    schema: collection,
    invalid: "The answer has no list of features.",
    fields: [
      ["features", ref("body", "features")],
      ["updated", ref("body", "updated"), "text"],
    ],
  },
};

/** The operation of the earthquakes around a point, newest first (the FDSN event service). */
export const USGS_EARTHQUAKES_OPERATION: ApiOperation = {
  format: "api-operation/1",
  name: "geo.earthquakes",
  service: { origin: "https://earthquake.usgs.gov", errors: errorRules },
  input: {
    type: "object",
    required: ["lat", "lon", "radiusKm", "minMagnitude", "limit"],
    properties: {
      ...point,
      radiusKm: { type: "number", exclusiveMinimum: 0, maximum: 20001.6 },
      minMagnitude: { type: "number", minimum: -1, maximum: 10 },
      since: { type: "string", minLength: 10 },
      limit: { type: "integer", minimum: 1, maximum: 1000 },
    },
  },
  request: {
    method: "GET",
    path: "/fdsnws/event/1/query",
    query: [
      ["format", "geojson"],
      ["latitude", ref("input", "lat")],
      ["longitude", ref("input", "lon")],
      ["maxradiuskm", ref("input", "radiusKm")],
      ["minmagnitude", ref("input", "minMagnitude")],
      ["starttime", ref("input", "since")],
      ["limit", ref("input", "limit")],
      ["orderby", "time"],
    ],
    headers: [["accept", "application/geo+json"]],
  },
  response: { schema: collection, invalid: "The answer has no list of features.", fields: [["features", ref("body", "features")]] },
};

/** A call of a feed that failed, with the kind of the failure. */
export class HazardFeedError extends Error {
  override readonly name = "HazardFeedError";
  readonly kind: ApiFailureKind;
  /** The HTTP status. */
  readonly status: number;

  constructor(source: string, kind: ApiFailureKind, status: number, reason: string) {
    super(`${source}: ${reason}`);
    this.kind = kind;
    this.status = status;
  }
}

/** One call of a feed. */
export interface FeedCall {
  /** The name of the service in the errors. */
  readonly source: string;
  readonly userAgent: string;
  readonly timeoutMs: number;
}

/**
 * This function sends the request of an operation at the pace of its host, and reads the answer.
 * It records a CLIENT span of the request. The span has no query, because the query has the point.
 *
 * @throws HazardFeedError when the answer is a failure of the operation.
 * @throws Error when the input does not fit the operation.
 */
export async function callFeed(operation: ApiOperation, input: unknown, call: FeedCall, context: MapDataContext): Promise<ApiSuccess> {
  const built = buildApiRequest(operation, input);
  if (!built.ok) throw new Error(`${call.source}: ${built.errors.join(" ")}`);
  const { url, method, headers } = built.request;
  const { hostname, pathname } = new URL(url);
  const attributes = { "http.request.method": method, "server.address": hostname };
  return trace.getTracer("@procedures/geo").startActiveSpan(`${method} ${pathname}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
    try {
      const reply = await geoSend(context, {
        source: call.source,
        what: "the hazards at the point",
        exchange: { method, url, headers: { ...headers, "user-agent": call.userAgent }, body: null },
        timeoutMs: call.timeoutMs,
      });
      span.setAttribute("http.response.status_code", reply.status);
      const read = extractApiResponse(operation, { status: reply.status, text: reply.body, headers: { get: (name) => reply.headers[name] ?? null } });
      if (!read.ok) throw new HazardFeedError(call.source, read.kind, read.status, read.errors.join(" "));
      return read;
    } catch (error) {
      span.setAttribute("error.type", error instanceof HazardFeedError ? error.kind : error instanceof Error ? error.name : "_OTHER");
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

const text = (value: unknown): string | undefined => (typeof value === "string" && value !== "" ? value : undefined);
const finite = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const record = (value: unknown): Readonly<Record<string, unknown>> => (isRecord(value) ? value : {});

/** One active alert of the NWS. Each time is the text of the service (ISO 8601). */
export interface WeatherAlert {
  id: string;
  event: string;
  severity: string;
  urgency: string;
  certainty: string;
  area: string;
  status?: string | undefined;
  messageType?: string | undefined;
  headline?: string | undefined;
  description?: string | undefined;
  instruction?: string | undefined;
  sent?: string | undefined;
  effective?: string | undefined;
  onset?: string | undefined;
  expires?: string | undefined;
  ends?: string | undefined;
  sender?: string | undefined;
}

const OPTIONAL_ALERT_FIELDS = ["status", "messageType", "headline", "description", "instruction", "sent", "effective", "onset", "expires", "ends"] as const;

/**
 * This function gives the alert of one feature. A feature with no id or no event throws: an alert
 * must not drop with no word.
 */
export function nwsAlert(feature: unknown): WeatherAlert {
  const properties = record(record(feature)["properties"]);
  const id = text(properties["id"]);
  const event = text(properties["event"]);
  if (id === undefined || event === undefined) throw new HazardFeedError("NWS API", "server", 200, "A feature has no id or no event.");
  const alert: WeatherAlert = {
    id,
    event,
    severity: text(properties["severity"]) ?? "Unknown",
    urgency: text(properties["urgency"]) ?? "Unknown",
    certainty: text(properties["certainty"]) ?? "Unknown",
    area: text(properties["areaDesc"]) ?? "",
  };
  for (const name of OPTIONAL_ALERT_FIELDS) {
    const value = text(properties[name]);
    if (value !== undefined) alert[name] = value;
  }
  const sender = text(properties["senderName"]);
  if (sender !== undefined) alert.sender = sender;
  return alert;
}

/** One earthquake of the USGS. */
export interface Earthquake {
  id: string;
  /** The magnitude, or null when the USGS gives none. */
  magnitude: number | null;
  /** The time of the event, in milliseconds since the epoch. */
  time: number;
  lat: number;
  lon: number;
  depthKm: number | null;
  /** True when the USGS marks the event for a tsunami message. It does not tell that a tsunami occurred. */
  tsunami: boolean;
  place?: string | undefined;
  type?: string | undefined;
  /** The review status, for example `automatic` or `reviewed`. */
  status?: string | undefined;
  /** The PAGER alert level: green, yellow, orange or red. */
  alert?: string | undefined;
  url?: string | undefined;
}

/** This function gives the earthquake of one feature. A feature with no id, time or point throws. */
export function usgsEarthquake(feature: unknown): Earthquake {
  const { id: rawId, properties: rawProperties, geometry } = record(feature);
  const properties = record(rawProperties);
  const coordinates = record(geometry)["coordinates"];
  const [lon, lat, depth] = Array.isArray(coordinates) ? (coordinates as unknown[]) : [];
  const id = text(rawId);
  const time = finite(properties["time"]);
  if (id === undefined || time === undefined || finite(lat) === undefined || finite(lon) === undefined) {
    throw new HazardFeedError("USGS earthquakes", "server", 200, "A feature has no id, time or point.");
  }
  const earthquake: Earthquake = {
    id,
    magnitude: finite(properties["mag"]) ?? null,
    time,
    lat: lat as number,
    lon: lon as number,
    depthKm: finite(depth) ?? null,
    tsunami: properties["tsunami"] === 1,
  };
  for (const name of ["place", "type", "status", "alert", "url"] as const) {
    const value = text(properties[name]);
    if (value !== undefined) earthquake[name] = value;
  }
  return earthquake;
}
