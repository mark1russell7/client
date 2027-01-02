/**
 * The polite requests of the map data procedures. The process has one pace for each host. The
 * transport of `polite-crawler/api` sends over the `fetch` of the module.
 */

import { ApiError, fetchTransport, send, statusLine, type Exchange, type FetchLike, type Pace, type Reply, type Transport } from "polite-crawler/api";
import { HostScheduler, realClock, type Clock } from "polite-crawler/politeness";
import { isHostRefusal, serverText } from "./service.js";

/** The headers of a response: a `Headers` of `fetch`, or a record with names in lowercase. */
export type GeoFetchHeaders =
  | { forEach(callback: (value: string, name: string) => void): void }
  | Readonly<Record<string, string | readonly string[]>>;

/** The response of a `GeoFetch`: the parts of a `Response` that the procedures use. */
export interface GeoFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly statusText?: string | undefined;
  /** The headers of the response. A `FetchJson` has none: then the pace does not see `Retry-After`. */
  readonly headers?: GeoFetchHeaders | undefined;
  json(): Promise<unknown>;
  /** The body as text. Without it, the transport reads the body with `json()`. */
  text?(): Promise<string>;
  /** A request of `geoSend` with `read: "bytes"` reads the body with this member, for example an image. */
  arrayBuffer?(): Promise<ArrayBuffer>;
}

/**
 * The `fetch` of the module. The global `fetch` and `createHostFetch()` of `@procedures/http` have
 * each member, but `createHostFetch()` has no `arrayBuffer()`. A `FetchJson` is sufficient for
 * each procedure. With the headers, the pace also obeys the `Retry-After` of a server.
 *
 * Only `geo.soilAtPoint` sends a `POST` with a body: a query that only reads. `createHostFetch()`
 * sends it only to a host of its option `readOnlyPost`.
 *
 * A fetch with a host policy can have the member `check`, as the fetch of `createHostFetch()` has.
 * `geoSend` starts it before the pace, so a refusal takes no turn of the host.
 */
export type GeoFetch = ((
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal; timeoutMs?: number; redirect?: "manual"; method?: "POST"; body?: string }
) => Promise<GeoFetchResponse>) & {
  /**
   * This method examines a URL with the host policy of the fetch, and sends nothing. It throws the
   * refusal that the fetch throws, and nothing for each other fault. The signal of the call stops an examination that waits.
   * `timeoutMs` is the time limit of the request, and the examination ends before it.
   */
  readonly check?: ((url: string, init?: { readonly method?: "GET" | "POST" | undefined; readonly signal?: AbortSignal | undefined; readonly timeoutMs?: number | undefined }) => Promise<void>) | undefined;
};

/** The User-Agent of the transport. Each exchange of this package sends its own User-Agent, from the input. */
const TRANSPORT_AGENT = "@procedures/geo";

/** This function calls the callback for each header of a response. */
function eachHeader(headers: GeoFetchHeaders | undefined, callback: (value: string, name: string) => void): void {
  if (headers === undefined) return;
  if (typeof headers.forEach === "function") {
    (headers as { forEach(callback: (value: string, name: string) => void): void }).forEach(callback);
    return;
  }
  for (const [name, value] of Object.entries(headers as Readonly<Record<string, string | readonly string[]>>)) {
    callback(typeof value === "string" ? value : value.join(", "), name.toLowerCase());
  }
}

/** This function gives the refusal of a method that the fetch of the module does not send, or `undefined`. */
function methodRefusal(method: string, readOnlyPost: boolean): ApiError | undefined {
  if (method === "GET" || (method === "POST" && readOnlyPost)) return undefined;
  return new ApiError(`The fetch of @procedures/geo sends only GET requests, and a POST only for a query that only reads, not ${method}`);
}

/**
 * This function gives a `FetchLike` of `polite-crawler/api` over the `fetch` of the module. It
 * sends GET requests. With `readOnlyPost`, it also sends a POST with its body: the caller tells that
 * the POST only reads, for example the query of `geo.soilAtPoint`. A fetch with a host policy keeps
 * its policy, and its own rules for redirects. The response gives `arrayBuffer()` when the response
 * of the fetch has it, so an exchange with `read: "bytes"` gets the bytes of the body.
 *
 * @param readOnlyPost - True when each POST of the transport only reads. The default is false: no POST.
 * @param timeoutMs - The time limit that the signal of each request has. A fetch with a host policy ends its lookups before it.
 */
export function fetchLikeOf(fetch: GeoFetch, readOnlyPost = false, timeoutMs?: number): FetchLike {
  return async (url, init) => {
    const post = init.method === "POST" && readOnlyPost;
    const refusal = methodRefusal(init.method, readOnlyPost);
    if (refusal !== undefined) throw refusal;
    const response = await fetch(url, {
      headers: { ...init.headers },
      signal: init.signal,
      redirect: init.redirect,
      ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      ...(post ? { method: "POST" as const, ...(init.body !== undefined ? { body: init.body } : {}) } : {}),
    });
    // A `FetchJson` has only json(): the transport then reads the body as JSON text, as `geo.geocode` and `geo.route` did before the pace
    const json = response.json;
    const text: () => Promise<string> =
      typeof response.text === "function" ? response.text : async () => JSON.stringify(await json.call(response)) ?? "";
    const arrayBuffer = response.arrayBuffer;
    return {
      status: response.status,
      statusText: response.statusText ?? "",
      headers: { forEach: (callback) => eachHeader(response.headers, callback) },
      text: () => text.call(response),
      // send() of polite-crawler reads the bytes with arrayBuffer(), and gives an ApiError when the response has no arrayBuffer()
      ...(typeof arrayBuffer === "function" ? { arrayBuffer: () => arrayBuffer.call(response) } : {}),
    };
  };
}

/**
 * This function gives the transport of one call: the `fetch` of the module, with a time limit.
 *
 * @param readOnlyPost - True when each POST of the call only reads (`fetchLikeOf`). The default is false: no POST.
 */
export function geoTransport(fetch: GeoFetch, timeoutMs: number, readOnlyPost = false): Transport {
  return fetchTransport({ userAgent: TRANSPORT_AGENT, timeoutMs, fetch: fetchLikeOf(fetch, readOnlyPost, timeoutMs) });
}

let processPace: Pace | undefined;

/**
 * This function makes a pace: one scheduler that keeps one request in progress for each host, and
 * a rest between two requests. A test gives a test clock. The default is the real clock.
 */
export function createGeoPace(clock: Clock = realClock): Pace {
  return { scheduler: new HostScheduler(clock, 4), now: () => clock.now() };
}

/**
 * This function gives the pace of the process (`createGeoPace` on the real clock). Each module of
 * this package without its own pace uses it. The first call makes it.
 */
export function geoPace(): Pace {
  processPace ??= createGeoPace();
  return processPace;
}

/** The settings of one call of a map data procedure: the `fetch` and the pace of the module, and the signal of the call. */
export interface MapDataContext {
  readonly fetch: GeoFetch;
  readonly pace: Pace;
  readonly signal?: AbortSignal | undefined;
}

/** One request of a map data procedure. */
export interface GeoRequest {
  /** The name of the server in the errors, for example `Overpass API`. */
  readonly source: string;
  /** The text that tells what the request asks for, in the errors. */
  readonly what: string;
  readonly exchange: Exchange;
  /** The time limit of the transport, in milliseconds. */
  readonly timeoutMs: number;
  /** The largest number of sends when the answer has a status of `TRANSIENT_STATUSES`. The default is `DEFAULT_ATTEMPTS`. */
  readonly attempts?: number | undefined;
  /** True when the exchange is a POST that only reads, for example the query of `geo.soilAtPoint`. The default is false: a POST fails. */
  readonly readOnlyPost?: boolean | undefined;
  /**
   * True when the caller gives the server, for example the URL of a layer. Then a 401 or a 403 is the answer of one
   * resource, and it does not stop the other calls to that host. The default is false: the pace stops the host for one hour.
   */
  readonly givenHost?: boolean | undefined;
  /**
   * The URL for the span of the request, when the path of the URL has the points of a person. It has the same origin
   * as the URL of the exchange. The default is the URL of the exchange. The span never has the query.
   */
  readonly spanUrl?: string | undefined;
}

/** These statuses tell that the server is busy for a time: 429, 502, 503 and 504. The pace parks the host after each of them. */
export const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([429, 502, 503, 504]);

/** The number of sends of a request when its answers have a transient status, if the request gives no number. */
export const DEFAULT_ATTEMPTS = 3;

/**
 * This function sends one request at the pace of its host, and gives the reply. A refusal of the
 * host policy (an `InvocationError` with the code `FORBIDDEN`) keeps its code and its reason.
 *
 * - Before the pace, the function examines the method and, with `check` of the fetch, the host
 *   policy. A refusal then takes no turn of the host: it does not wait, and the host gets no rest.
 * - When the answer has a status of `TRANSIENT_STATUSES`, the function sends the request again, up
 *   to `attempts` sends. The pace parks the host before each new send: for the `Retry-After` of the
 *   server, or for a backoff with jitter.
 * - After the last send, the function gives the last reply, with its status.
 *
 * @throws ApiError when the request gets no answer, or when the pace stops the host.
 * @throws RangeError when `attempts` is not a whole number from 1.
 */
export async function geoSend(context: MapDataContext, request: GeoRequest): Promise<Reply> {
  let refusal: unknown;
  const fetch: GeoFetch = async (url, init) => {
    try {
      return await context.fetch(url, init);
    } catch (error) {
      // send() of polite-crawler gives a new ApiError for an error of the transport, with no cause
      if (isHostRefusal(error)) refusal = error;
      throw error;
    }
  };
  const { source, what, exchange } = request;
  const attempts = request.attempts ?? DEFAULT_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1) throw new RangeError("The number of attempts is not a whole number from 1");
  const readOnlyPost = request.readOnlyPost === true;
  // A refused request takes no turn of the host: the checks come before the pace
  const methodError = methodRefusal(exchange.method, readOnlyPost);
  if (methodError !== undefined) throw methodError;
  await context.fetch.check?.(exchange.url, { method: exchange.method === "POST" ? "POST" : "GET", signal: context.signal, timeoutMs: request.timeoutMs });
  const sender = geoTransport(fetch, request.timeoutMs, readOnlyPost);
  // send() of polite-crawler writes the URL of its exchange in the span, so it gets the URL with no points
  const transport: Transport = request.spanUrl === undefined ? sender : (traced, signal) => sender({ ...traced, url: exchange.url }, signal);
  const traced = request.spanUrl === undefined ? exchange : { ...exchange, url: request.spanUrl };
  const pace: Pace = request.givenHost === true ? { ...context.pace, policy: { blockedStopMs: 0, ...context.pace.policy } } : context.pace;
  const host = new URL(exchange.url).host;
  try {
    for (let attempt = 1; ; attempt += 1) {
      const { reply } = await send(pace, transport, { source, host, what, exchange: traced }, context.signal);
      if (attempt >= attempts || !TRANSIENT_STATUSES.has(reply.status)) return reply;
    }
  } catch (error) {
    throw refusal ?? error;
  }
}

/** The options of `answerJson`. */
export interface AnswerJsonOptions {
  /** True when the error has the text of the server. The text can have a part of the query. The default is false. */
  readonly withServerText?: boolean | undefined;
}

/**
 * This function gives the body of an answer as JSON.
 *
 * @throws Error when the status is not 200, or when the body is not JSON.
 */
export function answerJson(reply: Reply, source: string, options: AnswerJsonOptions = {}): unknown {
  if (reply.status !== 200) {
    const text = options.withServerText === true ? serverText(reply.body) : "";
    throw new Error(`${source} gave ${statusLine(reply)}${text === "" ? "" : `: ${text}`}`);
  }
  try {
    return JSON.parse(reply.body) as unknown;
  } catch (error) {
    throw new Error(`${source} gave a body that is not JSON`, { cause: error });
  }
}
