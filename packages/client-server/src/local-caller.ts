/**
 * `@procedures/peer/local-caller`: the check of a local caller, a process on this computer that is not a browser and not a proxy.
 *
 * It is for a route that a local program calls with no token, for example a hook of a tool. The check reads only the
 * credentials of the request: its headers and the connection of its socket (`credentials.connection` of `@procedures/client`).
 * The connection comes from the socket, not from a header.
 *
 * 1. The TCP peer must be on the loopback address. A proxy on this computer, for example `tailscale serve`, passes this step.
 * 2. The `Host` header must be a loopback name. A request through a proxy usually has the public name.
 * 3. The request must have no header of a browser or a proxy. A browser always sends `Sec-Fetch-*` or `Origin`.
 *    The `fetch` of Node.js also sends `Sec-Fetch-Mode`. Only a route with the option `nodeFetch` lets this one header pass.
 *
 * The check knows the headers of common proxies only. A proxy on this computer that writes its own `Host` header and adds no header
 * passes the check. Thus a route behind a proxy needs a token.
 */

import { hostNameOf, isLoopbackAddress, isLoopbackHost, type Credentials, type RequestConnection } from "@procedures/client";

/** The headers that a browser or a proxy adds, by their full name. A command-line client has none of them. */
export const REFUSED_HEADERS: readonly string[] = Object.freeze([
  "origin",
  "referer",
  "cookie",
  "forwarded",
  "via",
  "x-forwarded",
  "x-real-ip",
  "x-client-ip",
  "x-cluster-client-ip",
  "true-client-ip",
  "fastly-client-ip",
  "fly-client-ip",
  "x-original-forwarded-for",
  "x-amzn-trace-id",
  "cdn-loop",
]);

/** The starts of the names of the other headers that a browser or a proxy adds. `tailscale serve` adds `Tailscale-*`, and Cloudflare adds `Cf-*`. */
export const REFUSED_PREFIXES: readonly string[] = Object.freeze(["sec-fetch-", "tailscale-", "x-forwarded-", "cf-", "x-envoy-"]);

/** The header that the `fetch` of Node.js adds to each request to a loopback address. It has no `Origin` and no other `Sec-Fetch-*` header. */
export const NODE_FETCH_HEADER: string = "sec-fetch-mode";

/** The options of the check of a local caller. */
export interface LocalOptions {
  /**
   * True: the header `Sec-Fetch-Mode` passes, so a caller can use the `fetch` of Node.js. Give it only to a route whose
   * request has a proof of its own, for example a signature. Each other header of a browser or a proxy still gives a refusal.
   */
  readonly nodeFetch?: boolean | undefined;
}

/** The parts of the credentials of a request that the check reads. */
export interface LocalFacts extends Pick<Credentials, "connection"> {
  /** The headers, as `credentials.headers` of a procedure or as `headers` of a request of Node.js */
  readonly headers?: Readonly<Record<string, unknown>> | undefined;
}

/** This function tells if the TCP peer of a connection is on the loopback address: `127.0.0.0/8`, `::1`, or IPv4 in IPv6. */
export function isLoopbackPeer(connection: RequestConnection | undefined): boolean {
  return isLoopbackAddress(connection?.remoteAddress);
}

/**
 * This function gives a header of a browser or a proxy in the headers, or `undefined`. The names of `REFUSED_HEADERS`
 * come first, in their sequence. Then the first name in alphabetical sequence with a refused start. The names are lower case.
 * With the option `nodeFetch`, the header `Sec-Fetch-Mode` is not in the result.
 */
export function refusedHeader(headers: Readonly<Record<string, unknown>>, options: LocalOptions = {}): string | undefined {
  const names = Object.keys(headers)
    .map((name) => name.toLowerCase())
    .filter((name) => options.nodeFetch !== true || name !== NODE_FETCH_HEADER);
  const exact = REFUSED_HEADERS.find((name) => names.includes(name));
  if (exact !== undefined) return exact;
  return names.filter((name) => REFUSED_PREFIXES.some((prefix) => name.startsWith(prefix))).sort()[0];
}

/**
 * This function gives the reason to refuse a request as a request of a local caller, or null when the check passes.
 * The reason is a part of a sentence, for example `the caller is not on this computer`.
 */
export function localRefusal(facts: LocalFacts, options: LocalOptions = {}): string | null {
  if (!isLoopbackPeer(facts.connection)) return "the caller is not on this computer";
  return headerRefusal(facts.headers ?? {}, options);
}

/**
 * This function gives the reason to refuse the headers of a request, or null. It does steps 2 and 3 of the check of a local caller,
 * with no check of the peer. The `Host` header must be a loopback name, and the request must have no header of a browser or a proxy.
 * It is for a listener whose peer is a relay on a different computer, with a proof of its own. The relay sends the `Host` header of
 * its own local caller.
 */
export function headerRefusal(headers: Readonly<Record<string, unknown>>, options: LocalOptions = {}): string | null {
  const host = headers["host"];
  if (!isLoopbackHost(hostNameOf(typeof host === "string" ? host : undefined))) return "the Host header is not 127.0.0.1 or localhost";
  const header = refusedHeader(headers, options);
  return header === undefined ? null : `the request has the header ${header}`;
}
