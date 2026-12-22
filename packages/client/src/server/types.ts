/**
 * Universal Server Types
 *
 * Protocol-agnostic server types mirroring the client architecture.
 * Enables handling HTTP, WebSocket, gRPC, etc. with unified RPC format.
 */

import type { Elicit } from "../procedures/elicit.js";
import type { HandleScope } from "../procedures/handles.js";
import type { ReportProgress } from "../procedures/progress.js";
import type { Metadata, Status, Method } from "../client/types.js";
import type { CapabilityRequest, ProcedurePath } from "../procedures/types.js";
import type { ExposedError } from "./error-policy.js";
import type { Logger } from "../logger.js";
import type { Scope } from "../call-scope.js";
import { methodName } from "./method.js";

// Re-export Method from client types
export type { Method };

/**
 * Server request in unified RPC format.
 * Created by transport adapters from protocol-specific requests.
 */
export interface ServerRequest<TReq = unknown> {
  /** Unique request ID (for correlation, logging) */
  id: string;

  /** RPC method (service, operation, version) */
  method: Method;

  /** Request payload */
  payload: TReq;

  /** Request metadata (headers, query params, etc.) */
  metadata: Metadata;

  /**
   * The function that asks the person at the caller, when the face can ask (MCP elicitation,
   * CLI-12). The procedure gets it as `ctx.elicit`. It is not in the metadata, so a caller cannot
   * send it.
   */
  elicit?: Elicit | undefined;

  /**
   * The handle scope of the owner of the request: the face gives one scope to each
   * MCP session or connection, or to each call of a face without a session (HTTP), and ends it at
   * the end of its owner. The server gives it to `ctx.handles`.
   */
  handles?: HandleScope | undefined;

  /**
   * The function that tells the caller the progress of the call, when the caller asked for it
   * (an MCP progress token). The procedure gets it as `ctx.progress`.
   */
  progress?: ReportProgress | undefined;

  /** Abort signal for cancellation */
  signal?: AbortSignal;

  /**
   * The scope of the request, as the HTTP transport of `@mark1russell7/service` makes it. The server
   * reads the signal, the deadline, the trace and the identity of the call from it. The face sets it,
   * not the caller. Without a scope, the signal and the metadata of the request give these facts.
   */
  scope?: Scope | undefined;

  /**
   * The face that took the request: `"http"`, `"websocket"`, `"port"` or `"mcp"` (roadmap CLI-80). The face
   * sets it, not the caller. The `map` function of the error policy (`errors`) gets it.
   */
  transport?: string | undefined;

  /**
   * The credentials of the request (roadmap R18). A network face reads them from the request: the
   * bearer token of an `Authorization` header or of the `token` query of a WebSocket connection,
   * the cookies, the headers and the query. A local face sets `LOCAL_CREDENTIALS` (CLI-1). They are
   * not in the metadata, so a handler and a nested call do not see them.
   *
   * A server with a token or a request hook (`principalOf`) refuses a request without credentials
   * with `UNAUTHORIZED`, and the hook does not run (CLI-1). Before, such a request skipped the
   * token check and the hook.
   */
  credentials?: Credentials | undefined;

  /** The principal of the request: who sends it. `ProcedureServer` sets it when it authenticates the request. */
  principal?: Principal | undefined;

  /**
   * A narrower capability that the request asks for. The request hook of the server
   * (`principalOf`) can set it. The server narrows the capability of the call with it, so the
   * capability does not become wider.
   */
  narrowing?: CapabilityRequest | undefined;

  /**
   * The expose rule of the face that took the request, for example a read-only face of a
   * browser. The face sets it, not the caller: it is a function, so JSON cannot carry it.
   * `ProcedureServer` meets it with its own expose rule, for the call and for each nested call.
   * Thus it can only narrow. A path outside it gets `NOT_FOUND`, as a path outside the rule of the server.
   */
  expose?: ((path: ProcedurePath) => boolean) | undefined;
}

/**
 * The key of the local marker of credentials (CLI-1). The key is a symbol. JSON, structured clone,
 * a header, a cookie and a query cannot carry a symbol key. Thus a remote request cannot claim to
 * be local. Use `LOCAL_CREDENTIALS` to set the marker.
 */
export const LOCAL_MARKER: unique symbol = Symbol.for("@procedures/client.local-credentials");

/**
 * The credentials of a request. A network transport sets each field that it can read. The request
 * hook of the server (`principalOf`) reads them. A local face sets only the local marker
 * (`LOCAL_CREDENTIALS`).
 */
export interface Credentials {
  /**
   * The local marker (CLI-1): the request comes from this application, not from the network. The
   * server applies no token and no request hook to a local request. Only a local face sets it: a
   * call in this process, MCP over stdio, or a message port. A network face never sets it.
   */
  readonly [LOCAL_MARKER]?: true | undefined;
  /** The bearer token that the request presents. */
  readonly bearer?: string | undefined;
  /** The cookies of the request, by name (the `Cookie` header of an HTTP request or of an upgrade). */
  readonly cookies?: Readonly<Record<string, string>> | undefined;
  /** Each header of the request, the secret headers too, by lower-case name. */
  readonly headers?: Readonly<Record<string, string>> | undefined;
  /** The first value of each query parameter of the request URL, by name. */
  readonly query?: Readonly<Record<string, string>> | undefined;
  /**
   * The connection of a network request (CLI-71): the addresses and the ports of its socket. A
   * request hook can find the caller from its TCP peer with it, for example from the process that
   * owns the remote port. Each network face sets it: the HTTP face, the WebSocket face (the upgrade
   * and each call) and the Streamable HTTP endpoint of the MCP face.
   *
   * - A local request (a call in this process, MCP over stdio, a message port) has no connection.
   * - An SDK transport of the application (`sdkTransport`, for example the legacy SSE transport of
   *   the MCP SDK) gives no connection. The SDK gives only the headers and the URL of each request.
   * - The data comes only from the socket. It does not come from a header, for example
   *   `X-Forwarded-For` or `Forwarded`. Behind a proxy, the peer is the proxy. Thus a request
   *   hook that trusts the connection there sees the proxy, not the client.
   * - The key of the idempotency cache has the principal (audit s21). When the principal comes
   *   from the connection, two callers behind one address can have one principal. Then a call
   *   of one caller can get the cached result of a call of the other caller with the same
   *   idempotency key.
   */
  readonly connection?: RequestConnection | undefined;
}

/**
 * The connection of a network request (CLI-71): the addresses and the ports of its socket, as
 * frozen plain data. The face copies them from the socket when the request comes in.
 *
 * Each field is optional, because a socket does not always have it. A Unix socket and a named
 * pipe have no IP addresses and no ports. A socket that closed before the copy has no addresses.
 */
export interface RequestConnection {
  /** The IP address of the other end of the socket: the client, or a proxy. */
  readonly remoteAddress?: string | undefined;
  /** The port of the other end of the socket. It is the local port of the socket of the client. */
  readonly remotePort?: number | undefined;
  /** The IP address of this end of the socket: the address on which the listener took the request. */
  readonly localAddress?: string | undefined;
  /** The port of this end of the socket: the port of the listener. */
  readonly localPort?: number | undefined;
}

/**
 * What the request hook of a server (`principalOf`) gives for a network request. Each field is
 * optional: an empty object accepts the request without a principal.
 */
export interface RequestIdentity {
  /**
   * The token to compare with the token of the server, for example the value of a cookie or of an
   * application header. Without it, the server compares the bearer token of the credentials.
   */
  readonly bearer?: string | undefined;
  /** The principal of the request. It replaces the principal of the token check. */
  readonly principal?: Principal | undefined;
  /**
   * A narrower capability that the request asks for, for example a guest mode of a cookie. The
   * server narrows the capability of the call with it. A request for more has no effect.
   */
  readonly narrowing?: CapabilityRequest | undefined;
}

/**
 * The request hook of a server: it reads the credentials of a network request (a cookie, a header,
 * the query, the connection of the socket) and gives the identity of the request. Undefined, or an
 * error, refuses the request with `UNAUTHORIZED`. The hook runs before the token check and before
 * `authenticate`.
 *
 * The hook can run more than one time for one request or one task. `admits()` runs it at a
 * WebSocket upgrade, and then each call over the connection runs it again. Thus a hook with a
 * side effect, for example a count or a log line, sees each of these runs.
 *
 * On the MCP HTTP face, the hook runs one time for each HTTP request, before its calls (CLI-2b):
 * `admission()` runs it for `initialize`, a tool call, the GET stream and the DELETE of a session.
 * A tool call, and `identify()` before a task (CLI-69), use that admission: the hook does not run
 * again for them. For `admission()`, `admits()` and `identify()`, the request of the hook has an
 * empty method (`{ service: "", operation: "" }`), the id `admission`, `connection` or `identify`,
 * no payload and no metadata. Thus a hook must not branch on the method, the payload, the
 * metadata or the transport of the request. It reads only the credentials. The credentials of a
 * network request also have the connection of its socket (`credentials.connection`, CLI-71).
 */
export type PrincipalOf = (
  credentials: Credentials,
  request: ServerRequest<unknown>
) => RequestIdentity | undefined | Promise<RequestIdentity | undefined>;

/** Who sends a request (roadmap R18). */
export interface Principal {
  /** The id of the principal. With the token of a host: "token". */
  readonly id: string;
  /** How the server authenticated it: "token", or the name of an authenticate function. */
  readonly via: string;
  /** More facts about the principal, from an authenticate function. */
  readonly claims?: Readonly<Record<string, unknown>> | undefined;
}

/** A report of the server for debug (the option `debug` of `ProcedureServer`). */
export interface ServerDebugReport {
  /**
   * The subject of the report. `"narrowing"`: a part of the narrowing key of a call has no effect
   * (CLI-30). A later version can add subjects.
   */
  readonly topic: string;
  /** The id of the request. */
  readonly requestId: string;
  /** The method of the request. */
  readonly method: Method;
  /** What occurred, as a sentence. */
  readonly message: string;
  /** The facts of the report. For `"narrowing"`: the `field`, the `kind` and the `code` of its note (`NarrowingNote`). */
  readonly detail?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * The contract of a server transport (roadmap R18): a transport turns each protocol request
 * into a `ServerRequest` (with its signal and its credentials), gives it to `handle()`, and turns
 * the `ServerResponse` back (a value, a stream or an error). `Server` and `ProcedureServer`
 * satisfy it, and a test can give a function.
 */
export interface RequestHandler {
  handle(request: ServerRequest): Promise<ServerResponse>;
  /**
   * The error that the last-resort catch of a face sends, when `handle()` throws or the face fails
   * after it (roadmap CLI-80): `raw` under the error policy of the handler. `Server` has it, and
   * a face calls it through `lastResortError`. Absent: the face sends `raw`.
   */
  exposeError?(error: unknown, request: ServerRequest | undefined, raw: ExposedError): ExposedError;
  /**
   * How the handler can authenticate a network request with ambient credentials: the cookies that
   * a browser sends by itself, also for a request of another site (CSRF). A network face then
   * trusts such a request only from a named origin. Absent: the handler reads no cookies.
   */
  readonly ambientCredentials?: AmbientCredentials | undefined;
  /**
   * This function gives the principal of a request with these credentials, before a call
   * (CLI-69). It uses the checks of each call, and gives undefined when they refuse the
   * credentials or give no principal. `ProcedureServer` has it. Absent: a face knows the principal
   * only in the call.
   */
  identify?(credentials: Credentials): Promise<Principal | undefined>;
  /**
   * This function admits a network request one time, before its calls (CLI-2b). It uses the
   * checks of each call: the request hook, the token check and the authenticate function. A face
   * that carries the calls of one network request (MCP over Streamable HTTP) gives the admitted
   * credentials to those calls, so the checks run one time for the request. `ProcedureServer` has
   * it. Absent: the handler examines each call, and the face refuses no request before its calls.
   */
  admission?(credentials: Credentials): Promise<Admission>;
  /**
   * This function tells if a call of a method is repeatable: its procedure gives the same state
   * after a second start (CLI-48). A face reads it when its stop cuts a call. The cut call of a
   * repeatable procedure ends with `retryable: true`. `ProcedureServer` has it. Absent: each cut
   * call ends with `retryable: false`.
   */
  isRepeatableCall?(method: Method): boolean;
  /**
   * The logger of the handler (CLI-87). A face writes its log lines to it, unless the options of the
   * face give a logger. `Server` has it. Absent: the face writes to the console.
   */
  readonly logger?: Logger | undefined;
}

/**
 * The result of `admission()` of a request handler (CLI-2b). A request that passes gets its
 * admitted credentials and its principal. Each call of that request with the admitted credentials
 * gets the principal and the narrowing of the admission, and the checks do not run again. A
 * refused request gets `UNAUTHORIZED` and the message of the refusal.
 */
export type Admission =
  | { readonly ok: true; readonly credentials: Credentials; readonly principal?: Principal | undefined }
  | { readonly ok: false; readonly code: "UNAUTHORIZED"; readonly message: string };

/**
 * How a server can authenticate a request with ambient credentials (cookies):
 * - `"always"`: each network request. The request hook `principalOf` reads the cookies, so a face
 *   trusts a request only from a named origin.
 * - `"cookies"`: a request that carries a cookie. An `authenticate` function can read it, so a face
 *   trusts a request with a cookie only from a named origin.
 */
export type AmbientCredentials = "always" | "cookies";

/**
 * Server response in unified RPC format.
 * Converted by transport adapters to protocol-specific responses.
 */
export interface ServerResponse<TRes = unknown> {
  /** Request ID (for correlation) */
  id: string;

  /** Response status */
  status: Status;

  /** Response payload (only present on success) */
  payload?: TRes;

  /**
   * The items of a stream response. When this field is set, the response is a stream: the
   * transport sends each item, then the end of the stream. An error from the iterator ends
   * the stream with an error. A transport that cannot stream sends the last item.
   */
  stream?: AsyncIterable<TRes>;

  /** Response metadata */
  metadata: Metadata;
}

/**
 * Server handler function.
 * Processes requests in unified RPC format.
 */
export type ServerHandler<TReq = unknown, TRes = unknown> = (
  request: ServerRequest<TReq>
) => Promise<ServerResponse<TRes>> | ServerResponse<TRes>;

/**
 * Server middleware context.
 * Passed through middleware chain.
 */
export interface ServerContext<TReq = unknown> {
  /** The incoming request */
  request: ServerRequest<TReq>;

  /** Additional context data (can be set by middleware) */
  state: Record<string, unknown>;
}

/**
 * Server middleware runner.
 * Processes a request and returns a response.
 */
export type ServerRunner<TReq = unknown, TRes = unknown> = (
  context: ServerContext<TReq>
) => Promise<ServerResponse<TRes>>;

/**
 * Server middleware function.
 * Can intercept, modify, or handle requests.
 */
export type ServerMiddleware<TReq = unknown, TRes = unknown> = (
  next: ServerRunner<TReq, TRes>
) => ServerRunner<TReq, TRes>;

/**
 * Server transport adapter interface.
 * Adapts protocol-specific servers to unified RPC format.
 */
export interface ServerTransport {
  /** Transport name (for logging, debugging) */
  readonly name: string;

  /**
   * Start the server transport.
   * Begins listening for incoming requests.
   */
  start(): Promise<void>;

  /**
   * Stop the server transport.
   * Gracefully shuts down and closes connections.
   */
  stop(): Promise<void>;

  /**
   * Check if transport is running.
   */
  isRunning(): boolean;
}

/**
 * Handler not found error.
 */
export class HandlerNotFoundError extends Error {
  constructor(method: Method) {
    super(
      `No handler found for ${methodName(method)}${
        method.version ? ` (v${method.version})` : ""
      }`
    );
    this.name = "HandlerNotFoundError";
  }
}

/**
 * A server error with an error code. The default code is `INTERNAL_ERROR` of wire v1 (CLI-4:
 * before, the default was the string `"500"`).
 */
export class ServerError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(
    message: string,
    code: string = "INTERNAL_ERROR",
    retryable: boolean = false
  ) {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.name = "ServerError";
  }
}
