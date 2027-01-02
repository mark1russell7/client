/**
 * Three feeds of hazards at a point: the active alerts of the National Weather Service (NWS) of the
 * United States, the earthquakes of the U.S. Geological Survey (USGS), and the archive of the
 * Integrated Public Alert and Warning System (IPAWS) of the Federal Emergency Management Agency (FEMA).
 *
 * Each request and each check of an answer is data: a document of the format `api-operation/1`
 * (`@procedures/compiler/api`). The request goes at the pace of its host, through `polite-crawler`.
 * No service takes a key.
 */

import { isRecord } from "@mark1russell7/optional/read";
import { SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { buildApiRequest, extractApiResponse, type ApiFailure, type ApiFailureKind, type ApiOperation, type ApiSuccess, type ApiTerm } from "@procedures/compiler/api";
import { geoSend, type MapDataContext } from "./polite.js";
import { feedErrorText, isOnMap } from "./service.js";

/** The source line of the alerts. */
export const NWS_ATTRIBUTION = "National Weather Service (weather.gov)";
/** The source line of the earthquakes. */
export const USGS_ATTRIBUTION = "U.S. Geological Survey (earthquake.usgs.gov)";
/** The source line of the archived public alerts. */
export const IPAWS_ATTRIBUTION = "FEMA, OpenFEMA dataset IPAWS Archived Alerts (fema.gov)";

const ref = (...path: string[]): ApiTerm => ({ type: "ref", value: ["names", ...path] });
const concat = (...parts: ApiTerm[]): ApiTerm => ({ type: ["ops", "concat"], value: parts });
const httpReason: ApiTerm = concat("HTTP ", { type: ["ops", "text"], value: [ref("status")] });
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

/** The fields of the archive that the procedure reads. The CAP text of a message is long, so the request does not ask for it. */
const ARCHIVE_FIELDS = "id,identifier,sender,sent,status,msgType,info";

/**
 * The operation of the archived public alerts whose area has a point, newest first (the OpenFEMA
 * dataset `IpawsArchivedAlerts`). The input `point` is `lon lat`, the order of the WKT text. The
 * patterns of the inputs keep each quote out of the filter.
 */
export const IPAWS_ARCHIVE_OPERATION: ApiOperation = {
  format: "api-operation/1",
  name: "geo.archivedAlerts",
  service: { origin: "https://www.fema.gov", errors: errorRules },
  input: {
    type: "object",
    required: ["point", "since", "until", "status", "limit"],
    properties: {
      point: { type: "string", pattern: "^-?[0-9]+(\\.[0-9]{1,4})? -?[0-9]+(\\.[0-9]{1,4})?$" },
      since: { type: "string", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z$" },
      until: { type: "string", pattern: "^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\\.[0-9]{3}Z$" },
      status: { enum: ["Actual", "Exercise", "System"] },
      limit: { type: "integer", minimum: 1, maximum: 1000 },
    },
  },
  request: {
    method: "GET",
    path: "/api/open/v1/IpawsArchivedAlerts",
    query: [
      [
        "$filter",
        concat(
          "geo.intersects(searchGeometry, geography'POINT(",
          ref("input", "point"),
          ")') and status eq '",
          ref("input", "status"),
          "' and sent ge '",
          ref("input", "since"),
          "' and sent le '",
          ref("input", "until"),
          "'",
        ),
      ],
      ["$orderby", "sent desc"],
      ["$select", ARCHIVE_FIELDS],
      ["$top", ref("input", "limit")],
    ],
    headers: [["accept", "application/json"]],
  },
  response: {
    schema: { type: "object", required: ["IpawsArchivedAlerts"], properties: { IpawsArchivedAlerts: { type: "array" } } },
    invalid: "The answer has no list of alerts.",
    fields: [["alerts", ref("body", "IpawsArchivedAlerts")]],
  },
};

/** The code of a `HazardFeedError`: one code for each kind of failure. */
export type HazardFeedErrorCode = "FEED_NETWORK" | "FEED_TIMEOUT" | "FEED_SERVER" | "FEED_RATE_LIMITED" | "FEED_AUTH" | "FEED_REFUSED";

const FEED_CODES: Readonly<Record<ApiFailureKind, HazardFeedErrorCode>> = {
  network: "FEED_NETWORK",
  timeout: "FEED_TIMEOUT",
  server: "FEED_SERVER",
  "rate-limited": "FEED_RATE_LIMITED",
  auth: "FEED_AUTH",
  refused: "FEED_REFUSED",
};

/** The kinds of failure that can go away with the same request. */
const PASSING_KINDS: ReadonlySet<ApiFailureKind> = new Set<ApiFailureKind>(["network", "timeout", "server", "rate-limited"]);

/** A call of a feed that failed, with the kind of the failure. A remote caller gets `code` and `retryable`. */
export class HazardFeedError extends Error {
  override readonly name = "HazardFeedError";
  readonly kind: ApiFailureKind;
  readonly code: HazardFeedErrorCode;
  /** True when the same request can succeed later. An answer with HTTP 200 that is not correct stays not correct. */
  readonly retryable: boolean;
  /** The HTTP status. */
  readonly status: number;

  constructor(source: string, kind: ApiFailureKind, status: number, reason: string) {
    super(`${source}: ${reason}`);
    this.kind = kind;
    this.code = FEED_CODES[kind];
    this.retryable = PASSING_KINDS.has(kind) && !(kind === "server" && status === 200);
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

/** A row of an answer that the reader refused. */
export interface SkippedRow {
  /** The place of the row in the answer, from 0. */
  index: number;
  reason: string;
}

/** The rows of a feed that are good, and the rows that the reader refused. */
export interface FeedRows<T> {
  readonly answer: ApiSuccess;
  readonly rows: readonly T[];
  readonly skipped: readonly SkippedRow[];
}

/**
 * This function sends the request of an operation at the pace of its host, and reads the answer.
 * It records a CLIENT span of the request. The span has no query, because the query has the point.
 *
 * @throws HazardFeedError when the answer is a failure of the operation.
 * @throws Error when the input does not fit the operation.
 */
export function callFeed(operation: ApiOperation, input: unknown, call: FeedCall, context: MapDataContext): Promise<ApiSuccess> {
  return feedSpan(operation, input, call, context, (answer) => answer);
}

/**
 * This function calls a feed as `callFeed`, and reads each row of a list field with a reader. A row that the reader refuses
 * goes to `skipped` with its reason, so one bad row does not hide the good rows. The span records the count of those rows.
 *
 * @throws HazardFeedError when the answer is a failure, or when the reader refuses each row.
 */
export function callFeedRows<T>(
  operation: ApiOperation,
  input: unknown,
  call: FeedCall,
  context: MapDataContext,
  field: string,
  read: (row: unknown) => T,
): Promise<FeedRows<T>> {
  return feedSpan(operation, input, call, context, (answer, span) => {
    const rows: T[] = [];
    const skipped: SkippedRow[] = [];
    let firstError: HazardFeedError | undefined;
    for (const [index, row] of (answer[field] as readonly unknown[]).entries()) {
      try {
        rows.push(read(row));
      } catch (error) {
        if (!(error instanceof HazardFeedError)) throw error;
        firstError ??= error;
        skipped.push({ index, reason: error.message });
      }
    }
    if (skipped.length > 0) span.setAttribute("geo.feed.rows_skipped", skipped.length);
    if (firstError !== undefined && rows.length === 0) throw firstError;
    return { answer, rows, skipped };
  });
}

/** This function makes the request of `callFeed`, and reads the answer with `read` before the span ends. */
async function feedSpan<R>(operation: ApiOperation, input: unknown, call: FeedCall, context: MapDataContext, read: (answer: ApiSuccess, span: Span) => R): Promise<R> {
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
      const answer = extractApiResponse(operation, { status: reply.status, text: reply.body });
      if (!answer.ok) throw new HazardFeedError(call.source, answer.kind, answer.status, failureText(answer, reply.body));
      return read(answer, span);
    } catch (error) {
      span.setAttribute("error.type", error instanceof HazardFeedError ? error.kind : error instanceof Error ? error.name : "_OTHER");
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}

/**
 * This function gives the text of a failure. An operation with no message rule gives only the status, for example `HTTP 400`.
 * Then the function adds the text of the server.
 */
function failureText(failure: ApiFailure, body: string): string {
  const reason = failure.errors.join(" ");
  if (reason !== `HTTP ${failure.status}`) return reason;
  const text = feedErrorText(body);
  return text === "" ? reason : `${reason}: ${text}`;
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
  /** The codes of the zones and counties of the alert (Universal Geographic Code), for example `FLC103`. They are the keys of `ugcPeople`. */
  ugc?: string[] | undefined;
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
  const codes = record(properties["geocode"])["UGC"];
  const ugc = Array.isArray(codes) ? codes.flatMap((code: unknown) => text(code) ?? []) : [];
  if (ugc.length > 0) alert.ugc = ugc;
  const sender = text(properties["senderName"]);
  if (sender !== undefined) alert.sender = sender;
  return alert;
}

/** One info block of an archived alert: the text of the message in one language. */
export interface ArchivedAlertInfo {
  event: string;
  severity: string;
  urgency: string;
  certainty: string;
  /** The description of each area of the block. */
  areas: string[];
  language?: string | undefined;
  headline?: string | undefined;
  description?: string | undefined;
  instruction?: string | undefined;
  effective?: string | undefined;
  onset?: string | undefined;
  expires?: string | undefined;
  senderName?: string | undefined;
}

/** One archived message of IPAWS, in the words of the Common Alerting Protocol (CAP). */
export interface ArchivedAlert {
  /** The id of the row in the archive. */
  id: string;
  /** The identifier of the CAP message. */
  identifier: string;
  sender: string;
  /** The time of the message, in UTC. */
  sent: string;
  /** Actual, Exercise or System. */
  status: string;
  /** Alert, Update, Cancel or Ack. */
  messageType: string;
  /** The info blocks. A cancel can have none. */
  infos: ArchivedAlertInfo[];
}

const OPTIONAL_INFO_FIELDS = ["language", "headline", "description", "instruction", "effective", "onset", "expires", "senderName"] as const;
const records = (value: unknown): Readonly<Record<string, unknown>>[] => (Array.isArray(value) ? value.map(record) : []);

function ipawsInfo(block: Readonly<Record<string, unknown>>): ArchivedAlertInfo {
  const event = text(block["event"]);
  if (event === undefined) throw new HazardFeedError("OpenFEMA", "server", 200, "An info block of a row has no event.");
  const info: ArchivedAlertInfo = {
    event,
    severity: text(block["severity"]) ?? "Unknown",
    urgency: text(block["urgency"]) ?? "Unknown",
    certainty: text(block["certainty"]) ?? "Unknown",
    areas: records(block["area"]).flatMap((area) => text(area["areaDesc"]) ?? []),
  };
  for (const name of OPTIONAL_INFO_FIELDS) {
    const value = text(block[name]);
    if (value !== undefined) info[name] = value;
  }
  return info;
}

/**
 * This function gives the archived alert of one row. A row with no id, identifier or sent time
 * throws: an alert must not drop with no word. A row with an `info` that is not a list, or with a block that has no event,
 * throws too. Only an absent or null `info` is a message with no block.
 */
export function ipawsAlert(row: unknown): ArchivedAlert {
  const fields = record(row);
  const id = text(fields["id"]);
  const identifier = text(fields["identifier"]);
  const sent = text(fields["sent"]);
  if (id === undefined || identifier === undefined || sent === undefined) {
    throw new HazardFeedError("OpenFEMA", "server", 200, "A row has no id, identifier or sent time.");
  }
  const info = fields["info"];
  if (info !== undefined && info !== null && !Array.isArray(info)) throw new HazardFeedError("OpenFEMA", "server", 200, "A row has an info that is not a list.");
  return {
    id,
    identifier,
    sender: text(fields["sender"]) ?? "",
    sent,
    status: text(fields["status"]) ?? "",
    messageType: text(fields["msgType"]) ?? "",
    infos: records(info).map(ipawsInfo),
  };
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

/** This function gives the earthquake of one feature. A feature with no id, no time or no point on the map throws. */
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
  if (!isOnMap(lat as number, lon as number)) throw new HazardFeedError("USGS earthquakes", "server", 200, `The point of the feature ${id} is not on the map.`);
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
