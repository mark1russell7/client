/**
 * A `fetch` for GET and HEAD requests that goes through the host policy (audit pass 2, O55).
 * It also sends a POST that only reads, to a host that the options name.
 *
 * A procedure of another package uses this function in place of the global `fetch` for a URL of
 * its caller. `weather.forecast` uses it, and so do the modules of `@procedures/geo` and
 * `@procedures/ics` that a host makes with it. The request has the same checks as `http.request`:
 *
 * - The host of the URL and of each redirect must pass the host policy. The default policy
 *   refuses loopback, private, link-local and the other special addresses.
 * - The connection uses only the addresses that passed the check (DNS rebinding).
 * - The body of the response has the size limit of the settings.
 * - A `HEAD` request reads only the headers. Thus a caller that needs the headers of a large page,
 *   for example for `frameRefusal`, does not read its body.
 *
 * - A POST goes only to a host of `readOnlyPost`: a service that takes a query only in the body of
 *   a POST, for example USDA Soil Data Access. The default list is empty, so the default fetch sends no POST.
 *   A POST follows no redirect: the response of a redirect is the result.
 *
 * A refusal is `FORBIDDEN` with the reason `host-not-allowed` (`isHostNotAllowed`). When the
 * signal of the caller aborts, the function throws the reason of the signal, as `fetch` does.
 */

import { InvocationError } from "@procedures/client";
import type { HttpModuleOptions } from "./module.js";
import { httpSettings } from "./module.js";
import { untilAborted, withCause } from "./faults.js";
import { checkHost, hostNotAllowed, hostOf, isHostNotAllowed, MAX_LOOPBACK_WAIT_MS, parseHostEntry, portOf, urlListed } from "./policy.js";
import { httpRequest } from "./procedures/http/request.js";

/** The time before the limit of the caller that the new lookups keep free, in milliseconds. */
const LOOKUP_MARGIN_MS = 1_000;

/** The longest time of a request of `http.request`: the limits of the caller are the real ones. */
const LONGEST_MS = 86_400_000;

/** The options of one request. */
export interface HostFetchInit {
  /**
   * The method of the request. The default is `GET`. A `POST` goes only to a host of
   * `readOnlyPost` of the options.
   */
  readonly method?: "GET" | "HEAD" | "POST" | undefined;
  /** The headers of the request. */
  readonly headers?: Readonly<Record<string, string>> | undefined;
  /** The body of a `POST`, as text. The headers give its type, for example `content-type: application/json`. */
  readonly body?: string | undefined;
  /** The signal that stops the request. */
  readonly signal?: AbortSignal | undefined;
  /**
   * The time limit of the whole request, in milliseconds. At this time the fetch throws a `TimeoutError`, as a request with
   * `AbortSignal.timeout()` does. The new lookups after a loopback answer end before it, so the caller gets the refusal and not a
   * time-out. The default is no limit.
   */
  readonly timeoutMs?: number | undefined;
}

/** The options of `createHostFetch()`: the options of `createHttpModule()`, and the hosts of a POST that only reads. */
export interface HostFetchOptions extends HttpModuleOptions {
  /**
   * The hosts that take a POST that only reads, for example `sdmdataaccess.sc.egov.usda.gov`.
   * An entry is a host name or an IP address, with a port or without one (each port). It has no
   * wildcard and no range: each host is a rule of its own. The default is no host. The host
   * policy examines a host of this list as it examines each other host.
   */
  readonly readOnlyPost?: readonly string[] | undefined;
}

/** The response of a request: the parts of a `Response` of `fetch` that the procedures use. */
export interface HostFetchResponse {
  readonly ok: boolean;
  readonly status: number;
  /** The URL of the response: the last URL after the redirects. */
  readonly url: string;
  /** The headers of the response, with names in lowercase. `set-cookie` is a list. Another header that repeats is one text, with a comma between its values. */
  readonly headers: Readonly<Record<string, string | readonly string[]>>;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

/**
 * This function examines a URL and a method with the host policy of a `HostFetch`, and sends no
 * request. It throws the `FORBIDDEN` refusal that the fetch throws. For each other fault, for
 * example a host with no address, it throws nothing: the fetch gives that error.
 *
 * A caller with a pace examines a URL before it takes a turn of the host. Thus a refusal does not wait for a turn, and the host gets no rest.
 * The new lookups after a loopback answer are a part of the check. The signal of `init` stops them, and the check then throws its reason.
 */
export type HostFetchCheck = (url: string, init?: Pick<HostFetchInit, "method" | "signal" | "timeoutMs">) => Promise<void>;

/**
 * A `fetch` for GET and HEAD requests, and for a POST that only reads, through the host policy. The
 * fetch of `createHostFetch()` has the member `check`. Another `HostFetch` can have no `check`.
 */
export type HostFetch = ((url: string, init?: HostFetchInit) => Promise<HostFetchResponse>) & {
  readonly check?: HostFetchCheck | undefined;
};

/** The procedure of the refusals of `createHostFetch()`: the refusals of `http.request`. */
const REQUEST_PATH = ["http", "request"];

/**
 * This function gives a `fetch` for GET and HEAD requests through the host policy of the options. The
 * options are the options of `createHttpModule()`. Without options, the policy is the default
 * policy: each public host, and no other host. A POST goes only to a host of `readOnlyPost`. A bad
 * entry of `allow` or of `readOnlyPost` throws here.
 *
 * - The fetch throws `FORBIDDEN` with the reason `host-not-allowed` for a POST to a host that is not in `readOnlyPost`.
 * - The fetch throws an `Error` for a body with a method other than POST.
 * - The member `check` examines a URL with the same rules, and sends nothing (`HostFetchCheck`).
 *
 * ```ts
 * const forecast = createWeatherModule({ fetch: createHostFetch({ allow: ["localhost:8080"] }) });
 * const soil = createGeoModule({ fetch: createHostFetch({ readOnlyPost: ["sdmdataaccess.sc.egov.usda.gov"] }) });
 * ```
 */
export function createHostFetch(options: HostFetchOptions = {}): HostFetch & { readonly check: HostFetchCheck } {
  const settings = httpSettings(options);
  const postEntries = (options.readOnlyPost ?? []).map((entry) => parseHostEntry(entry, "readOnlyPost"));
  /** This function refuses a POST to a host that is not in `readOnlyPost`. */
  const checkPost = (target: URL): void => {
    if (urlListed(postEntries, target)) return;
    throw hostNotAllowed(REQUEST_PATH, `the host ${hostOf(target)}:${portOf(target)} takes no POST: it is not in readOnlyPost of createHostFetch`);
  };
  const check: HostFetchCheck = async (url, init = {}) => {
    let target: URL;
    try {
      target = new URL(url);
    } catch {
      return;
    }
    if (target.protocol !== "http:" && target.protocol !== "https:") return;
    if (init.method === "POST") checkPost(target);
    try {
      // A look-up of the DNS has no signal: the abort ends the wait
      await untilAborted(checkHost(settings.policy, target, REQUEST_PATH, "the URL", { signal: init.signal, remainingMs: init.timeoutMs }), init.signal);
    } catch (error) {
      if (init.signal?.aborted) throw init.signal.reason;
      if (isHostNotAllowed(error)) throw error;
    }
  };
  const hostFetch = async (url: string, init: HostFetchInit = {}): Promise<HostFetchResponse> => {
    const method = init.method ?? "GET";
    if (init.body !== undefined && method !== "POST") throw new Error(`A ${method} request of createHostFetch has no body: a body needs the method POST`);
    if (method === "POST") {
      let target: URL;
      try {
        target = new URL(url);
      } catch (error) {
        throw new Error(`The URL ${JSON.stringify(url)} of the POST is not a URL`, { cause: error });
      }
      checkPost(target);
    }
    const { policy } = settings;
    const { loopbackWaitMs = MAX_LOOPBACK_WAIT_MS } = policy;
    // The least wait is 1 ms: with 0, the check writes no telemetry of a loopback answer
    const waitMs = init.timeoutMs === undefined ? loopbackWaitMs : Math.min(loopbackWaitMs, Math.max(1, init.timeoutMs - LOOKUP_MARGIN_MS));
    const limitMs = init.timeoutMs === undefined ? undefined : Math.min(LONGEST_MS, Math.max(1, init.timeoutMs));
    let output;
    try {
      output = await httpRequest(
        {
          url,
          method,
          ...(init.headers !== undefined ? { headers: { ...init.headers } } : {}),
          ...(init.body !== undefined ? { body: init.body } : {}),
          // A POST stays on its host: the fetch gives the response of a redirect, and does not follow it
          ...(method === "POST" ? { redirect: "manual" as const } : {}),
          responseType: "text",
          timeoutMs: limitMs ?? LONGEST_MS,
        },
        { signal: init.signal },
        { ...settings, policy: { ...policy, loopbackWaitMs: waitMs } },
      );
    } catch (error) {
      if (init.signal?.aborted) throw init.signal.reason;
      // The signal of AbortSignal.timeout() gives this error: a caller reads one kind of time-out
      if (limitMs !== undefined && error instanceof InvocationError && error.code === "TIMEOUT") {
        throw withCause(new DOMException(`The request took more than ${limitMs} ms (timeoutMs)`, "TimeoutError"), error);
      }
      throw error;
    }
    const text = typeof output.body === "string" ? output.body : "";
    return {
      ok: output.ok,
      status: output.status,
      url: output.url,
      headers: output.headers,
      text: async () => text,
      json: async () => JSON.parse(text) as unknown,
    };
  };
  return Object.assign(hostFetch, { check });
}
