/**
 * The parts that the requests to the services share: the URL under a base URL, the reader of a number in an answer,
 * the check of a point, the refusal of a host policy, and the body of an answer of OSRM.
 */

import { withoutEndSlash } from "@mark1russell7/files/url-path";
import { isRecord } from "@mark1russell7/optional/read";
import type { Reply } from "polite-crawler/api";

/**
 * This function gives the URL of a path under the base URL of a service, for example `https://host/osrm/` and `table/v1`.
 * A slash at the end of the base URL has no effect.
 *
 * @param path - The path with no slash at its start. It can have a query.
 * @throws RangeError when the base URL is not an HTTP or HTTPS URL, or when it has a query or a fragment.
 */
export function serviceUrl(baseUrl: string, path: string): string {
  const url = URL.canParse(baseUrl) ? new URL(baseUrl) : undefined;
  if (url === undefined || (url.protocol !== "https:" && url.protocol !== "http:")) throw new RangeError("The base URL of the service is not an HTTP or HTTPS URL");
  // A path after a query is a part of the query, so the service does not get it
  if (/[?#]/.test(baseUrl)) throw new RangeError("The base URL of the service has a query or a fragment: give the URL with neither");
  return `${withoutEndSlash(baseUrl)}/${path}`;
}

/** A decimal number in a text: no hexadecimal number, no empty text. */
const DECIMAL = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i;

/**
 * This function gives the number of a value of an answer: a finite number, or a text with a decimal number. It gives
 * `undefined` for each other value. `Number` reads an empty text and `null` as 0, so a missing value becomes a wrong value.
 */
export function numberIn(value: unknown): number | undefined {
  const number = typeof value === "number" ? value : typeof value === "string" && DECIMAL.test(value.trim()) ? Number(value) : Number.NaN;
  return Number.isFinite(number) ? number : undefined;
}

/** This function tells if a latitude and a longitude are on the map, in degrees. */
export function isOnMap(lat: number, lon: number): boolean {
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
}

/**
 * This function refuses a point that is not on the map.
 *
 * @throws RangeError when a coordinate is not a finite number, or is out of its range.
 */
export function checkPoint(lat: number, lon: number, name = "The point"): void {
  if (!isOnMap(lat, lon)) throw new RangeError(`${name} is not on the map: the latitude is from -90 to 90 and the longitude from -180 to 180`);
}

/**
 * This function tells if an error is the refusal of a host policy: an `InvocationError` with the code `FORBIDDEN`. It
 * reads the name and the code, because a host can have a second copy of `@procedures/client` with its own class.
 */
export function isHostRefusal(error: unknown): boolean {
  return error instanceof Error && error.name === "InvocationError" && (error as { code?: unknown }).code === "FORBIDDEN";
}

/** The longest text of a server in an error. */
export const MAX_SERVER_TEXT = 300;

/** This function gives the code and the message of an ArcGIS answer that is an error, or `undefined`. ArcGIS gives an error with HTTP 200. */
export function arcgisErrorText(answer: unknown): string | undefined {
  const error = isRecord(answer) ? answer["error"] : undefined;
  if (!isRecord(error)) return undefined;
  return `${String(error["code"] ?? "no code")} ${String(error["message"] ?? "").slice(0, MAX_SERVER_TEXT)}`.trim();
}

/**
 * This function gives the URL of a request of OSRM with no points and no query: `{points}` is in the place of the points.
 * OSRM takes the points in the path, and the points can be the home of a person, so the span of a request has this URL.
 */
export function withoutPoints(url: string): string {
  const path = url.split("?", 1)[0] as string;
  return `${path.slice(0, path.lastIndexOf("/"))}/{points}`;
}

/**
 * This function gives the body of an answer of OSRM as JSON, with its code of any kind. OSRM gives an error as JSON with HTTP 400.
 *
 * @throws Error when the status is not 200 or 400, or when the body is not JSON.
 */
export function osrmBody(reply: Reply): unknown {
  if (reply.status !== 200 && reply.status !== 400) throw new Error(`OSRM gave HTTP ${reply.status}`);
  try {
    return JSON.parse(reply.body) as unknown;
  } catch (error) {
    throw new Error(`OSRM gave HTTP ${reply.status} with a body that is not JSON`, { cause: error });
  }
}

/** This function gives a text of a server in one line of at most `MAX_SERVER_TEXT` characters, with no control character. */
function oneLine(text: string): string {
  // eslint-disable-next-line no-control-regex -- a control character of a server has no place in an error
  return text.replaceAll(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, MAX_SERVER_TEXT);
}

/**
 * This function gives the text of the error that a server wrote in the body of an answer, or an empty text. It reads
 * the forms of OGC API (`code` and `description`), RFC 9457 (`title` and `detail`), ArcGIS (`error.message`), a `message`, and
 * a list `errors` of such records, of which it reads the first.
 */
export function serverText(body: string): string {
  let answer: unknown;
  try {
    answer = JSON.parse(body) as unknown;
  } catch {
    return "";
  }
  if (!isRecord(answer)) return "";
  const [first] = Array.isArray(answer["errors"]) ? (answer["errors"] as unknown[]) : [];
  const error = [answer["error"], first].find(isRecord) ?? answer;
  const parts = ["code", "title", "description", "detail", "message"].flatMap((name) => {
    const value = error[name];
    return typeof value === "string" || typeof value === "number" ? [String(value)] : [];
  });
  return oneLine(parts.join(": "));
}

/**
 * This function gives the text of an error whose body is JSON or plain text, or an empty text. The event service of the USGS
 * answers with plain text. That text repeats the request with its point, so the function keeps the part before the request.
 */
export function feedErrorText(body: string): string {
  const fromJson = serverText(body);
  if (fromJson !== "") return fromJson;
  const plain = body.trim();
  if (plain === "" || /^[<{["]/.test(plain)) return "";
  return oneLine(plain.split(/^(?:Usage details|Request)\b/m, 1)[0] as string);
}
