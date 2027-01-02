/**
 * One HTTP exchange with the host check, the redirects and the limits (roadmap R38).
 *
 * The exchange uses `node:http` and `node:https`, not `fetch`: the connection must use the
 * addresses that the host check allowed. A `lookup` function gives those addresses to the socket,
 * so the DNS cannot give another address after the check (DNS rebinding). The exchange follows
 * each redirect itself and examines each new host. Each request gets its own connection.
 */

import { request as plainRequest, validateHeaderName, validateHeaderValue, type IncomingHttpHeaders, type ClientRequest, type IncomingMessage, type RequestOptions } from "node:http";
import { request as tlsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { finished, PassThrough, pipeline, type Readable, type Transform } from "node:stream";
import { createBrotliDecompress, createGunzip, createInflate, createInflateRaw } from "node:zlib";
import type { ProcedurePath } from "@procedures/client";
import { HttpError } from "./errors.js";
import { inputError, retryAfterMsOf } from "./faults.js";
import { checkHost, DEFAULT_HOST_POLICY, type AllowedTarget, type HostPolicy } from "./policy.js";
import type { CallScope } from "./scope.js";

/** One mebibyte. */
export const MIB: number = 1024 * 1024;

/** The default size limit of a response body and of a request body: 10 MiB. */
export const DEFAULT_MAX_BYTES: number = 10 * MIB;

/** The default size limit of one NDJSON line and of one server-sent event: 1 MiB. */
export const DEFAULT_ITEM_BYTES: number = MIB;

/** The default time of `http.request` and `http.json`: 30 seconds. */
export const DEFAULT_TIMEOUT_MS = 30_000;

/** The default number of redirects that a call follows. */
export const DEFAULT_MAX_REDIRECTS = 5;

/** The settings of a module: the host policy and the size limits of the host. */
export interface HttpSettings {
  readonly policy: HostPolicy;
  /** The largest body of a request, in bytes. */
  readonly maxRequestBytes: number;
  /** The largest body of a response, in bytes. An input can set a smaller limit. */
  readonly maxResponseBytes: number;
}

/** The settings of the default module: each public host, and 10 MiB for each body. */
export const DEFAULT_SETTINGS: HttpSettings = {
  policy: DEFAULT_HOST_POLICY,
  maxRequestBytes: DEFAULT_MAX_BYTES,
  maxResponseBytes: DEFAULT_MAX_BYTES,
};

/** The headers that each request gets, unless the input sets them. */
const DEFAULT_HEADERS: Readonly<Record<string, string>> = {
  "accept-encoding": "gzip, deflate, br",
  "user-agent": "@procedures/http",
};

/** What to do with a redirect. */
export type RedirectMode = "follow" | "manual" | "error";

/** How a request finds a dead host, also when its call has no time limit. */
export interface ConnectionChecks {
  /** The longest time to open the connection, with its TLS handshake, in milliseconds. */
  readonly connectTimeoutMs: number;
  /** The time without data before the first TCP keep-alive probe, in milliseconds. */
  readonly keepAliveMs: number;
}

/** The checks of each connection: the time to open is the one of the global `fetch`, and the keep-alive finds a host that goes away. */
export const CONNECTION_CHECKS: ConnectionChecks = { connectTimeoutMs: 10_000, keepAliveMs: 30_000 };

/** A request before the first exchange. */
export interface PreparedRequest {
  readonly url: URL;
  readonly method: string;
  /** The headers, with names in lowercase. */
  readonly headers: Record<string, string>;
  readonly body?: Buffer | undefined;
  readonly redirect: RedirectMode;
  readonly maxRedirects: number;
  /** The default is `CONNECTION_CHECKS`. */
  readonly checks?: ConnectionChecks | undefined;
}

/** The parts of a request that the procedures share. */
export interface RequestParts {
  readonly url: string;
  readonly method?: string | undefined;
  readonly headers?: Readonly<Record<string, string>> | undefined;
  readonly query?: Readonly<Record<string, QueryValue | readonly QueryValue[]>> | undefined;
  readonly redirect?: RedirectMode | undefined;
  readonly maxRedirects?: number | undefined;
}

/** A value of the query of a URL. */
export type QueryValue = string | number | boolean;

/** The response of an exchange. */
export interface Exchange {
  readonly response: IncomingMessage;
  /** The body without its content encoding (gzip, deflate or br). */
  readonly body: Readable;
  /** The content encoding that the body still has, because the package cannot decode it. */
  readonly encoding?: string | undefined;
  /** The URL of the response: the last URL after the redirects. */
  readonly url: string;
  /** The URLs of the redirects that the exchange followed. */
  readonly redirects: readonly string[];
  /** This function closes the connection. */
  close(): void;
}

/** The headers that a redirect to another origin removes, as `fetch` does. A `host` header of the input names only the first host. */
const ORIGIN_HEADERS = ["authorization", "cookie", "host", "proxy-authorization"];

/** The headers of the connection and of the framing of the body. Only the exchange sets them, as in `fetch`. */
const FRAMING_HEADERS = ["connection", "content-length", "keep-alive", "te", "trailer", "transfer-encoding", "upgrade"];

/** The headers without the names of a list. */
function withoutHeaders(headers: Readonly<Record<string, string>>, names: readonly string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).filter(([name]) => !names.includes(name)));
}

/** This function parses the URL of an input, and adds the query. Only `http:` and `https:` pass. */
export function urlOf(parts: RequestParts, path: ProcedurePath): URL {
  let url: URL;
  try {
    url = new URL(parts.url);
  } catch {
    throw new HttpError("BAD_URL", `${path.join(".")}: ${JSON.stringify(parts.url)} is not a URL`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new HttpError("BAD_URL", `${path.join(".")}: the URL ${url.href} is not an http: or https: URL`);
  }
  const added = new URLSearchParams();
  for (const [key, value] of Object.entries(parts.query ?? {})) {
    for (const item of Array.isArray(value) ? value : [value]) added.append(key, String(item));
  }
  // url.searchParams would write the query of the URL again in another form, and a signed URL then fails
  if (added.size > 0) url.search = `${url.search}${/[?&]$|^$/.test(url.search) ? "" : "&"}${added.toString()}`;
  url.hash = "";
  return url;
}

/** The headers of an input with names in lowercase. A later name of the same header wins. */
export function headersOf(headers: Readonly<Record<string, string>> | undefined, defaults: Readonly<Record<string, string>> = {}): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(defaults)) out[name.toLowerCase()] = value;
  for (const [name, value] of Object.entries(headers ?? {})) out[name.toLowerCase()] = value;
  return out;
}

/** The bytes of a part of a URL without its percent codes. A bad code stays as text, as in `fetch`. */
function percentDecoded(text: string): Buffer {
  return Buffer.from(text.replace(/%([0-9a-f]{2})/gi, (_code, hex: string) => String.fromCharCode(parseInt(hex, 16))), "latin1");
}

/** This function throws `VALIDATION_ERROR` for a name or a value that a header cannot have. The message does not have the value. */
function checkHeaders(headers: Readonly<Record<string, string>>, path: ProcedurePath): void {
  for (const [name, value] of Object.entries(headers)) {
    try {
      validateHeaderName(name);
      validateHeaderValue(name, value);
    } catch (error) {
      throw inputError(path, `the header ${JSON.stringify(name)} is not correct: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

/** This function makes a request from the shared parts of an input. */
export function prepare(parts: RequestParts, path: ProcedurePath, settings: HttpSettings, extra: { headers?: Record<string, string>; body?: Buffer | undefined } = {}): PreparedRequest {
  const body = extra.body;
  if (body !== undefined && body.length > settings.maxRequestBytes) {
    throw new HttpError("REQUEST_TOO_LARGE", `${path.join(".")}: the body of the request has ${body.length} bytes, and the limit is ${settings.maxRequestBytes} bytes`);
  }
  const headers = headersOf(parts.headers, { ...DEFAULT_HEADERS, ...extra.headers });
  checkHeaders(headers, path);
  const url = urlOf(parts, path);
  if ((url.username !== "" || url.password !== "") && headers["authorization"] === undefined) {
    headers["authorization"] = `Basic ${Buffer.concat([percentDecoded(url.username), Buffer.from(":"), percentDecoded(url.password)]).toString("base64")}`;
  }
  url.username = "";
  url.password = "";
  return {
    url,
    method: (parts.method ?? "GET").toUpperCase(),
    headers,
    body,
    redirect: parts.redirect ?? "follow",
    maxRedirects: parts.maxRedirects ?? DEFAULT_MAX_REDIRECTS,
  };
}

/** The fields of an input that can have the body of its request. */
export interface BodyParts {
  /** A body of text. */
  readonly body?: string | undefined;
  /** A body of JSON. */
  readonly json?: unknown;
  /** A body of bytes in base64. */
  readonly bodyBase64?: string | undefined;
}

/** The body of a request, and the content type that it gets when the input gives none. */
export interface RequestBody {
  readonly bytes: Buffer;
  readonly type: string;
}

/** This function gives the body of an input, or undefined without one. `fields` names the fields of the procedure in the error for two bodies. */
export function bodyOf(parts: BodyParts, path: ProcedurePath, fields: string): RequestBody | undefined {
  const given = [parts.body, parts.json, parts.bodyBase64].filter((value) => value !== undefined).length;
  if (given > 1) throw inputError(path, `give only one of ${fields}`);
  if (parts.body !== undefined) return { bytes: Buffer.from(parts.body, "utf8"), type: "text/plain; charset=utf-8" };
  if (parts.json !== undefined) return { bytes: Buffer.from(JSON.stringify(parts.json), "utf8"), type: "application/json" };
  if (parts.bodyBase64 !== undefined) return { bytes: Buffer.from(parts.bodyBase64, "base64"), type: "application/octet-stream" };
  return undefined;
}

/** The method of a procedure that sends a GET or a POST: POST with a body, and GET without one. A GET with a body throws. */
export function getOrPost(method: "GET" | "POST" | undefined, body: RequestBody | undefined, path: ProcedurePath): "GET" | "POST" {
  if (method === "GET" && body !== undefined) throw inputError(path, "a GET request has no body: use the method POST");
  return method ?? (body !== undefined ? "POST" : "GET");
}

/** The parts of a stream request (`http.ndjson`, `http.sse`): GET, or POST with a body. */
export interface StreamRequestParts extends RequestParts {
  readonly method?: "GET" | "POST" | undefined;
  /** A body of text. */
  readonly body?: string | undefined;
  /** A body of JSON. */
  readonly json?: unknown;
}

/**
 * This function makes the request of a stream procedure. The method is POST with a body, and GET
 * without one. A body of JSON gets `content-type: application/json`, and a body of text gets
 * `text/plain`. A header of the input replaces these headers. Two bodies, or a GET with a body,
 * throw `VALIDATION_ERROR`.
 */
export function prepareStream(parts: StreamRequestParts, path: ProcedurePath, settings: HttpSettings, headers: Record<string, string>): PreparedRequest {
  const body = bodyOf(parts, path, "body and json");
  const method = getOrPost(parts.method, body, path);
  const extra = body === undefined ? headers : { ...headers, "content-type": body.type };
  return prepare({ ...parts, method }, path, settings, { headers: extra, body: body?.bytes });
}

/**
 * A `lookup` for the socket that gives only the addresses that the check allowed. The exchange and
 * the policy proxy (`proxy.ts`) use it.
 */
export function pinnedLookup(target: AllowedTarget): LookupFunction {
  return (_hostname, options, callback) => {
    const family = options.family === "IPv4" ? 4 : options.family === "IPv6" ? 6 : options.family;
    const addresses = family === 4 || family === 6 ? target.addresses.filter((entry) => entry.family === family) : target.addresses;
    const first = addresses[0];
    if (first === undefined) {
      const error = new Error(`No allowed address of ${target.hostname} has the family IPv${String(family)}`) as NodeJS.ErrnoException;
      error.code = "ENOTFOUND";
      callback(error, "", 4);
      return;
    }
    if (options.all) callback(null, addresses.map((entry) => ({ address: entry.address, family: entry.family })));
    else callback(null, first.address, first.family);
  };
}

/** This function ends a request whose connection does not open in time, and starts the keep-alive probes of its socket. */
function checkConnection(outgoing: ClientRequest, secure: boolean, origin: string, checks: ConnectionChecks): void {
  outgoing.once("socket", (socket) => {
    const late = (): void => {
      outgoing.destroy(Object.assign(new Error(`the connection to ${origin} did not open in ${checks.connectTimeoutMs} ms`), { code: "ETIMEDOUT" }));
    };
    const timer = setTimeout(late, checks.connectTimeoutMs);
    const open = (): void => clearTimeout(timer);
    socket.once(secure ? "secureConnect" : "connect", open);
    socket.once("close", open);
    socket.setKeepAlive(true, checks.keepAliveMs);
  });
}

/** This function sends one request to the checked target, and gives the response. */
function send(request: { url: URL; method: string; headers: Record<string, string>; body?: Buffer | undefined; checks?: ConnectionChecks | undefined }, target: AllowedTarget, scope: CallScope): Promise<IncomingMessage> {
  return new Promise((resolve, reject) => {
    const options: RequestOptions = {
      method: request.method,
      host: target.hostname,
      port: target.port,
      path: `${request.url.pathname}${request.url.search}`,
      headers: request.body === undefined ? request.headers : { ...request.headers, "content-length": String(request.body.length) },
      lookup: pinnedLookup(target),
      signal: scope.signal,
      // A connection of its own: a pooled socket could belong to another check
      agent: false,
    };
    const secure = request.url.protocol === "https:";
    const outgoing = (secure ? tlsRequest : plainRequest)(options, resolve);
    if (request.checks !== undefined) checkConnection(outgoing, secure, request.url.origin, request.checks);
    outgoing.on("error", reject);
    outgoing.end(request.body);
  });
}

function isRedirect(status: number): boolean {
  return status === 301 || status === 302 || status === 303 || status === 307 || status === 308;
}

/** The texts of `content-encoding` that name no encoding. Some servers send a charset there. */
const NO_ENCODING: ReadonlySet<string> = new Set(["", "identity", "none", "utf-8", "utf8"]);

/** The most encodings of one body. Each one can make the next one larger. */
const MAX_ENCODINGS = 5;

/** The decoders of a body, by the name of the encoding. Each one sees the first bytes of its input. */
const DECODERS: Readonly<Record<string, (first: Buffer) => Transform>> = {
  gzip: () => createGunzip(),
  "x-gzip": () => createGunzip(),
  // Some servers send deflate data without the zlib header, whose first byte has the method 8 in its low bits
  deflate: (first) => ((first[0]! & 0x0f) === 0x08 ? createInflate() : createInflateRaw()),
  br: () => createBrotliDecompress(),
};

/** A body after one decoder. The decoder starts at the first bytes: a body with no bytes stays empty, and is not a cut body. */
function decodedWith(source: Readable, decoder: (first: Buffer) => Transform): Readable {
  const out = new PassThrough();
  // An error of the source (an abort, a reset) reaches the reader of the decoded body
  out.on("error", () => undefined);
  const noBytes = finished(source, { writable: false }, (error) => {
    if (error) out.destroy(error);
    else out.end();
  });
  source.once("data", (first: Buffer) => {
    noBytes();
    source.pause();
    source.unshift(first);
    pipeline(source, decoder(first), out, () => undefined);
  });
  return out;
}

/** The body of a response without its content encodings, or the body as it is and the encodings when the package cannot decode one of them. */
function decodedBody(response: IncomingMessage, method: string): Pick<Exchange, "body" | "encoding"> {
  const status = response.statusCode ?? 0;
  if (method === "HEAD" || status === 204 || status === 304) return { body: response };
  const header = String(response.headers["content-encoding"] ?? "");
  const encodings = header.split(",").map((name) => name.trim().toLowerCase()).filter((name) => !NO_ENCODING.has(name));
  if (encodings.length > MAX_ENCODINGS || !encodings.every((name) => Object.hasOwn(DECODERS, name))) return { body: response, encoding: header };
  // The header has the encodings in the order of the server: the last one comes off first
  return { body: encodings.reduceRight<Readable>((body, name) => decodedWith(body, DECODERS[name]!), response) };
}

/** This function throws `BAD_ENCODING` for a body that still has a content encoding: its bytes are not the text that the caller reads. */
export function checkEncoding(opened: Exchange, path: ProcedurePath): void {
  if (opened.encoding === undefined) return;
  throw new HttpError("BAD_ENCODING", `${path.join(".")}: the body of the response has the content encoding ${JSON.stringify(opened.encoding)}, and the package cannot decode it`, opened.response.statusCode);
}

/** The result of a promise, or the error of the scope when the scope stops first. */
function untilStopped<T>(promise: Promise<T>, scope: CallScope): Promise<T> {
  if (scope.reason !== undefined) return Promise.reject(scope.error());
  return new Promise<T>((resolve, reject) => {
    const onStop = (): void => reject(scope.error());
    scope.signal.addEventListener("abort", onStop, { once: true });
    promise.then(
      (value) => {
        scope.signal.removeEventListener("abort", onStop);
        resolve(value);
      },
      (error: unknown) => {
        scope.signal.removeEventListener("abort", onStop);
        reject(error);
      },
    );
  });
}

/** The text of a header value: several values are joined with a comma. */
export function headerText(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value.join(", ") : value;
}

/**
 * This function sends a request, follows the redirects and gives the response. Each URL goes
 * through the host check before its connection. A refused host throws `FORBIDDEN` with the
 * reason `host-not-allowed`.
 */
export async function exchange(prepared: PreparedRequest, policy: HostPolicy, scope: CallScope): Promise<Exchange> {
  const request: PreparedRequest = { ...prepared, checks: prepared.checks ?? CONNECTION_CHECKS };
  const path = scope.path;
  let url = request.url;
  let method = request.method;
  let body = request.body;
  let headers = withoutHeaders(request.headers, FRAMING_HEADERS);
  const redirects: string[] = [];
  for (;;) {
    // The look-up of the DNS has no signal: the stop of the scope ends the wait
    const target = await untilStopped(
      checkHost(policy, url, path, redirects.length === 0 ? "the URL" : `the redirect to ${url.href}`, { signal: scope.signal, remainingMs: scope.remainingMs }),
      scope,
    );
    if (scope.reason !== undefined) throw scope.error();
    let response: IncomingMessage;
    try {
      response = await send({ url, method, headers, body, checks: request.checks }, target, scope);
    } catch (error) {
      if (scope.reason !== undefined) throw scope.error();
      const code = (error as NodeJS.ErrnoException | undefined)?.code;
      const reason = error instanceof Error ? error.message : String(error);
      throw new HttpError("CONNECTION", `${path.join(".")}: the request to ${url.origin} failed${code ? ` (${code})` : ""}: ${reason}`, undefined, { cause: error });
    }
    // A stop before the first read destroys the response: the reader gets the error, not the process
    response.on("error", () => undefined);
    scope.touch();
    const status = response.statusCode ?? 0;
    const location = headerText(response.headers.location);
    if (!isRedirect(status) || location === undefined || request.redirect === "manual") {
      return { response, ...decodedBody(response, method), url: url.href, redirects, close: () => response.destroy() };
    }
    response.destroy();
    if (request.redirect === "error") {
      throw new HttpError("REDIRECT", `${path.join(".")}: the response is a redirect (${status}) to ${location}, and the input has redirect: "error"`, status);
    }
    if (redirects.length >= request.maxRedirects) {
      throw new HttpError("TOO_MANY_REDIRECTS", `${path.join(".")}: more than ${request.maxRedirects} redirects (maxRedirects)`, status);
    }
    let next: URL;
    try {
      next = new URL(location, url);
    } catch {
      throw new HttpError("BAD_URL", `${path.join(".")}: the redirect location ${JSON.stringify(location)} is not a URL`, status);
    }
    if (next.protocol !== "http:" && next.protocol !== "https:") {
      throw new HttpError("BAD_URL", `${path.join(".")}: the redirect to ${next.href} is not an http: or https: URL`, status);
    }
    next.hash = "";
    // A server gives no credentials to a caller: they go into no request, no message and no output
    next.username = "";
    next.password = "";
    // 303, and 301 or 302 after a POST, continue with a GET without the body, as fetch does
    if ((status === 303 && method !== "HEAD") || ((status === 301 || status === 302) && method === "POST")) {
      method = "GET";
      body = undefined;
      headers = Object.fromEntries(Object.entries(headers).filter(([name]) => !name.startsWith("content-")));
    }
    if (next.origin !== url.origin) {
      headers = withoutHeaders(headers, ORIGIN_HEADERS);
    }
    redirects.push(next.href);
    url = next;
  }
}

/** The error of a read of the body: the error of the stop, an `HttpError` as it is, or `CONNECTION` with the cause. */
function bodyError(error: unknown, scope: CallScope, response: IncomingMessage): unknown {
  if (scope.reason !== undefined) return scope.error();
  if (error instanceof HttpError) return error;
  const reason = error instanceof Error ? error.message : String(error);
  return new HttpError("CONNECTION", `${scope.path.join(".")}: the body of the response failed: ${reason}`, response.statusCode, { cause: error });
}

/** This function reads a whole body. More than `maxBytes` bytes throws `RESPONSE_TOO_LARGE`. */
export async function readBody(body: Readable, maxBytes: number, scope: CallScope, response: IncomingMessage): Promise<Buffer> {
  const declared = Number(response.headers["content-length"]);
  const encoded = response.headers["content-encoding"] !== undefined;
  const tooLarge = (): HttpError =>
    new HttpError("RESPONSE_TOO_LARGE", `${scope.path.join(".")}: the body of the response has more than ${maxBytes} bytes (maxResponseBytes)`, response.statusCode);
  if (!encoded && Number.isFinite(declared) && declared > maxBytes) {
    body.destroy();
    throw tooLarge();
  }
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for await (const chunk of body) {
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
      size += buffer.length;
      if (size > maxBytes) throw tooLarge();
      chunks.push(buffer);
      scope.touch();
    }
  } catch (error) {
    throw bodyError(error, scope, response);
  } finally {
    body.destroy();
    response.destroy();
  }
  return Buffer.concat(chunks);
}

/** The headers of a response as JSON: a string, or a list for `set-cookie`. */
export function responseHeaders(headers: IncomingHttpHeaders): Record<string, string | string[]> {
  const out: Record<string, string | string[]> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) out[name] = value;
  }
  return out;
}

/** The first characters of a body, for a message. */
export function excerpt(body: Buffer | string, length = 200): string {
  const text = typeof body === "string" ? body : body.subarray(0, length * 4).toString("utf8");
  return text.length > length ? `${text.slice(0, length)}...` : text;
}

/** True for a status in 200 to 299. */
export function isOk(status: number): boolean {
  return status >= 200 && status <= 299;
}

/** The `HTTP_STATUS` error of a response. The message has the start of the body, but not of a body with an unknown encoding. */
export function statusFailure(opened: Exchange, path: ProcedurePath, body: Buffer | string): HttpError {
  const { statusCode: status = 0, statusMessage, headers } = opened.response;
  const start = opened.encoding === undefined ? excerpt(body) : "";
  const message = `${path.join(".")}: the server answered ${status}${statusMessage ? ` ${statusMessage}` : ""}${start ? `: ${start}` : ""}`;
  return new HttpError("HTTP_STATUS", message, status, { retryAfterMs: retryAfterMsOf(headers["retry-after"]) });
}

/**
 * The `HTTP_STATUS` error of a response whose status is not in 200 to 299. The message has the
 * start of the body (at most 4 KiB is read).
 */
export async function statusError(opened: Exchange, scope: CallScope): Promise<HttpError> {
  let start: Buffer = Buffer.alloc(0);
  try {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of opened.body) {
      const buffer = typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer);
      chunks.push(buffer);
      size += buffer.length;
      if (size >= 4096) break;
    }
    start = Buffer.concat(chunks);
  } catch {
    if (scope.reason !== undefined) throw scope.error();
  } finally {
    opened.close();
  }
  return statusFailure(opened, scope.path, start);
}

/** The chunks of the body of an exchange. Each chunk starts the idle time of the scope again. A read that fails throws `CONNECTION`. */
export async function* touching(opened: Exchange, scope: CallScope): AsyncGenerator<Uint8Array | string, void, undefined> {
  try {
    for await (const chunk of opened.body) {
      scope.touch();
      yield chunk as Uint8Array | string;
    }
  } catch (error) {
    throw bodyError(error, scope, opened.response);
  }
}
