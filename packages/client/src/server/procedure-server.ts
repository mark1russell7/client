/**
 * Procedure Server
 *
 * Server implementation with procedure auto-registration and repository pattern.
 * Integrates with ProcedureRegistry and CollectionStorage backends.
 */

import { Server, type ServerOptions } from "./server.js";
import { errorResponse } from "./error-response.js";

export { errorResponse };
import type { Status } from "../client/types.js";
import { HandlerNotFoundError, type Admission, type AmbientCredentials, type Credentials, type Method, type Principal, type PrincipalOf, type RequestIdentity, type ServerHandler, type ServerRequest, type ServerResponse } from "./types.js";
import { methodName, methodToPath, pathToMethod } from "./method.js";
import { isLocalCredentials } from "./request-auth.js";
import { STREAM_METADATA_KEY } from "./stream-metadata.js";
import { context as otelContext, SpanKind, trace, type Context } from "@opentelemetry/api";
import { callerContext, endApiSpan, recordCallSpan, servedCallContext, withCallSlot, type CallSlot } from "../tracing/otel.js";
import { startHostSpan, withCallerTrust } from "../tracing/call-edge.js";
import { IDEMPOTENCY_HITS, IDEMPOTENCY_SOURCE, OTHER_METHOD, recordIdempotencyHit, recordServedCall } from "../tracing/call-metrics.js";
import { makesApiSpans } from "../procedures/interceptors.js";
import type {
  AnyProcedure,
  ProcedurePath,
  RepositoryProvider,
  ProcedureModule,
} from "../procedures/types.js";
import { pathToKey } from "../procedures/types.js";
import { ProcedureRegistry, PROCEDURE_REGISTRY } from "../procedures/registry.js";
import { createCollectionProcedures } from "../procedures/collection/procedures.js";
import { InvocationError, closableUnread, invokeProcedure, releasedAtEnd, type AdmitItem, type Interceptor, type Invocation } from "../procedures/invoke.js";
import type { Capability, ClearanceOrder, ProcedureContext, ResourcesOf } from "../procedures/types.js";
import type { CollectionPartitions } from "../procedures/collection/partition.js";
import { TIMEOUT_METADATA_KEY, effectsOf, joinNarrowing, narrowCapability } from "../procedures/capability.js";
import { IdempotencyCache, idempotencyKeyOf, isRepeatable, type IdempotencyOptions } from "../procedures/idempotency.js";
import { optionalMs, type Duration } from "../duration.js";
import type { CollectionStorage } from "../procedures/collection/storage.js";
import { TIMER_DEFAULTS } from "../timers.js";
import { realClock, type Clock } from "../clock.js";
import { retryableOf } from "../protocol.js";
import { EventPublisher, type EventPublisherOptions } from "../events/publisher.js";
import { getGlobalEventBus } from "../events/bus.js";
import type { CollectionProceduresOptions } from "../procedures/collection/procedures.js";
import type { NarrowingNote } from "../procedures/narrowing.js";
import type { ServerDebugReport } from "./types.js";
import type { KeyedLimiter, LimiterStore } from "@mark1russell7/service/limiter";
import { CallLimitError, callLimiter, limitedCall, rateLimitedResponse, type CallEntry, type CallLimit, type CallLimiter, type CallLimitRelease } from "./limits.js";
import { writeLog } from "../logger.js";
import { contextOfScope, endScope, requestEntry, type Scope } from "../call-scope.js";
import { meetExpose } from "./face-rules.js";

// =============================================================================
// Types
// =============================================================================

/**
 * Storage configuration for a collection.
 */
export interface StorageConfig<T = unknown> {
  /** Storage backend instance */
  storage: CollectionStorage<T>;
  /** Collection name (for mapping) */
  name: string;
}

/** How `ProcedureServer.useStorage` puts a new storage in the place of an old one (roadmap R28). */
export interface UseStorageOptions {
  /**
   * True: the server calls `flush()` of the old storage before it changes the storage. When the
   * flush fails, the old storage stays and `useStorage` throws.
   */
  drain?: boolean | undefined;
  /**
   * True: the server closes the old storage after the change. The close waits for the calls that
   * took the old storage, for the time of `grace` at most.
   */
  close?: boolean | undefined;
  /**
   * The longest time that the close waits for the calls on the old storage, for example
   * `seconds(5)`. When the time ends, the server closes the old storage. A call that still uses it
   * then fails with the error of a closed storage. 0: the server closes it at once.
   * @default 30 seconds (`TIMER_DEFAULTS.server.storageGraceMs`)
   */
  grace?: Duration | undefined;
}

/**
 * Options for ProcedureServer.
 */
export interface ProcedureServerOptions extends ServerOptions {
  /** Procedure registry to use (defaults to global) */
  registry?: ProcedureRegistry;

  /** Whether to auto-register all procedures from registry */
  autoRegister?: boolean;

  /** Collections to configure with storage backends */
  collections?: Record<string, CollectionStorage<unknown>>;

  /**
   * The clock of the waits of the server (roadmap R35): the wait of `useStorage` for the calls on
   * an old storage, the deadline of `drain()` and the grace of `stop()` (CLI-5). The default is the
   * clock of the platform. A test gives a fake clock. The runner gives the clock of its lifecycle.
   */
  clock?: Clock | undefined;

  /**
   * The procedures that the callers of this server can reach. The rule applies to each procedure
   * that the server serves: the procedures of the registry and the procedures that
   * `registerProcedure()` pins, also the collection procedures (CLI-47). Only a procedure that the
   * server pins with `alwaysOn` is outside the rule. A data-driven procedure (control flow, `eval`,
   * a procedure that `procedure.define` made) can call only these procedures too, because its
   * caller chooses what it calls. A procedure of code calls the procedures of its `metadata.calls`
   * (`docker.run` declares `shell.run`) and the exposed ones. Without this rule, the server
   * exposes every procedure. See `procedures/policy.ts` (deep dive MCP-3).
   */
  expose?: ((path: ProcedurePath) => boolean) | undefined;

  /**
   * The expose rule of each principal: the procedures that a caller can reach. The server meets it
   * with `expose` and with the rule of the face, for the call and for each nested call. Thus
   * `procedure.list`, `procedure.manifest` and `procedure.search` show a caller only its procedures.
   * A call outside the rule gets `NOT_FOUND`, with the message of a path that has no procedure.
   * The rule gets `undefined` for a call with no principal. An `alwaysOn` pin is outside the rule.
   * When the function gives `undefined`, the server adds no limit.
   *
   * @example
   * ```ts
   * // Each workspace reaches only its own workflows.
   * exposeTo: (principal) => (path) => path[0] !== "workflow" || path[1] === principal?.claims?.["workspace"]
   * ```
   */
  exposeTo?: ((principal: Principal | undefined) => ((path: ProcedurePath) => boolean) | undefined) | undefined;

  /**
   * True: a procedure of code without `metadata.calls` can call only the exposed procedures.
   * A server for an outside caller (the MCP server of the dev tools) sets it.
   */
  strictCalls?: boolean | undefined;

  /**
   * The highest depth of a nested call, a whole number of 0 or more. The default is 64. A call at
   * a larger depth gets `FORBIDDEN` with the reason `depth` (`InvokeOptions.maxDepth`).
   */
  maxDepth?: number | undefined;

  /**
   * The interceptors of each request and its nested calls, the outermost first: policy,
   * tracing, timeouts, metrics (see `procedures/interceptors.ts`).
   */
  interceptors?: readonly Interceptor[] | undefined;

  /**
   * The capability of each request (CAPABILITIES-2026-10): one value, or a function of the
   * request. The function reads only what the transport authenticated. Without it: no limits.
   */
  capability?: Capability | ((request: ServerRequest<unknown>) => Capability | undefined) | undefined;
  /** The order of the clearance values. */
  clearanceOrder?: ClearanceOrder | undefined;
  /** The resources of each invocation for its capability (`ctx.resources`). */
  resources?: ((invocation: Invocation) => ResourcesOf) | undefined;
  /** The filter of the output that leaves the server. */
  admitItem?: AdmitItem | undefined;

  /**
   * The results of keyed calls (roadmap R1). A call to a procedure that is not repeatable, with
   * an idempotency key in its metadata, runs one time: a later try with the same key gets the
   * same result. The results of each principal are apart: a call of another principal with the
   * same key runs. `false` turns this off. The default keeps 1000 results for 10 minutes, in the
   * memory of the process. With `store: durableResults(store)`, a try
   * after a restart gets the result too.
   */
  idempotency?: IdempotencyOptions | false | undefined;

  /**
   * The token of the server (roadmap R18). Each request must present it as its bearer token, or
   * the server answers `UNAUTHORIZED`. Only a local request (`LOCAL_CREDENTIALS`) skips it. The
   * server refuses a request without credentials (CLI-1). Before, only the Express middleware of
   * the peer examined the token, so a `ProcedureServer` with the HTTP or WebSocket transport of the
   * core and the token of a host policy accepted each request. An empty token means "refuse each
   * network request": no presented token matches it, not even an empty one.
   */
  token?: string | undefined;

  /**
   * Which callers can set the baggage of a call (roadmap item C10 of otel-ts). Each handler runs in
   * the context of its caller: the remote span of the `traceparent` and `tracestate` of the
   * metadata is its parent. The `baggage` of the metadata goes into the context only from a
   * trusted caller. Without it, the handler runs with no baggage, so an end user cannot set the
   * baggage of the services.
   *
   * A local request (`LOCAL_CREDENTIALS`) and a request with the token of the server are always
   * trusted. This function can trust more requests, for example the requests of a principal of a
   * service. It runs after the checks of the request, so it can read `request.principal`. An
   * error of the function means "not trusted". The default trusts no other request.
   *
   * The context of each call also has two common context keys of otel-ts. `request.id` comes from
   * a trusted caller, else it is a new random id. `enduser.id` comes from a trusted caller, else it
   * is the id of the principal of the request. The principal of the token of the server is not an
   * end user. A caller that is not trusted cannot set the two keys.
   */
  trustBaggage?: ((request: ServerRequest<unknown>) => boolean) | undefined;

  /**
   * This function gives the principal of a request, or undefined to refuse it with
   * `UNAUTHORIZED`. It runs after the token check. The capability function can read
   * `request.principal`. Like the request hook, it can run more than one time for one request or
   * one task: `admits()` and `identify()` run it too (roadmap CLI-69).
   *
   * On the MCP HTTP face, it runs one time for each HTTP request, in `admission()` (CLI-2b). The
   * tool calls of the request use that admission, so the function does not run for each call. For
   * `admission()`, `admits()` and `identify()`, the request has an empty method
   * (`{ service: "", operation: "" }`), the id `admission`, `connection` or `identify`, no payload
   * and no metadata. Thus the function must not branch on the method, the payload, the metadata
   * or the transport of the request. It reads only the credentials and the principal.
   */
  authenticate?: ((request: ServerRequest<unknown>) => Principal | undefined | Promise<Principal | undefined>) | undefined;

  /**
   * The request hook of the server: it reads the credentials of each network request (a cookie, a
   * header, the query, the connection of the socket) and gives a bearer token, a principal and a
   * narrowing. It runs before the token check: its bearer token replaces the bearer token of the
   * credentials. Its principal replaces the principal of the token check. `authenticate` runs
   * after it and can read `request.principal`. Undefined or an error refuses the request with
   * `UNAUTHORIZED`. A local request (`LOCAL_CREDENTIALS`) does not go through the hook. A server
   * with a hook refuses a request without credentials, and the hook does not run for it (CLI-1).
   *
   * The hook can run more than one time for one request or one task: `admits()` and `identify()`
   * run it too (CLI-69).
   */
  principalOf?: PrincipalOf | undefined;

  /**
   * How the server can authenticate a request with ambient credentials (cookies), for the CSRF
   * checks of the network faces. The default is `"always"` with `principalOf`, `"cookies"` with
   * `authenticate`, and none without them. `false`: the server reads no cookies, for example an
   * `authenticate` function that reads only the bearer token.
   */
  ambientCredentials?: AmbientCredentials | false | undefined;

  /**
   * The remote events of the server (`documentation/EVENTS.md`): a bus and its topic rule, or an
   * `EventPublisher`. The server pins the procedure `events.subscribe`, outside its registry, so a
   * peer can subscribe to the topics. The procedures of the server get this bus as `ctx.bus`.
   * `stop()` ends each subscription first, with `UNAVAILABLE`. A publisher that the server makes
   * from the options gets the clock of the server, unless the options give a clock (CLI-44).
   */
  events?: EventPublisherOptions | EventPublisher | undefined;

  /**
   * The debug reports of the server. `true` writes each report to the `logger` at the level `debug`,
   * or with `console.debug` without a logger (CLI-87). A function gets each report.
   *
   * The server reports each part of the narrowing of a call that has no effect (CLI-30). Such a part asks for more than the call holds, or it is not valid. The
   * call goes on without that part. The server also reports a source that refuses the call.
   * @default false
   */
  debug?: boolean | ((report: ServerDebugReport) => void) | undefined;

  /**
   * The limits of the calls (CLI-40). Each limit is a keyed limiter of
   * `@mark1russell7/service/limiter` on the clock of the server. The server takes one unit of each
   * limit that covers a call, after the authentication and before the run, for each face. A
   * refusal is `RATE_LIMITED` with the wait in `retry-after`: HTTP 429 with `Retry-After`. Without
   * this option, the server limits nothing.
   *
   * The server takes the units in the sequence of the limits, and the first refusal stops the call.
   * A limit before the refusal keeps its unit: the server does not give it back.
   */
  limits?: readonly CallLimit[] | undefined;

  /** The stores that the replicas share, by the name of their dependency, for each limit with a shared store. */
  limitStores?: Readonly<Record<string, LimiterStore>> | undefined;
}

/** The options of `registerProcedure()`, `registerProcedures()` and `registerModule()` (CLI-47). */
export interface RegisterProcedureOptions {
  /**
   * True: the server serves the procedure, also when its expose rule does not match the path. A
   * host sets it only for its own procedures: `host.health`, `host.info` and `host.metrics`. The
   * server sets it for `events.subscribe`, because the topic rule is the expose rule of that
   * procedure. False: the expose rule applies, as for a procedure of the registry.
   * @default false
   */
  alwaysOn?: boolean | undefined;
}

/**
 * True when the presented token is the expected one. An empty expected token matches nothing, not
 * even an empty presented token, so a server with an empty token refuses each network request.
 * The comparison reads each character of the presented token one time, so its time depends only
 * on what the caller sent. The time tells neither the expected token nor its length. The function
 * runs in a browser too, so it uses no `node:crypto`.
 */
export function tokenMatches(expected: string, presented: string | undefined): boolean {
  if (presented === undefined) return false;
  // An empty expected token and a difference of the lengths make the result false, after the same
  // loop as an equal length. The modulo reuses the expected characters for a longer token.
  let difference = (expected.length === 0 ? 1 : 0) | (expected.length ^ presented.length);
  for (let index = 0; index < presented.length; index++) difference |= presented.charCodeAt(index) ^ expected.charCodeAt(index % expected.length);
  return difference === 0;
}

/** The options of `ProcedureServer.stop()`. */
export interface StopOptions {
  /**
   * The time for the calls in flight to end (roadmap R14). The server refuses new calls at once
   * with a retryable `UNAVAILABLE`. When the time ends, the server aborts the calls that still
   * run. Absent or 0: the server aborts them at once.
   */
  grace?: Duration | undefined;
}

/**
 * The stop parts of a server in the shape of a transport of the runner (`TransportImpl` of
 * `@mark1russell7/service`, CLI-5). The type is structural, so the engine imports no code of the
 * runner. The stage `stop intake` calls `stopIntake()`, the stage `drain` calls `drain()`, and
 * the stage `close transports` calls `close()`.
 */
export interface StopParts {
  /** This method refuses each new call with a retryable `UNAVAILABLE`, and ends each subscription. */
  stopIntake(): Promise<void> | void;
  /**
   * This method waits until no call is in flight, or until `deadline` (milliseconds on the clock
   * of the server). When `signal` aborts, each call that still runs gets the abort.
   */
  drain(deadline: number, signal: AbortSignal): Promise<void> | void;
  /** This method gives the number of calls in flight. A stream is in flight until its end. */
  inFlight(): number;
  /** This method aborts each call that still runs and stops the transports. A second close has no effect. */
  close(): Promise<void> | void;
}

/**
 * A storage of the server as a dependency of the runner (`DependencyHandle` of
 * `@mark1russell7/service`, CLI-5). The runner closes it in the stage `tear down dependencies`,
 * after the transports close. Thus no call uses a closed storage.
 */
export interface StorageHandle {
  /** The name of the dependency: `collections.` and the names of the collections of the storage, joined with `+`. */
  readonly name: string;
  /** The collections that use the storage, in the sequence of their configuration. */
  readonly collections: readonly string[];
  readonly storage: CollectionStorage<unknown>;
  /** A storage is open from its construction, so this method does nothing. */
  connect(signal: AbortSignal): Promise<void> | void;
  /** This method closes the storage and removes its collections from the server. */
  close(): Promise<void>;
}

/**
 * The partitions of one or more collections as a dependency of the runner (`DependencyHandle` of
 * `@mark1russell7/service`). The runner closes it after the transports close, as a `StorageHandle`.
 */
export interface PartitionsHandle {
  /** The name of the dependency: `partitions.` and the names of the collections, joined with `+`. */
  readonly name: string;
  /** The collections that use the partitions, in the sequence of their configuration. */
  readonly collections: readonly string[];
  readonly partitions: CollectionPartitions<unknown>;
  /** The partitions are open from their configuration, so this method does nothing. */
  connect(signal: AbortSignal): Promise<void> | void;
  /**
   * This method removes the collections from the server, and then closes the partitions with
   * their `close()`. Partitions without `close()` stay on the server: the host closes their storages.
   */
  close(): Promise<void>;
}

/**
 * The admission of a call by the limits: the refusal, or the call goes in. A call that holds units
 * of an in-flight bound also gets their release (CLI-132).
 */
type LimitAdmission =
  | { readonly refusal: ServerResponse<unknown>; readonly release?: undefined }
  | { readonly refusal?: undefined; readonly release?: CallLimitRelease | undefined };

/**
 * The items of the stream of a keyed call. When the stream ends with a retryable error, `forget`
 * runs before the error goes on: the next try with the key then runs again, as after a retryable
 * error response (CLI-68). The flag is the flag of the in-band end on each face (`retryableOf`).
 * `settle` runs at each other end, but not when the reader stops the stream early.
 */
async function* keyedStream<T>(items: AsyncIterable<T>, forget: () => void | Promise<void>, settle: () => void | Promise<void>): AsyncGenerator<T, void, undefined> {
  let count = 0;
  try {
    for await (const item of items) {
      count++;
      yield item;
    }
  } catch (error) {
    await (retryableOf(error, count) ? forget() : settle());
    throw error;
  }
  await settle();
}

/** The response to a repeat of a keyed call that gave a stream. */
function duplicateStream(id: string): ServerResponse<unknown> {
  return {
    id,
    status: {
      type: "error",
      code: "DUPLICATE",
      message: "A call with this idempotency key gave a stream, and a stream cannot be given again",
      retryable: false,
    },
    metadata: {},
  };
}

/** The request of credentials without a call: `admits()`, `identify()` and `admission()` give it to the checks of each call. */
function credentialsRequest(id: string, credentials: Credentials): ServerRequest<unknown> {
  return { id, method: { service: "", operation: "" }, payload: undefined, metadata: {}, credentials };
}

/**
 * The `enduser.id` of a call: the id of the principal that the server authenticated, or undefined.
 * The principal of the token of the server (`via: "token"`) is not an end user, so it gives none.
 * Only the server makes a principal, from `principalOf`, `authenticate` or the token check. The
 * principal of an app must have an id, not a secret: the id goes into the spans and the log records.
 */
function enduserOf(principal: Principal | undefined): string | undefined {
  return principal === undefined || principal.via === "token" ? undefined : principal.id;
}

/** A signal that aborts when one of the signals aborts. */
function joinSignals(first: AbortSignal | undefined, second: AbortSignal): AbortSignal {
  if (!first) return second;
  const any = (AbortSignal as { any?: (signals: AbortSignal[]) => AbortSignal }).any;
  if (any) return any([first, second]);
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  if (first.aborted || second.aborted) controller.abort();
  first.addEventListener("abort", abort, { once: true });
  second.addEventListener("abort", abort, { once: true });
  return controller.signal;
}

/** This function waits for a promise, or gives undefined when the signal aborts first. */
function untilAborted<T>(promise: Promise<T>, signal: AbortSignal | undefined): Promise<T | undefined> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.resolve(undefined);
  return new Promise((resolve, reject) => {
    const onAbort = (): void => resolve(undefined);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/** The capability of a request with the remaining time of its caller, when it sends one. */
function withRequestTimeout(
  capability: Capability | undefined,
  request: ServerRequest<unknown>,
  order: ClearanceOrder | undefined
): Capability | undefined {
  const sent = request.metadata[TIMEOUT_METADATA_KEY];
  // The deadline of the scope of the request has the header timeout-ms and the time of its connection
  const timeoutMs = Math.min(
    typeof sent === "number" && Number.isFinite(sent) && sent >= 0 ? sent : Number.POSITIVE_INFINITY,
    request.scope?.remaining() ?? Number.POSITIVE_INFINITY,
  );
  return Number.isFinite(timeoutMs) ? narrowCapability(capability, { timeoutMs }, order) : capability;
}

// =============================================================================
// Procedure Server
// =============================================================================

/** The facts of a call target that the limits read: a procedure, or the method of a handler of `register()`. */
type LimitTarget = { readonly path: ProcedurePath; readonly metadata?: unknown };

/**
 * Server with procedure auto-registration and repository pattern.
 *
 * Features:
 * - Auto-registers handlers from procedure definitions
 * - Repository pattern for storage backend injection
 * - Collection storage configuration per-collection
 * - Integrates with ProcedureRegistry
 *
 * @example
 * ```typescript
 * const server = new ProcedureServer({
 *   collections: {
 *     users: new ApiStorage(remoteClient, { service: 'users' }),
 *     cache: new InMemoryStorage(),
 *   }
 * });
 *
 * // Register collection procedures
 * server.registerCollectionProcedures('users');
 *
 * // Or auto-register all from registry
 * server.registerFromRegistry();
 *
 * await server.start();
 * ```
 */
export class ProcedureServer extends Server implements RepositoryProvider, StopParts {
  private readonly procedureRegistry: ProcedureRegistry;
  private readonly storages = new Map<string, CollectionStorage<unknown>>();
  /** The partitions of each partitioned collection: their storages and their resolver (roadmap CLI-17) */
  private readonly partitions = new Map<string, CollectionPartitions<unknown>>();
  /** For each storage: the calls in flight that took it, and the closes that wait for them */
  private readonly storageUses = new Map<CollectionStorage<unknown>, { calls: number; waiters: Array<() => void> }>();
  /** The clock of the wait of `useStorage` */
  private readonly clock: Clock;
  /**
   * The procedures that `registerProcedure` pinned, by key. The expose rule applies to each one,
   * unless the pin is `alwaysOn` (CLI-47).
   */
  private readonly pinnedProcedures = new Map<string, { readonly procedure: AnyProcedure; readonly alwaysOn: boolean }>();
  /**
   * True after `registerFromRegistry()`: the server serves each procedure of the registry that
   * has a handler and passes the expose rule, looked up when the request arrives (deep dive
   * TRN-13). Before, the server copied the registry at startup: a later registration was not
   * found, and an override or an unregistration was not seen.
   */
  private servesRegistry = false;
  private readonly expose: ((path: ProcedurePath) => boolean) | undefined;
  private readonly exposeTo: ProcedureServerOptions["exposeTo"];
  private readonly strictCalls: boolean;
  private readonly maxDepth: number | undefined;
  private readonly interceptors: readonly Interceptor[];
  /**
   * True when an interceptor makes the signals of the API: each call of the server is then one point
   * of `rpc.server.call.duration`, also a call that the server refuses before its invocation.
   */
  private readonly recordsCalls: boolean;
  /** The capability options of the requests (CAPABILITIES-2026-10). */
  private readonly capabilityOptions: Pick<ProcedureServerOptions, "capability" | "clearanceOrder" | "resources" | "admitItem">;
  /** The results of keyed calls, or undefined when the option turns them off (R1). */
  private readonly idempotency: IdempotencyCache<ServerResponse<unknown>> | undefined;
  /**
   * The signal of the server: the cooperative abort of `drain()` and `close()` abort it. Each call
   * gets it joined with its request signal (the request and connection scopes) and its deadline
   * (roadmap R14).
   */
  private lifetime = new AbortController();
  /**
   * The controller of each call in flight that has a request signal. `abortCalls()` aborts them. A call does not join
   * the signal of the server itself: on Node.js 22, `AbortSignal.any` keeps a record of each joined signal until its
   * source goes. The signal of the server stays until the stop, so each call kept approximately 100 bytes (roadmap O114).
   */
  private readonly running = new Set<AbortController>();
  /** True from `stopIntake()` until the next `start()`: a new call gets UNAVAILABLE */
  private draining = false;
  /** The calls in flight, a stream until its end */
  private calls = 0;
  /** The close of this run: a second `close()` gives the same promise (CLI-5) */
  private closing: Promise<void> | undefined;
  /** The token of the server, its request hook and its authenticate function (R18) */
  private readonly token: string | undefined;
  private readonly principalOf: PrincipalOf | undefined;
  private readonly authenticate: ProcedureServerOptions["authenticate"];
  private readonly trustBaggage: ProcedureServerOptions["trustBaggage"];
  /**
   * The requests whose caller can set the baggage (C10): a local request, a request with the
   * token of the server, or a request with the admission of such a request.
   */
  private readonly trustedCallers = new WeakSet<ServerRequest<unknown>>();
  /** The context of the call of each request, for the log lines after the call: the trace, the SERVER span and the keys. */
  private readonly callSlots = new WeakMap<ServerRequest<unknown>, CallSlot>();
  /**
   * The admissions of this server (CLI-2b): the identity of each object of admitted credentials
   * that `admission()` gave. Only this server adds an entry, so a request cannot claim one.
   */
  private readonly admissions = new WeakMap<Credentials, { readonly principal: Principal | undefined; readonly narrowing: ServerRequest<unknown>["narrowing"]; readonly trusted: boolean }>();
  /**
   * The admission of each request object. The late lookup of a lazy registry admits a request
   * before it loads packages, and the call of the same request uses that result again.
   */
  private readonly admitted = new WeakMap<ServerRequest<unknown>, Promise<ServerResponse<unknown> | undefined>>();
  /** The functions that `drain()` waits on: each one runs when no call is in flight */
  private idleWaiters: Array<() => void> = [];
  /** The publisher of the remote events, from the option `events`, or undefined. */
  readonly publisher: EventPublisher | undefined;
  /**
   * How the server can authenticate a request with ambient credentials (cookies). The network faces
   * read it: they trust such a request only from a named origin (CSRF).
   */
  readonly ambientCredentials: AmbientCredentials | undefined;
  /** The receiver of the debug reports, or undefined when the option `debug` is off. */
  private readonly debugReport: ((report: ServerDebugReport) => void) | undefined;
  /** The limits of the calls (CLI-40), or undefined without the option `limits`. */
  private readonly callLimits: CallLimiter | undefined;

  constructor(options: ProcedureServerOptions = {}) {
    super(options);

    this.procedureRegistry = options.registry ?? PROCEDURE_REGISTRY;
    this.clock = options.clock ?? realClock;
    this.expose = options.expose;
    this.exposeTo = options.exposeTo;
    this.strictCalls = options.strictCalls ?? false;
    if (options.maxDepth !== undefined && (!Number.isSafeInteger(options.maxDepth) || options.maxDepth < 0)) {
      throw new TypeError(`The option maxDepth is a whole number of 0 or more, not ${String(options.maxDepth)}`);
    }
    this.maxDepth = options.maxDepth;
    this.interceptors = options.interceptors ?? [];
    this.recordsCalls = this.interceptors.some(makesApiSpans);
    this.capabilityOptions = {
      capability: options.capability,
      clearanceOrder: options.clearanceOrder,
      resources: options.resources,
      admitItem: options.admitItem,
    };
    this.idempotency = options.idempotency === false ? undefined : new IdempotencyCache(options.idempotency ?? {}, {
      log: (message, fields) => writeLog(options.logger, "warn", message, fields, `[ProcedureServer] ${message}`),
      metrics: this.recordsCalls,
    });
    this.token = options.token;
    this.principalOf = options.principalOf;
    this.authenticate = options.authenticate;
    this.trustBaggage = options.trustBaggage;
    const ambient = options.ambientCredentials ?? (this.principalOf ? "always" : this.authenticate ? "cookies" : undefined);
    this.ambientCredentials = ambient === false ? undefined : ambient;
    this.debugReport =
      typeof options.debug === "function"
        ? options.debug
        : options.debug === true
          ? (report) =>
              // The logger of the server gets the report at the level debug (CLI-87)
              writeLog(
                options.logger,
                "debug",
                report.message,
                { topic: report.topic, requestId: report.requestId, procedure: methodName(report.method), ...(report.detail ? { detail: report.detail } : {}) },
                `[ProcedureServer] ${report.topic} of ${report.requestId}: ${report.message}`,
              )
          : undefined;
    // The limits of the calls: one keyed limiter for each limit, on the clock of the server (CLI-40)
    // A failed release of an in-flight bound goes to the logger: its units count until their lease ends (CLI-132)
    const onReleaseFailure = (limit: string, error: unknown): void => {
      const message = `The limit ${limit} cannot release the units of a call: ${error instanceof Error ? error.message : String(error)}. The units count until their lease ends.`;
      writeLog(options.logger, "warn", message, { limit }, `[ProcedureServer] ${message}`);
    };
    this.callLimits =
      options.limits && options.limits.length > 0 ? callLimiter(options.limits, { clock: this.clock, stores: options.limitStores, onReleaseFailure }) : undefined;
    // The remote events: the server pins events.subscribe, as a host pins host.health (EVENTS.md).
    // The topic rule is its expose rule, so the pin is always on (CLI-47). The publisher that the
    // server makes gets the clock of the server for its re-checks (CLI-44).
    const events = options.events;
    this.publisher = events instanceof EventPublisher ? events : events ? new EventPublisher({ ...events, clock: events.clock ?? this.clock }) : undefined;
    if (this.publisher) this.registerProcedure(this.publisher.procedure, { alwaysOn: true });
    // The live state is a choice of the host, so its expose rule applies to these procedures
    for (const procedure of this.publisher?.live?.procedures ?? []) this.registerProcedure(procedure);

    // Configure collections
    if (options.collections) {
      for (const [name, storage] of Object.entries(options.collections)) {
        this.storages.set(name, storage);
      }
    }

    // Auto-register if enabled
    if (options.autoRegister) {
      this.registerFromRegistry();
    }
  }

  // ===========================================================================
  // RepositoryProvider Implementation
  // ===========================================================================

  /**
   * Get storage for a collection.
   *
   * @param collection - Collection name
   * @returns Storage instance
   * @throws Error if collection not configured
   */
  getStorage<T>(collection: string): CollectionStorage<T> {
    const storage = this.storages.get(collection);
    if (!storage) {
      throw new Error(`Collection storage not configured: ${collection}`);
    }
    return storage as CollectionStorage<T>;
  }

  /**
   * Check if a collection is configured.
   *
   * @param collection - Collection name
   */
  hasCollection(collection: string): boolean {
    return this.storages.has(collection) || this.partitions.has(collection);
  }

  /**
   * The storage of one partition of a collection (roadmap CLI-17).
   *
   * @throws Error if the collection has no partitions
   */
  getPartitionStorage<T>(collection: string, partition: string): CollectionStorage<T> {
    const partitions = this.partitions.get(collection);
    if (!partitions) {
      throw new Error(`Collection has no partitions: ${collection}`);
    }
    return partitions.storageOf(partition) as CollectionStorage<T>;
  }

  /** True when the collection has partitions (roadmap CLI-17). */
  hasPartitions(collection: string): boolean {
    return this.partitions.has(collection);
  }

  /**
   * The partition of a call to a partitioned collection (roadmap CLI-17), from the resolver of
   * `usePartitions`. `null` refuses the call.
   *
   * @throws Error if the collection has no partitions
   */
  resolvePartition(collection: string, ctx: ProcedureContext, requested: string | undefined): string | undefined | null | Promise<string | undefined | null> {
    const partitions = this.partitions.get(collection);
    if (!partitions) {
      throw new Error(`Collection has no partitions: ${collection}`);
    }
    return partitions.resolve(ctx, requested);
  }

  /**
   * Configure the partitions of a collection (roadmap CLI-17). `resolve` gives the partition of
   * each call from its context (the tenant of `ctx.principal`) and the partition that the call asks
   * for: the collection procedures and the subscriptions of `EventPublisher` use it. `storageOf`
   * gives the storage of a partition: give the same storage for the same partition each time.
   * With `close()`, the server closes the storages of the partitions at its stop (`closeStorages()`
   * and `partitionHandles()`). Without `close()`, the host closes them.
   *
   * The name is the raw name, and it can have a dot (roadmap CLI-42 and CLI-75). Each topic
   * encodes the name, so the name and the partition of a topic stay apart
   * (`collectionChangeTopic()`). The partitions of `a` and a storage of `a.b` do not share a topic.
   *
   * @param name - Collection name
   * @param partitions - The storage of each partition, and the resolver
   * @returns this (for chaining)
   */
  usePartitions<T>(name: string, partitions: CollectionPartitions<T>): this {
    this.partitions.set(name, partitions as CollectionPartitions<unknown>);
    return this;
  }

  // ===========================================================================
  // Storage Configuration
  // ===========================================================================

  /**
   * Configure storage for a collection.
   *
   * Without options, the server uses the new storage at once, and the old storage stays as it
   * is. With options, the change is asynchronous (roadmap R28):
   *
   * - `drain`: the server calls `flush()` of the old storage, then it uses the new storage. A
   *   failed flush keeps the old storage and throws. A call that arrives during the flush goes
   *   to the old storage.
   * - `close`: the server closes the old storage after the change. The close of a
   *   `HybridStorage` sends the writes that arrived during the flush. An old storage that another
   *   collection still uses stays open: the server closes it when the last collection leaves it.
   * - The new calls use the new storage at once. Before the close, the server waits for the calls
   *   that took the old storage, for the time of `grace` at most. Before, such a call could fail
   *   because the storage was closed.
   *
   * The name is the raw name, and it can have a dot. Its topic encodes the name (roadmap CLI-75).
   *
   * @param name - Collection name
   * @param storage - Storage backend
   * @param options - Drain and close the old storage
   * @returns this (for chaining), or a promise of it when options are given
   */
  useStorage<T>(name: string, storage: CollectionStorage<T>): this;
  useStorage<T>(name: string, storage: CollectionStorage<T>, options: UseStorageOptions): Promise<this>;
  useStorage<T>(name: string, storage: CollectionStorage<T>, options?: UseStorageOptions): this | Promise<this> {
    if (options === undefined) {
      this.storages.set(name, storage as CollectionStorage<unknown>);
      return this;
    }
    return this.replaceStorage(name, storage as CollectionStorage<unknown>, options);
  }

  /**
   * The change of `useStorage` with options: flush the old storage, change, wait for the calls on
   * the old storage, and close it.
   */
  private async replaceStorage(name: string, storage: CollectionStorage<unknown>, options: UseStorageOptions): Promise<this> {
    const graceMs = optionalMs(options.grace, "grace") ?? TIMER_DEFAULTS.server.storageGraceMs;
    const old = this.storages.get(name);
    const other = old !== undefined && old !== storage ? old : undefined;
    if (other && options.drain) {
      await other.flush?.();
    }
    this.storages.set(name, storage);
    // Another collection that uses the same storage keeps it open. Before, the close broke the
    // calls of that collection (tracker O31).
    if (other && options.close && ![...this.storages.values()].includes(other)) {
      await this.callsOnStorageEnded(other, graceMs);
      await other.close();
    }
    return this;
  }

  /** A promise that resolves when no call uses the storage, or when `graceMs` ends. */
  private callsOnStorageEnded(storage: CollectionStorage<unknown>, graceMs: number): Promise<void> {
    const use = this.storageUses.get(storage);
    if (!use || graceMs <= 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = (): void => {
        cancel();
        const index = use.waiters.indexOf(done);
        if (index >= 0) use.waiters.splice(index, 1);
        resolve();
      };
      const cancel = this.clock.after(graceMs, done);
      use.waiters.push(done);
    });
  }

  /**
   * The repository of one call. The call is a user of each storage that it takes, until
   * `release()`. Then a close of `useStorage` can go on.
   */
  private callRepository(): { repository: RepositoryProvider; release: () => void } {
    const taken = new Set<CollectionStorage<unknown>>();
    let released = false;
    const take = <T>(storage: CollectionStorage<unknown>): CollectionStorage<T> => {
      if (!released && !taken.has(storage)) {
        taken.add(storage);
        const use = this.storageUses.get(storage) ?? { calls: 0, waiters: [] };
        use.calls++;
        this.storageUses.set(storage, use);
      }
      return storage as CollectionStorage<T>;
    };
    const repository: RepositoryProvider = {
      getStorage: <T>(collection: string): CollectionStorage<T> => take<T>(this.getStorage<unknown>(collection)),
      getPartitionStorage: <T>(collection: string, partition: string): CollectionStorage<T> => take<T>(this.getPartitionStorage<unknown>(collection, partition)),
      hasPartitions: (collection: string): boolean => this.hasPartitions(collection),
      resolvePartition: (collection: string, ctx: ProcedureContext, requested: string | undefined) => this.resolvePartition(collection, ctx, requested),
      hasCollection: (collection: string): boolean => this.hasCollection(collection),
    };
    const release = (): void => {
      if (released) return;
      released = true;
      for (const storage of taken) {
        const use = this.storageUses.get(storage);
        if (!use || --use.calls > 0) continue;
        this.storageUses.delete(storage);
        for (const waiter of use.waiters.slice()) waiter();
      }
    };
    return { repository, release };
  }

  /**
   * Configure multiple storages at once.
   *
   * @param storages - Map of collection names to storage backends
   * @returns this (for chaining)
   */
  useStorages(storages: Record<string, CollectionStorage<unknown>>): this {
    for (const [name, storage] of Object.entries(storages)) {
      this.storages.set(name, storage);
    }
    return this;
  }

  /**
   * Get all configured collection names.
   */
  getCollectionNames(): string[] {
    return Array.from(this.storages.keys());
  }

  // ===========================================================================
  // Procedure Registration
  // ===========================================================================

  /**
   * Register a procedure as a server handler (a pin). The server keeps this procedure object. A
   * procedure of the registry at the same path comes first when the server serves the registry.
   *
   * The expose rule of the server applies to the pin, as to a procedure of the registry (CLI-47).
   * With `alwaysOn`, the server serves the pin also when the rule does not match its path. Only
   * the procedures of a host (`host.*`) and `events.subscribe` set it.
   *
   * @param procedure - Procedure definition
   * @param options - `alwaysOn`: the expose rule does not apply to this pin
   */
  registerProcedure(procedure: AnyProcedure, options: RegisterProcedureOptions = {}): void {
    // Must have a handler
    if (!procedure.handler) {
      throw new Error(`Procedure at ${pathToKey(procedure.path)} has no handler`);
    }
    // The path must make a method: this throws for an empty path. One segment or more is valid (CLI-28)
    pathToMethod(procedure.path);
    this.pinnedProcedures.set(pathToKey(procedure.path), { procedure, alwaysOn: options.alwaysOn === true });
  }

  /**
   * Register multiple procedures. The options apply to each one.
   *
   * @param procedures - Array of procedures
   * @param options - `alwaysOn`: the expose rule does not apply to these pins
   */
  registerProcedures(procedures: AnyProcedure[], options: RegisterProcedureOptions = {}): void {
    for (const procedure of procedures) {
      this.registerProcedure(procedure, options);
    }
  }

  /**
   * Register a procedure module. The options apply to each procedure of the module.
   *
   * @param module - Module with procedures array
   * @param options - `alwaysOn`: the expose rule does not apply to these pins
   */
  registerModule(module: ProcedureModule, options: RegisterProcedureOptions = {}): void {
    this.registerProcedures(module.procedures, options);
  }

  /**
   * Serve the procedures of the registry. The server looks up each request in the registry when
   * the request arrives, so a later registration, an override or an unregistration takes effect
   * at once. A procedure without a handler (a stub synced from storage, BUGS-2026-07 H14/H28) or
   * outside the expose rule is not served.
   */
  registerFromRegistry(): void {
    this.servesRegistry = true;
  }

  /** True when the expose rule of the server matches the path, or when the server has no rule. */
  private exposes(path: ProcedurePath): boolean {
    return !this.expose || this.expose(path);
  }

  /**
   * The procedure that answers a method, or undefined. The registry comes first (when the server
   * serves it), then the pinned procedures. The expose rule applies to both, and only an
   * `alwaysOn` pin is outside it (CLI-47). Before, each pin was outside the rule, so an `exclude`
   * of the host policy did not hide a collection procedure.
   */
  private resolveProcedure(method: Method): AnyProcedure | undefined {
    const path = methodToPath(method);
    if (this.servesRegistry) {
      const procedure = this.procedureRegistry.get(path);
      if (procedure?.handler && this.exposes(procedure.path)) {
        return procedure;
      }
    }
    const pin = this.pinnedProcedures.get(pathToKey(path));
    return pin && (pin.alwaysOn || this.exposes(pin.procedure.path)) ? pin.procedure : undefined;
  }

  /**
   * The handlers that `register()` added come first (exact or pattern matches). Then the server
   * looks up the procedure of the method.
   *
   * The expose rule of the face of the request (`request.expose`) comes before both. A path
   * outside it has no handler, also a handler of `register()` and an `alwaysOn` pin. A rule that is
   * not a function admits no path, so a face that sets a wrong value does not open the server.
   *
   * A handler of `register()` gets the same admission as a procedure: the refusal while the server
   * stops, the token, the request hook, `authenticate` and the limits. It counts as a call in flight.
   */
  protected override findHandler(method: Method, request?: ServerRequest<unknown>): ServerHandler | null {
    if (request?.expose !== undefined) {
      const rule: unknown = request.expose;
      if (typeof rule !== "function" || rule(methodToPath(method)) !== true) return null;
    }
    const handler = super.findHandler(method);
    if (handler) {
      const target = { path: methodToPath(method) };
      return async (request) => {
        const admission = await this.admitCall(target, request);
        if (admission.refusal) return admission.refusal;
        const hidden = this.hiddenFrom(request, target.path, method);
        if (hidden) {
          await admission.release?.();
          return hidden;
        }
        return this.tracked(() => handler(request), admission.release);
      };
    }
    const procedure = this.resolveProcedure(method);
    return procedure ? (request) => this.invoke(procedure, request) : null;
  }

  /**
   * A miss of a lazy registry loads the packages of the path, then the server looks up the
   * handler again (roadmap O93). An eager registry, or a server that does not serve its registry,
   * finds no handler here.
   */
  protected override findLateHandler(method: Method, request: ServerRequest<unknown>): Promise<ServerHandler | null> | null {
    const start = performance.now();
    const late = this.lateHandler(method, request, start);
    // The server finds no handler: the call gets NOT_FOUND, and its point has the method _OTHER
    if (late === null) {
      this.recordUninvoked(OTHER_METHOD, start, { type: "error", code: "NOT_FOUND", message: new HandlerNotFoundError(method).message });
      return null;
    }
    return late.then((handler) => {
      if (handler === null) this.recordUninvoked(OTHER_METHOD, start, { type: "error", code: "NOT_FOUND", message: new HandlerNotFoundError(method).message });
      return handler;
    });
  }

  /** The handler of `findLateHandler()`: a procedure of a lazy registry, or null. */
  private lateHandler(method: Method, request: ServerRequest<unknown>, start: number): Promise<ServerHandler | null> | null {
    if (!this.servesRegistry || !this.procedureRegistry.lazy) return null;
    const path = methodToPath(method);
    // A path outside the expose rule of the face loads nothing, as findHandler() gives it no handler
    if (request.expose !== undefined) {
      const rule: unknown = request.expose;
      if (typeof rule !== "function" || rule(path) !== true) return null;
    }
    return (async (): Promise<ServerHandler | null> => {
      // Only an admitted request loads packages (audit 2026-11-08). Before, a caller with no
      // credentials loaded packages, and got the load errors of the packages.
      const refusal = await this.admit(request);
      if (refusal) {
        // The path is not known before the load, so the point has the method _OTHER
        this.recordUninvoked(OTHER_METHOD, start, refusal.status);
        return () => Promise.resolve(refusal);
      }
      await this.procedureRegistry.resolve(path);
      return this.findHandler(method, request);
    })();
  }

  /**
   * Run a procedure for a request. A keyed call to a procedure that is not repeatable runs one
   * time for its key (R1).
   */
  private async invoke(procedure: AnyProcedure, request: ServerRequest<unknown>): Promise<ServerResponse<unknown>> {
    const start = performance.now();
    const key = pathToKey(procedure.path);
    const admission = await this.admitCall(procedure, request);
    if (admission.refusal) {
      this.recordUninvoked(key, start, admission.refusal.status);
      return admission.refusal;
    }
    // An alwaysOn pin is outside each expose rule, also the rule of the principal
    const pin = this.pinnedProcedures.get(key);
    const hidden = pin?.alwaysOn === true && pin.procedure === procedure ? undefined : this.hiddenFrom(request, procedure.path, request.method);
    if (hidden) {
      await admission.release?.();
      this.recordUninvoked(key, start, hidden.status);
      return hidden;
    }
    let own: AbortController | undefined;
    const signalOf = (first: AbortSignal | undefined): AbortSignal => {
      if (!first || this.lifetime.signal.aborted) return joinSignals(first, this.lifetime.signal);
      own = new AbortController();
      this.running.add(own);
      return joinSignals(first, own.signal);
    };
    return this.tracked(() => {
      const idempotencyKey = this.idempotency ? idempotencyKeyOf(request.metadata) : undefined;
      // The key of the cache has the principal: another caller with the same key does not get the
      // result of this call (audit s21). The JSON text keeps the three parts apart.
      const principal = request.principal ? JSON.stringify([request.principal.via, request.principal.id]) : "";
      return idempotencyKey === undefined || isRepeatable(effectsOf(procedure))
        ? this.run(procedure, request, signalOf(request.signal ?? request.scope?.signal), start, request.scope)
        : this.runKeyed(procedure, request, JSON.stringify([key, principal, idempotencyKey]), start);
    }, admission.release, () => own && this.running.delete(own));
  }

  /**
   * This method records one point of `rpc.server.call.duration` for a call with no invocation. A
   * refusal at the door and a repeat of a keyed call are such calls. The interceptors do not see them.
   * `method` is the key of the procedure, or `_OTHER` for an unknown path. `from` is the context of the
   * point: a repeat has its own span in it.
   */
  private recordUninvoked(method: string, start: number, status: Status | Pick<Extract<Status, { type: "error" }>, "type" | "code" | "message">, from: Context = otelContext.active()): void {
    if (!this.recordsCalls) return;
    const error = status.type === "error" ? Object.assign(new Error(status.message), { code: status.code }) : undefined;
    recordServedCall(method, performance.now() - start, error, from);
  }

  /** The expose rule of the principal of a request, or undefined when the server has none. */
  private ruleOf(request: ServerRequest<unknown>): ((path: ProcedurePath) => boolean) | undefined {
    return this.exposeTo?.(request.principal);
  }

  /**
   * The `NOT_FOUND` response of a path outside the expose rule of the principal, or undefined. Its
   * message is the message of a path with no procedure, so the caller does not learn that it exists.
   */
  private hiddenFrom(request: ServerRequest<unknown>, path: ProcedurePath, method: Method): ServerResponse<unknown> | undefined {
    const rule = this.ruleOf(request);
    if (!rule || rule(path) === true) return undefined;
    return {
      id: request.id,
      status: { type: "error", code: "NOT_FOUND", message: new HandlerNotFoundError(method).message, retryable: false },
      metadata: {},
    };
  }

  /**
   * The checks of a call at the door of the server, for a procedure and for a handler of
   * `register()`: the refusal while the server stops, `admit()` and the limits. The function gives
   * the refusal, or the admission of the call with the release of its units (CLI-132).
   */
  private async admitCall(target: LimitTarget, request: ServerRequest<unknown>): Promise<LimitAdmission> {
    if (this.draining) {
      // The server stops: a client can send the call to another server, or again later (R14)
      return {
        refusal: {
          id: request.id,
          status: { type: "error", code: "UNAVAILABLE", message: "The server is stopping", retryable: true },
          metadata: {},
        },
      };
    }
    const refusal = await this.admit(request);
    if (refusal) return { refusal };
    // The limits come after the authentication, so a key can read the principal (CLI-40)
    return this.limit(target, request);
  }

  /**
   * This method counts a call in flight until its response, or until the end of its stream. So
   * `drain()` waits for the call. At that end, the call gives back the units that it holds in the
   * in-flight bounds (CLI-132), before the response goes to the face. Thus `drain()` also waits for the release.
   */
  private async tracked(run: () => Promise<ServerResponse<unknown>> | ServerResponse<unknown>, release?: CallLimitRelease, unlink?: () => void): Promise<ServerResponse<unknown>> {
    this.calls++;
    // Without a release, the end of the call is synchronous, as before CLI-132
    const ended = (): Promise<void> | undefined => {
      unlink?.();
      if (!release) {
        this.callEnded();
        return undefined;
      }
      return release().finally(() => this.callEnded());
    };
    let response: ServerResponse<unknown> | undefined;
    try {
      response = await run();
    } finally {
      // A stream is in flight until its end; another response is done now
      if (!response?.stream) {
        const releasing = ended();
        if (releasing) await releasing;
      }
    }
    // A stream that its reader closes before the first item ends the call too (audit s21)
    if (response.stream) response = { ...response, stream: releasedAtEnd(response.stream, ended) };
    return response;
  }

  /**
   * The token check and the principal of a request (roadmap R18). The request hook reads the
   * credentials of a network request first: a bearer token, a principal and a narrowing. A
   * network request must present the token. Only a local request (`LOCAL_CREDENTIALS`) skips the
   * hook and the token. A request without credentials is not local: a server with a token or a
   * request hook refuses it, and the hook does not run (CLI-1). The authenticate function gives
   * the principal. The credentials of an admission of this server (`admission()`) skip the
   * checks: the request gets the principal and the narrowing of that admission (CLI-2b). The
   * function gives an UNAUTHORIZED response, or undefined when the request passes. The checks
   * run one time for each request object.
   */
  private admit(request: ServerRequest<unknown>): Promise<ServerResponse<unknown> | undefined> {
    let result = this.admitted.get(request);
    if (result === undefined) {
      result = this.checkRequest(request);
      this.admitted.set(request, result);
    }
    return result;
  }

  /** The checks of `admit()` for one request object. */
  private async checkRequest(request: ServerRequest<unknown>): Promise<ServerResponse<unknown> | undefined> {
    const unauthorized = (message: string): ServerResponse<unknown> => ({
      id: request.id,
      status: { type: "error", code: "UNAUTHORIZED", message, retryable: false },
      metadata: {},
    });
    // A face admitted the network request of this call one time (CLI-2b): the checks do not run
    // again. Only this server makes such credentials, so a copy or a forgery has no entry.
    const admitted = request.credentials !== undefined ? this.admissions.get(request.credentials) : undefined;
    if (admitted) {
      if (admitted.trusted) this.trustedCallers.add(request);
      if (admitted.principal) request.principal = admitted.principal;
      if (admitted.narrowing) {
        const order = this.capabilityOptions.clearanceOrder;
        request.narrowing = request.narrowing ? joinNarrowing(request.narrowing, admitted.narrowing, order) : admitted.narrowing;
      }
      return undefined;
    }
    // Only a local request skips the token and the request hook (CLI-1). A face that sets no
    // credentials skips neither: the server refuses it, and the hook does not run. Before, such a
    // request passed as a request of this process.
    if (request.credentials === undefined && (this.token !== undefined || this.principalOf !== undefined)) {
      return unauthorized("Unauthorized: this server authenticates each request, and the request has no credentials");
    }
    // A local face (this process, MCP over stdio, a message port) sets the local marker. The
    // marker key is a symbol, so a request from the network cannot carry it (CLI-1).
    const credentials = isLocalCredentials(request.credentials) ? undefined : request.credentials;
    // A local caller is a part of this process: it can set the baggage (C10)
    if (isLocalCredentials(request.credentials)) this.trustedCallers.add(request);
    let identity: RequestIdentity | undefined;
    if (this.principalOf && credentials !== undefined) {
      try {
        identity = await this.principalOf(credentials, request);
      } catch {
        identity = undefined;
      }
      if (!identity) return unauthorized("Unauthorized: the server did not accept the credentials");
    }
    if (this.token !== undefined && credentials !== undefined) {
      const bearer = identity?.bearer ?? credentials.bearer;
      if (!tokenMatches(this.token, bearer)) return unauthorized("Unauthorized: this server requires its token");
      request.principal = { id: "token", via: "token" };
      // A caller with the token of the server is a service of the operator: it can set the baggage (C10)
      this.trustedCallers.add(request);
    }
    if (identity?.principal) request.principal = identity.principal;
    if (identity?.narrowing) {
      const order = this.capabilityOptions.clearanceOrder;
      request.narrowing = request.narrowing ? joinNarrowing(request.narrowing, identity.narrowing, order) : identity.narrowing;
    }
    if (this.authenticate) {
      let principal: Principal | undefined;
      try {
        principal = await this.authenticate(request);
      } catch {
        principal = undefined;
      }
      if (!principal) return unauthorized("Unauthorized: the server did not accept the credentials");
      request.principal = principal;
    }
    // A layer before the face can authenticate the request. Its principal is the identity of the scope.
    if (request.principal === undefined && request.scope?.identity !== undefined) request.principal = request.scope.identity;
    return undefined;
  }

  /**
   * The limits of a call (CLI-40): one unit of each limit that covers it. The function gives a
   * `RATE_LIMITED` refusal, or the admission with the release of the units of the in-flight bounds
   * (CLI-132). A key or a cover function that throws gives `INTERNAL_ERROR`, so a defect of a limit
   * does not let a call in.
   */
  private async limit(target: LimitTarget, request: ServerRequest<unknown>): Promise<LimitAdmission> {
    if (!this.callLimits) return {};
    try {
      const entry = await this.callLimits.enter(limitedCall(target, request));
      return entry.refused ? { refusal: rateLimitedResponse(request.id, entry.refused) } : { release: entry.release };
    } catch (error) {
      const message = `The limits of the server cannot admit the call: ${error instanceof Error ? error.message : String(error)}`;
      return { refusal: errorResponse(request.id, Object.assign(new Error(message), { code: "INTERNAL_ERROR" }), request) };
    }
  }

  /**
   * The limits of a nested call: the units of each limit without `nested: false` that covers it. The
   * method throws a refusal as a `CallLimitError`, so the error has the code, the wait and the
   * metadata of a refusal at the door. A key or a cover function that throws gives `INTERNAL_ERROR`.
   * The method gives the release of the units of the in-flight bounds, and the invocation calls it
   * at the end of the nested call (CLI-132).
   */
  private async limitNested(invocation: Invocation, request: ServerRequest<unknown>): Promise<CallLimitRelease | undefined> {
    const limits = this.callLimits;
    if (!limits) return undefined;
    let entry: CallEntry;
    try {
      entry = await limits.enter(limitedCall(invocation.procedure, request, { depth: invocation.depth, input: invocation.input }));
    } catch (error) {
      const message = `The limits of the server cannot admit the nested call of ${pathToKey(invocation.path)}: ${error instanceof Error ? error.message : String(error)}`;
      throw Object.assign(new Error(message), { code: "INTERNAL_ERROR" });
    }
    if (entry.refused) throw new CallLimitError(rateLimitedResponse(request.id, entry.refused, `the nested call of ${pathToKey(invocation.path)}`));
    return entry.release;
  }

  /** One call in flight ended: `drain()` can end when it was the last one. */
  private callEnded(): void {
    this.calls--;
    if (this.calls === 0) {
      const waiters = this.idleWaiters;
      this.idleWaiters = [];
      for (const waiter of waiters) waiter();
    }
  }

  /**
   * The number of calls in flight, streams included.
   *
   * @deprecated Use `inFlight()`, the stop part of the same count (CLI-5).
   */
  get callsInFlight(): number {
    return this.calls;
  }

  /** True from `stopIntake()` until the next `start()`: the server refuses new calls. */
  get stopping(): boolean {
    return this.draining;
  }

  /**
   * This method tells if the server admits a connection with these credentials, before its first
   * call. It uses the path of each call: the request hook, the token check and the authenticate
   * function (R18, CLI-2a). A face of connections refuses the upgrade when it gives false (CLI-7).
   * A request hook that accepts empty credentials (`{}`) with an empty identity admits the
   * connection.
   */
  async admits(credentials: Credentials): Promise<boolean> {
    return (await this.admit(credentialsRequest("connection", credentials))) === undefined;
  }

  /**
   * This method gives the principal of a request with these credentials, before a call (CLI-69).
   * It uses the path of each call: the request hook, the token check and the authenticate
   * function. It gives undefined when the server refuses the credentials, or when the request has
   * no principal. The MCP face uses it for the fair share of its task store. Each use runs the
   * request hook and the authenticate function one more time.
   */
  async identify(credentials: Credentials): Promise<Principal | undefined> {
    const request = credentialsRequest("identify", credentials);
    return (await this.admit(request)) === undefined ? request.principal : undefined;
  }

  /**
   * This method admits a network request one time, before its calls (CLI-2b). It runs the checks
   * of each call: the request hook, the token check and the authenticate function. The admitted
   * credentials are a new object. A call with them gets the principal and the narrowing of the
   * admission, and the checks do not run again for it. Only the admitted object skips the checks:
   * a copy of it and the credentials of another server go through them. A face gives the
   * admitted credentials only to the calls of the same network request.
   */
  async admission(credentials: Credentials): Promise<Admission> {
    const request = credentialsRequest("admission", credentials);
    const refusal = await this.admit(request);
    if (refusal) {
      return { ok: false, code: "UNAUTHORIZED", message: refusal.status.type === "error" ? refusal.status.message : "Unauthorized" };
    }
    const admitted: Credentials = Object.freeze({ ...credentials });
    this.admissions.set(admitted, { principal: request.principal, narrowing: request.narrowing, trusted: this.trustedCallers.has(request) });
    return { ok: true, credentials: admitted, ...(request.principal ? { principal: request.principal } : {}) };
  }

  /**
   * Run a keyed call one time. The run continues when its caller goes away, so that the next try
   * gets its result: only the deadline of the call and the stop of the server end it. A stream
   * still stops with its caller, because nobody can read it again. The stop of the server ends a
   * stream until its last item, as on the path without a key.
   */
  private async runKeyed(procedure: AnyProcedure, request: ServerRequest<unknown>, cacheKey: string, start: number): Promise<ServerResponse<unknown>> {
    const { result, first, restored } = this.idempotency!.run(
      cacheKey,
      async () => {
        const detached = new AbortController();
        const stopRun = (): void => detached.abort();
        const unlink = (): void => {
          this.lifetime.signal.removeEventListener("abort", stopRun);
          request.signal?.removeEventListener("abort", stopRun);
        };
        this.lifetime.signal.addEventListener("abort", stopRun, { once: true });
        // The run does not stop with its caller, so its scope is an entry of its own next to the
        // scope of the request
        const scope = request.scope && requestEntry(request.scope, pathToKey(procedure.path), { trace: request.scope.trace });
        const end = (): void => {
          unlink();
          if (scope) endScope(scope, (error) => writeLog(this.logger, "error", "A resource of a call did not close", { requestId: request.id, error }, "[ProcedureServer] A resource of a call did not close:", error));
        };
        let response: ServerResponse<unknown> | undefined;
        try {
          response = await this.run(procedure, request, detached.signal, start, scope);
        } finally {
          // A response without a stream is done. A stream keeps the link until its end.
          if (!response?.stream) end();
        }
        if (!response.stream) return response;
        // A stream follows its caller again
        if (request.signal?.aborted) detached.abort();
        else request.signal?.addEventListener("abort", stopRun, { once: true });
        return { ...response, stream: releasedAtEnd(response.stream, end) };
      },
      // A retryable error lets the next try run again: the handler said that a retry is safe
      ({ status, stream }) => {
        if (status.type === "error" && status.retryable) return false;
        // The store keeps the JSON text that a network caller gets. A stream has no text before its
        // end. An error after the stop of the server started can be a cut of the run, so it stays out
        // of the store and the next call with the key runs again.
        return stream || (status.type === "error" && this.lifetime.signal.aborted) ? "memory" : true;
      },
    );
    if (first) {
      const response = await result;
      // The store had the result of a run before a restart: this call is a repeat
      if (restored()) return this.repeated(procedure, request, result, "store", start);
      if (!response.stream) return response;
      // A stream that ends with a retryable error lets the next try run again too. Thus the retry
      // of a stream that fails before its first item runs the procedure again (CLI-68).
      const forget = (): void | Promise<void> => this.idempotency!.forget(cacheKey, result);
      // The store gets the answer to a repeat at the end of the stream. A stop of the server cuts the stream.
      const settle = (): void | Promise<void> => (this.lifetime.signal.aborted ? undefined : this.idempotency!.settle(cacheKey, result, duplicateStream(request.id)));
      return { ...response, stream: closableUnread(keyedStream(response.stream, forget, settle), response.stream) };
    }
    return this.repeated(procedure, request, result, "memory", start);
  }

  /**
   * The answer to a repeat of a keyed call: the result of the first run, with no invocation. So
   * the repeat records its own point and its own `SERVER` span. The span has the event of the hit.
   */
  private async repeated(
    procedure: AnyProcedure,
    request: ServerRequest<unknown>,
    result: Promise<ServerResponse<unknown>>,
    source: "memory" | "store",
    start: number,
  ): Promise<ServerResponse<unknown>> {
    const key = pathToKey(procedure.path);
    const caller = this.recordsCalls ? this.openCall(request) : undefined;
    const span = caller && startHostSpan(key, caller, request.metadata ?? {}).span;
    const active = caller && span ? trace.setSpan(caller, span) : caller;
    if (active && span) recordCallSpan(active);
    // A run that throws gives its error to each repeat. A wait that the caller stopped is not a hit.
    const first = await untilAborted(result.catch((error: unknown) => errorResponse(request.id, error, request)), request.signal);
    const response = !first
      ? errorResponse(request.id, new InvocationError("ABORTED", "The request was aborted", procedure.path), request)
      : first.stream
        ? duplicateStream(request.id)
        : { ...first, id: request.id };
    const { status } = response;
    this.recordUninvoked(key, start, status, active);
    if (first && active) {
      recordIdempotencyHit(key, source, active);
      span?.addEvent(IDEMPOTENCY_HITS, { [IDEMPOTENCY_SOURCE]: source });
    }
    if (span) endApiSpan(span, status.type === "error" ? Object.assign(new Error(status.message), { code: status.code }) : undefined, SpanKind.SERVER);
    return response;
  }

  /**
   * The capability of a request. It comes from the server, never from the request. The remaining
   * time of the caller and the narrowing of the request can only make it narrower
   * (CAPABILITIES-2026-10, decision 9). Two different clearances without an order throw.
   *
   * The narrowing key of the call (`procedure-narrowing`, CLI-30) is not part of it. The
   * invocation applies the key for each face, after the narrowing of the request hook.
   */
  private capabilityOf(request: ServerRequest<unknown>): Capability | undefined {
    const { capability, clearanceOrder } = this.capabilityOptions;
    const base = withRequestTimeout(typeof capability === "function" ? capability(request) : capability, request, clearanceOrder);
    return request.narrowing ? narrowCapability(base, request.narrowing, clearanceOrder) : base;
  }

  /** The debug reports of the notes of the narrowing of a request (CLI-30), or undefined when `debug` is off. */
  private narrowingReports(request: ServerRequest<unknown>): ((notes: readonly NarrowingNote[]) => void) | undefined {
    const report = this.debugReport;
    if (!report) return undefined;
    return (notes) => {
      for (const note of notes) {
        report({ topic: "narrowing", requestId: request.id, method: request.method, message: note.message, detail: { field: note.field, kind: note.kind, ...(note.code ? { code: note.code } : {}) } });
      }
    };
  }

  /** True when the caller of `request` can set the baggage of the call (C10). */
  private trustsCaller(request: ServerRequest<unknown>): boolean {
    if (this.trustedCallers.has(request)) return true;
    if (!this.trustBaggage) return false;
    try {
      return this.trustBaggage(request) === true;
    } catch {
      return false;
    }
  }

  /** This method makes the context of the call of `request`, and keeps its slot for the log lines after the call. */
  private openCall(request: ServerRequest<unknown>): Context {
    const trusted = this.trustsCaller(request);
    const { context, slot } = withCallSlot(
      withCallerTrust(servedCallContext(callerContext(request.metadata ?? {}, trusted, contextOfScope(request.scope)), enduserOf(request.principal)), trusted)
    );
    this.callSlots.set(request, slot);
    return context;
  }

  /**
   * The context of the log lines about `request`: the context of its SERVER span, with the
   * `request.id` and the `enduser.id` of the call. A request that was refused before its call
   * gets the trace of its caller and a `request.id` of its own.
   */
  protected override contextOfCall(request: ServerRequest<unknown>): Context {
    return this.callSlots.get(request)?.active ?? this.openCall(request);
  }

  /** Run a procedure for a request with a signal, in a scope. `start` is the time at which the server got the call. */
  private async run(procedure: AnyProcedure, request: ServerRequest<unknown>, signal: AbortSignal | undefined, start: number, scope: Scope | undefined): Promise<ServerResponse<unknown>> {
    // The call uses the storages that it takes until its end: the end of a stream, for a stream
    const { repository, release } = this.callRepository();
    let streams = false;
    try {
      // One invocation path for every host (ARCHITECTURE-PROPOSALS P1): input validation, the
      // context, the expose rule for nested calls (BUGS-2026-07 H18) and output validation
      const { clearanceOrder, resources, admitItem } = this.capabilityOptions;
      let capability: Capability | undefined;
      try {
        capability = this.capabilityOf(request);
      } catch (error) {
        const message = `The server cannot narrow the capability of the request: ${error instanceof Error ? error.message : String(error)}`;
        const refusal = errorResponse(request.id, Object.assign(new Error(message), { code: "INTERNAL_ERROR" }), request);
        this.recordUninvoked(pathToKey(procedure.path), start, refusal.status);
        return refusal;
      }
      // The handler runs in the context of its caller (C10): its trace always, its baggage only
      // when the caller is trusted. The context also has the request.id of the call and the
      // enduser.id of its principal, so each span and log record of the call carries them.
      const caller = this.openCall(request);
      const output = await otelContext.with(caller, () => invokeProcedure(procedure, request.payload, {
        registry: this.procedureRegistry,
        metadata: request.metadata,
        signal,
        // The context of the call comes from the scope of its request, and the nested calls are its children
        ...(scope !== undefined ? { scope } : {}),
        // What the face of the call offers: it asks the person, and it shows the progress (CLI-12)
        ...(request.elicit ? { elicit: request.elicit } : {}),
        // The objects with a state of the owner of the request
        ...(request.handles ? { handles: request.handles } : {}),
        ...(request.progress ? { progress: request.progress } : {}),
        repository,
        // The rule of the face of the request meets the rule of the server, also for each nested call
        // The rule of the principal meets the two rules too
        expose: meetExpose(request.expose !== undefined ? meetExpose(this.expose, request.expose) : this.expose, this.ruleOf(request)),
        strictCalls: this.strictCalls,
        // The depth limit of the nested calls: a procedure that calls itself stops there
        ...(this.maxDepth !== undefined ? { maxDepth: this.maxDepth } : {}),
        interceptors: this.interceptors,
        capability,
        clearanceOrder,
        resources,
        admitItem,
        // The limits without nested: false take the units of each nested call too
        ...(this.callLimits?.coversNested ? { admitNested: (invocation: Invocation) => this.limitNested(invocation, request) } : {}),
        // The parts of the narrowing key without effect go to the debug reports (CLI-30)
        onNarrowingNotes: this.narrowingReports(request),
        // The principal of the authentication: ctx.principal, and the nested calls (R18)
        ...(request.principal !== undefined ? { principal: request.principal } : {}),
        // The bus of the remote events is the bus of the procedures (EVENTS.md)
        ...(this.publisher ? { bus: this.publisher.bus } : {}),
      }));
      if (output.kind === "stream") {
        // The faces that collect a stream read this mark (roadmap R15)
        const unbounded = (procedure.metadata as { stream?: { unbounded?: boolean } } | undefined)?.stream?.unbounded === true;
        streams = true;
        return {
          id: request.id,
          status: { type: "success", code: 200 },
          stream: releasedAtEnd(output.items, release),
          metadata: unbounded ? { [STREAM_METADATA_KEY]: "unbounded" } : {},
        };
      }
      return { id: request.id, status: { type: "success", code: 200 }, payload: output.value, metadata: {} };
    } catch (error) {
      return errorResponse(request.id, error, request);
    } finally {
      if (!streams) release();
    }
  }

  /**
   * Register collection procedures for a specific collection.
   * Creates standard CRUD procedures using the configured storage.
   *
   * The expose rule of the server applies to these procedures (CLI-47). A rule that does not
   * match `collections.<name>.*` hides them, and an `exclude` of the host policy hides one of them.
   *
   * @param collectionName - Collection name
   * @param options - The query policy of `find`. `$regex` is off unless the policy permits it.
   */
  registerCollectionProcedures(collectionName: string, options?: CollectionProceduresOptions): void {
    // Uses a top-level import; require() is not available in this ESM package and
    // previously threw "Cannot find module" on every call. See BUGS-2026-07 H13.
    const procedures = createCollectionProcedures(collectionName, options);

    // Register with the procedure registry first
    this.procedureRegistry.registerAll(procedures);

    // Then register as server handlers
    this.registerProcedures(procedures);
  }

  // ===========================================================================
  // Utility Methods
  // ===========================================================================

  /** The paths that the server serves now: the same rule as `resolveProcedure()`. */
  private servedKeys(): Set<string> {
    const keys = new Set<string>();
    for (const [key, pin] of this.pinnedProcedures) {
      if (pin.alwaysOn || this.exposes(pin.procedure.path)) keys.add(key);
    }
    if (this.servesRegistry) {
      for (const procedure of this.procedureRegistry.getAll()) {
        if (procedure.handler && this.exposes(procedure.path)) {
          keys.add(pathToKey(procedure.path));
        }
      }
    }
    return keys;
  }

  /**
   * Get count of the procedures that the server serves now.
   */
  get procedureCount(): number {
    return this.servedKeys().size;
  }

  /**
   * This method loads each package of a lazy registry that the server serves (roadmap O93). Then
   * `procedureCount` and the lists count each procedure. For an eager registry it does nothing.
   */
  async loadAll(): Promise<void> {
    if (this.servesRegistry && this.procedureRegistry.lazy) await this.procedureRegistry.loadAll();
  }

  /**
   * Check if the server serves a procedure now.
   *
   * @param path - Procedure path
   */
  /**
   * The registry that this server serves. A face of the server (the MCP transport) lists its
   * tools from it: with an explicit registry (`createRegistry()`), the global registry is not the
   * server's.
   */
  getRegistry(): ProcedureRegistry {
    return this.procedureRegistry;
  }

  hasProcedure(path: ProcedurePath): boolean {
    return this.resolveProcedure(pathToMethod(path)) !== undefined;
  }

  /**
   * This method gives the procedure that answers a method now, or undefined. The registry comes
   * first, then the pinned procedures. A host reads the effects of the procedure for the
   * idempotency of each request (decision D3, CLI-7).
   */
  procedureOf(method: Method): AnyProcedure | undefined {
    return this.resolveProcedure(method);
  }

  /**
   * This method tells if a call of a method is repeatable: the declared effects of its procedure
   * give the same state after a second start (`isRepeatable`). A face reads it when its stop cuts a
   * call (CLI-48). The host uses the same rule. An unknown method is not repeatable.
   */
  isRepeatableCall(method: Method): boolean {
    const procedure = this.resolveProcedure(method);
    return procedure !== undefined && isRepeatable(effectsOf(procedure));
  }

  /**
   * This method gives the keyed limiters of the option `limits`, in its sequence (CLI-40). A host
   * declares each one on its service with `svc.limiter(limiter.name, limiter.spec)`, so
   * `describe()` and `lint()` see it.
   */
  limiters(): readonly KeyedLimiter[] {
    return this.callLimits?.limiters ?? [];
  }

  /**
   * This function publishes an event on the bus of the server: the bus of the option `events`, or
   * the global bus. Each subscription of the topic gets it (`documentation/EVENTS.md`).
   *
   * @param topic - The topic: a channel of the bus
   * @param data - The data of the event. It crosses the wire as JSON.
   */
  publish<T>(topic: string, data: T): void {
    (this.publisher?.bus ?? getGlobalEventBus()).emit(topic, data);
  }

  /**
   * This method closes each storage one time, also a storage of two collections, and removes the
   * storages from the server. It also closes each partitions object one time with its `close()`,
   * and removes its collections. A closed storage rejects each operation, so the server does not keep
   * it. Before a new `start()`, give the storages again with `useStorage()` and `usePartitions()`.
   * Partitions without `close()` stay on the server.
   */
  async closeStorages(): Promise<void> {
    const storages = new Set(this.storages.values());
    this.storages.clear();
    const partitions = this.takeClosablePartitions();
    const results = await Promise.allSettled([
      ...Array.from(storages, (storage) => storage.close()),
      ...Array.from(partitions, async (each) => each.close?.()),
    ]);
    const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failed) throw failed.reason;
  }

  /** The partitions objects with `close()`, one time each. Their collections leave the server. */
  private takeClosablePartitions(): Set<CollectionPartitions<unknown>> {
    const closable = new Set<CollectionPartitions<unknown>>();
    for (const [name, partitions] of [...this.partitions]) {
      if (!partitions.close) continue;
      this.partitions.delete(name);
      closable.add(partitions);
    }
    return closable;
  }

  // ===========================================================================
  // Stop parts in the shape of the runner (CLI-5)
  // ===========================================================================

  /**
   * This method gives each storage of the server as a dependency handle, one handle for each
   * storage, also for a storage of two collections. The handles are in the sequence of the
   * collections. The runner closes them in the reverse sequence, after the transports close.
   */
  storageHandles(): StorageHandle[] {
    const byStorage = new Map<CollectionStorage<unknown>, string[]>();
    for (const [name, storage] of this.storages) {
      const names = byStorage.get(storage);
      if (names) names.push(name);
      else byStorage.set(storage, [name]);
    }
    return Array.from(byStorage, ([storage, collections]) => ({
      // path-check: the name of a health dependency, not a topic.
      name: `collections.${collections.join("+")}`,
      collections,
      storage,
      connect: (): void => undefined,
      close: async (): Promise<void> => {
        // The collections of this storage leave the server first, so no new call takes it
        for (const [name, current] of [...this.storages]) if (current === storage) this.storages.delete(name);
        await storage.close();
      },
    }));
  }

  /**
   * This method gives each partitions object of the server as a dependency handle, one handle for
   * each object, also for an object of two collections. The handles are in the sequence of the
   * collections. The runner closes them after the transports close, with the storage handles.
   */
  partitionHandles(): PartitionsHandle[] {
    const byPartitions = new Map<CollectionPartitions<unknown>, string[]>();
    for (const [name, partitions] of this.partitions) {
      const names = byPartitions.get(partitions);
      if (names) names.push(name);
      else byPartitions.set(partitions, [name]);
    }
    return Array.from(byPartitions, ([partitions, collections]) => ({
      name: `partitions.${collections.join("+")}`,
      collections,
      partitions,
      connect: (): void => undefined,
      close: async (): Promise<void> => {
        if (!partitions.close) return;
        // The collections of these partitions leave the server first, so no new call takes a closed storage
        for (const [name, current] of [...this.partitions]) if (current === partitions) this.partitions.delete(name);
        await partitions.close();
      },
    }));
  }

  /**
   * This method starts the transports of the server. After `close()`, it accepts new calls again,
   * and the next calls get a new signal. Thus a server can start again.
   */
  override async start(): Promise<void> {
    this.reopen();
    await super.start();
  }

  /** This method aborts the signal of the server and of each call in flight. */
  private abortCalls(): void {
    this.lifetime.abort();
    for (const call of this.running) call.abort(this.lifetime.signal.reason);
    this.running.clear();
  }

  /** The intake opens again after a close: a new signal, no drain and a new close. */
  private reopen(): void {
    if (this.lifetime.signal.aborted) this.lifetime = new AbortController();
    this.draining = false;
    this.closing = undefined;
  }

  /**
   * This method refuses each new call with a retryable `UNAVAILABLE`, and ends each subscription
   * of `events.subscribe` with a retryable `UNAVAILABLE`. The calls in flight continue. A second
   * stop has no effect.
   */
  stopIntake(): void {
    if (this.draining) return;
    this.draining = true;
    // A subscription has no end: it ends now, with a retryable UNAVAILABLE (EVENTS.md)
    this.publisher?.end();
  }

  /**
   * This method waits until no call is in flight, or until `deadline` (milliseconds on the clock
   * of the server). When `signal` aborts, each call that still runs gets the abort, and the wait
   * continues to the deadline. The method uses only the clock of the server, and it does not throw.
   */
  drain(deadline: number, signal: AbortSignal): Promise<void> {
    const cooperative = (): void => this.abortCalls();
    if (signal.aborted) cooperative();
    if (this.calls === 0 || deadline <= this.clock.now()) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = (): void => {
        cancel();
        signal.removeEventListener("abort", cooperative);
        const index = this.idleWaiters.indexOf(done);
        if (index >= 0) this.idleWaiters.splice(index, 1);
        resolve();
      };
      const cancel = this.clock.after(Math.max(0, deadline - this.clock.now()), done);
      this.idleWaiters.push(done);
      signal.addEventListener("abort", cooperative, { once: true });
    });
  }

  /** This method gives the number of calls in flight. A stream is in flight until its end. */
  inFlight(): number {
    return this.calls;
  }

  /**
   * This method aborts each call that still runs, and stops the transports of the server. The
   * intake stays stopped until the next `start()`. A second close gives the same promise. The
   * storages stay open: their handles close them (`storageHandles()`).
   */
  close(): Promise<void> {
    this.closing ??= (async () => {
      this.stopIntake();
      this.abortCalls();
      await super.stop();
    })();
    return this.closing;
  }

  /**
   * This method stops the server with the stop parts, in the sequence of the stages of the runner:
   * `stopIntake()`, `drain()` for the grace time, `close()`, and then the close of each storage
   * (`closeStorages()`). The intake stays stopped until the next `start()`: a call after the stop
   * gets the retryable `UNAVAILABLE`. The server can start again, with new storages from
   * `useStorage()`. A service under `run()` declares the parts and the storage handles in place of
   * this method.
   */
  override async stop(options: StopOptions = {}): Promise<void> {
    const graceMs = optionalMs(options.grace, "grace") ?? TIMER_DEFAULTS.server.stopGraceMs;
    // A graceful stop: new calls get UNAVAILABLE, and the calls in flight have the grace time
    // to end (roadmap R14). At the end of the grace, close() aborts the calls that still run.
    this.stopIntake();
    await this.drain(this.clock.now() + graceMs, new AbortController().signal);
    await this.close();
    // The intake stays stopped: start() opens it again, with a new signal
    await this.closeStorages();
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a procedure server with common configuration.
 *
 * @param options - Server options
 * @returns Configured ProcedureServer
 */
export function createProcedureServer(
  options: ProcedureServerOptions = {}
): ProcedureServer {
  return new ProcedureServer(options);
}
