/**
 * The polite requests of the map data procedures. The process has one pace for each host. The
 * transport of `polite-crawler/api` sends over the `fetch` of the module.
 */

import { InvocationError } from "@procedures/client/browser";
import { ApiError, fetchTransport, send, statusLine, type Exchange, type FetchLike, type Pace, type Reply, type Transport } from "polite-crawler/api";
import { HostScheduler, realClock, type Clock } from "polite-crawler/politeness";
import { answerError } from "./answer-error.js";
import { GEO_REQUEST_METRIC, GEO_WAIT_METRIC, geoTelemetry } from "./telemetry.js";

/** The headers of a response: a `Headers` of `fetch`, or a record with names in lowercase. */
export type GeoFetchHeaders =
  | { forEach(callback: (value: string, name: string) => void): void }
  | Readonly<Record<string, string | readonly string[]>>;

/** The response of a `GeoFetch`: the parts of a `Response` that the procedures use. */
export interface GeoFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  readonly statusText?: string | undefined;
  /** The map data procedures read the headers, for example `Retry-After`. */
  readonly headers?: GeoFetchHeaders | undefined;
  json(): Promise<unknown>;
  /** The map data procedures read the body as text. */
  text?(): Promise<string>;
  /** A request of `geoSend` with `read: "bytes"` reads the body with this member, for example an image. */
  arrayBuffer?(): Promise<ArrayBuffer>;
  /** The body as a stream of bytes, as the `Response` of `fetch` has it. The transport then stops at the limit of the body, during the read. */
  readonly body?: Awaited<ReturnType<FetchLike>>["body"];
}

/**
 * The `fetch` of the module. The global `fetch` and `createHostFetch()` of `@procedures/http` have
 * each member, but `createHostFetch()` has no `arrayBuffer()`. A `FetchJson` is sufficient for
 * `geo.geocode` and `geo.route`. The map data procedures also need `text()` and the headers.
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
 * of the fetch has it, so an exchange with `read: "bytes"` gets the bytes of the body. It gives the stream
 * `body` too, so a body above the limit stops during the read, and the memory of the process has a limit.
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
      ...(response.body !== undefined && response.body !== null ? { body: response.body } : {}),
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
  /** The time limit of the full call, in milliseconds: the check, the queue and the rest of the host, each send and the body. */
  readonly timeoutMs: number;
  /** The time limit of one send, in milliseconds, when it is less than the time that is left. The default is the time that is left. */
  readonly sendTimeoutMs?: number | undefined;
  /** The largest number of sends when the answer has a status of `TRANSIENT_STATUSES`. The default is `DEFAULT_ATTEMPTS`. */
  readonly attempts?: number | undefined;
  /** True when the exchange is a POST that only reads, for example the query of `geo.soilAtPoint`. The default is false: a POST fails. */
  readonly readOnlyPost?: boolean | undefined;
}

/** These statuses tell that the server is busy for a time: 429, 502, 503 and 504. The pace parks the host after each of them. */
export const TRANSIENT_STATUSES: ReadonlySet<number> = new Set([429, 502, 503, 504]);

/** The number of sends of a request when its answers have a transient status, if the request gives no number. */
export const DEFAULT_ATTEMPTS = 3;

/**
 * A host that gives no answer in this time has a fault, and the pace counts it. A shorter time limit is a choice of one caller. It stops
 * only that call: the pace does not count it, so the host stays open for the other callers.
 */
export const HOST_FAULT_MS = 5_000;

/** A User-Agent that a server can read: printable ASCII, with no space at an end. */
const HEADER_TEXT = /^[!-~](?:[ -~]*[!-~])?$/;

/** This function gives the refusal of a header that `fetch` cannot send, or `undefined`. */
function headerRefusal(headers: Readonly<Record<string, string>>): ApiError | undefined {
  for (const [name, value] of Object.entries(headers)) {
    try {
      new Headers([[name, value]]);
    } catch {
      return new ApiError(`The header ${JSON.stringify(name)} has a name or a value that HTTP does not permit`);
    }
    if (name.toLowerCase() === "user-agent" && !HEADER_TEXT.test(value)) return new ApiError("The User-Agent is not a text of printable ASCII characters with no space at an end");
  }
  return undefined;
}

/**
 * This function sends one request at the pace of its host, and gives the reply. A refusal of the
 * host policy (an `InvocationError` with the code `FORBIDDEN`) keeps its code and its reason.
 *
 * - Before the pace, the function examines the method, the headers and, with `check` of the fetch, the host
 *   policy. A refusal then takes no turn of the host: it does not wait, and the host gets no rest.
 * - `timeoutMs` is the limit of the full call: the check, the queue, each send and each rest. A time limit that ends
 *   before the host had `HOST_FAULT_MS` for its answer does not count as a fault of the host.
 * - When the answer has a status of `TRANSIENT_STATUSES`, the function sends the request again, up
 *   to `attempts` sends. The pace parks the host before each new send: for the `Retry-After` of the
 *   server, or for a backoff with jitter. When the rest does not fit in the time that is left, the function gives the
 *   reply that it has, and does not wait.
 * - After the last send, the function gives the last reply, with its status.
 *
 * @throws ApiError when the request gets no answer in the time limit, or when the pace stops the host.
 * @throws RangeError when `attempts` is not a whole number from 1.
 */
export async function geoSend(context: MapDataContext, request: GeoRequest): Promise<Reply> {
  const { source, what, exchange, timeoutMs } = request;
  const { pace } = context;
  const attempts = request.attempts ?? DEFAULT_ATTEMPTS;
  if (!Number.isInteger(attempts) || attempts < 1) throw new RangeError("The number of attempts is not a whole number from 1");
  const readOnlyPost = request.readOnlyPost === true;
  // A refused request takes no turn of the host: the checks come before the pace
  const early = methodRefusal(exchange.method, readOnlyPost) ?? headerRefusal(exchange.headers);
  if (early !== undefined) throw early;
  const host = new URL(exchange.url).host;
  let refusal: InvocationError | undefined;
  const fetch: GeoFetch = async (url, init) => {
    try {
      return await context.fetch(url, init);
    } catch (error) {
      // send() of polite-crawler gives a new ApiError for an error of the transport, with no cause
      if (error instanceof InvocationError && error.code === "FORBIDDEN") refusal = error;
      throw error;
    }
  };

  const end = pace.now() + timeoutMs;
  const late = `no answer in ${Math.ceil(timeoutMs / 1000)} s`;
  // The pace sees the signal `call`: after its abort, the pace does not count the request. It does not see `exchangeStop`.
  const callStop = new AbortController();
  const exchangeStop = new AbortController();
  let hostHasTime = false;
  const timer = setTimeout(() => {
    if (hostHasTime) exchangeStop.abort(new Error(late));
    else callStop.abort(new ApiError(`${source} gave no answer to ${what}: ${late}`));
  }, timeoutMs);
  const call = context.signal === undefined ? callStop.signal : AbortSignal.any([context.signal, callStop.signal]);

  let queued = 0;
  const transport: Transport = async (sent, signal) => {
    const attributes: Record<string, string | number> = { "server.address": host };
    geoTelemetry.recordDuration(GEO_WAIT_METRIC, queued, attributes);
    const left = end - pace.now();
    // An ApiError takes no rest of the host, and the pace does not count it
    if (left <= 0) throw new ApiError(`${source} gave no answer to ${what}: ${late}`);
    hostHasTime = left >= HOST_FAULT_MS;
    const sendMs = Math.min(left, request.sendTimeoutMs ?? left);
    const started = geoTelemetry.startedAt();
    try {
      const both = AbortSignal.any([...(signal === undefined ? [] : [signal]), exchangeStop.signal]);
      // The timer of this call ends the exchange at the limit of the call. The transport ends it at the limit of one send.
      const limit = sendMs < left ? sendMs : left + 1_000;
      const reply = await fetchTransport({ userAgent: TRANSPORT_AGENT, timeoutMs: limit, fetch: fetchLikeOf(fetch, readOnlyPost, sendMs) })(sent, both);
      attributes["http.response.status_code"] = reply.status;
      if (reply.status >= 400) attributes["error.type"] = String(reply.status);
      return reply;
    } catch (error) {
      attributes["error.type"] = exchangeStop.signal.aborted || callStop.signal.aborted ? "timeout" : geoTelemetry.errorTypeOf(error);
      throw exchangeStop.signal.aborted ? exchangeStop.signal.reason : error;
    } finally {
      hostHasTime = false;
      geoTelemetry.recordDuration(GEO_REQUEST_METRIC, started, attributes);
    }
  };

  // A call in the queue of a busy host gets its turn late, so the end of the time does not wait for that turn
  const ended = new Promise<never>((_resolve, reject) => call.addEventListener("abort", () => reject(call.reason as Error), { once: true }));
  ended.catch(() => undefined);
  let last: Reply | undefined;
  try {
    await Promise.race([context.fetch.check?.(exchange.url, { method: exchange.method === "POST" ? "POST" : "GET", signal: call, timeoutMs }), ended]);
    for (let attempt = 1; ; attempt += 1) {
      queued = geoTelemetry.startedAt();
      const { reply, classified } = await Promise.race([send(pace, transport, { source, host, what, exchange }, call), ended]);
      if (attempt >= attempts || !TRANSIENT_STATUSES.has(reply.status)) return reply;
      if ((classified.retryAfterMs ?? 0) >= end - pace.now()) return reply;
      last = reply;
    }
  } catch (error) {
    if (refusal !== undefined) throw refusal;
    if (context.signal?.aborted === true) throw error;
    const over = callStop.signal.aborted || pace.now() >= end;
    // The time ended in the rest after a busy answer: that answer tells more than the time limit
    if (over && last !== undefined) return last;
    throw callStop.signal.aborted ? callStop.signal.reason : error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * This function gives the body of an answer as JSON.
 *
 * @param secrets - The texts of the caller that the error must not have, for example an address.
 * @throws GeoAnswerError when the status is not 200. Its message has the reason of the server, at most 300 characters.
 * @throws Error when the body is not JSON.
 */
export function answerJson(reply: Reply, source: string, secrets: readonly string[] = []): unknown {
  if (reply.status !== 200) throw answerError(reply, `${source} gave ${statusLine(reply)}`, secrets);
  try {
    return JSON.parse(reply.body) as unknown;
  } catch (error) {
    throw new Error(`${source} gave a body that is not JSON`, { cause: error });
  }
}
