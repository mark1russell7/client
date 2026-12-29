/**
 * Universal Client
 *
 * Protocol-agnostic RPC client with middleware composition.
 * Works with any transport: HTTP, gRPC, WebSocket, or local.
 *
 * The Client class is generic over its accumulated context type, enabling
 * compile-time validation of middleware chains. Each call to `use()` returns
 * a new type that includes the middleware's provided context.
 *
 * @example
 * ```typescript
 * // Type accumulates as middleware is added
 * const client = new Client(transport)
 *   .use(createRetryMiddleware())     // Client<BaseContext & RetryContext>
 *   .use(createCacheMiddleware({ methods: ["users.get"] }))     // Client<... & CacheContext>
 *   .use(createAuthMiddleware(...))   // Client<... & AuthContext>
 *
 * // Middleware requiring context validates at compile time
 * client.use(middlewareThatRequiresAuth); // OK if AuthContext is in chain
 *
 * // Context passing via withContext() and per-call options
 * const authedClient = client.withContext({ auth: { token: "user-token" } });
 * await authedClient.call(method, payload, { context: { retry: { maxAttempts: 5 } } });
 * ```
 */

import { errorMessage } from "@mark1russell7/text";
import type {
  Transport,
  Method,
  Metadata,
  Message,
  ResponseItem,
  ClientMiddleware,
  ClientContext,
  ClientRunner,
  ClientOptions,
  TypedClientMiddleware,
} from "./types.js";
import { ClientError } from "./types.js";
import { compose } from "@mark1russell7/collections/layers";
import { methodName, pathToMethod } from "../server/method.js";
import type { CallOptions, ClientContextInput } from "./context.js";
import { mergeContext, normalizeCallOptions } from "./context.js";
import type { SchemaDefinition, ZodLike } from "./validation/types.js";
import { methodToKey } from "./validation/types.js";
import { SCHEMA_REGISTRY, type ZodMiddleware } from "./validation/middleware.js";
import type {
  Route,
  CallRequest,
  CallResponse,
  StreamingCallResponse,
  ProcedureCallResult,
} from "./call-types.js";
import { buildResponse, flattenRoute, toMiddlewareContext } from "./call-types.js";
import { RouteResolver, type ResolvedRoute, type RouteResolutionResult } from "./route-resolver.js";
import type { BatchExecutor, ExecutionContext } from "./batch-executor.js";
import type { ProcedureRegistry } from "../procedures/registry.js";
import type { EventBus } from "../events/types.js";
import type { EventTransport, RemoteEvent, RemoteEventHandler, RemoteEventsOptions, SubscribeOptions, Subscription } from "../events/remote.js";
import { eventsOnDemand, subscribeOnDemand } from "../events/remote-on-demand.js";
import { narrowCapability } from "../procedures/capability.js";
import { DEADLINE_METADATA_KEY, TIMEOUT_METADATA_KEY, absorbTimeout, writeRemainingTime } from "./deadline.js";
import { ms } from "../duration.js";
import { context as otelContext, trace } from "@opentelemetry/api";
import {
  asInternalCall,
  bindIterable,
  callParent,
  callerTraceOf,
  endApiSpan,
  failApiSpan,
  injectContext,
  rpcAttributes,
  SPAN_ATTRIBUTES,
  type CallerTrace,
} from "../tracing/otel.js";
import { placeOf, startCallerSpan } from "../tracing/call-edge.js";
import { callShape, type CallEdge, type CallShapeRule } from "../tracing/call-shape.js";
import { recordClientCall, recordClientRetry } from "../tracing/call-metrics.js";
import type { Capability, ClearanceOrder, NestedCallOptions } from "../procedures/types.js";
import { PROCEDURE_REGISTRY } from "../procedures/registry.js";
import { validateSchema } from "../procedures/schema.js";
import type { AnyProcedure, ProcedureClient, ProcedurePath } from "../procedures/types.js";
import {
  InvocationError,
  invokeProcedure,
  outputItems,
  outputValue,
  type InvokeOptions,
  type Invocation,
  type Interceptor,
} from "../procedures/invoke.js";
import { isHandlerConfig, isStreamConfig, type HandlerCallback, type OutputConfig } from "./consumption.js";
import {
  isAnyProcedureRef,
  isPlainObject,
  normalizeRef,
  preloadRefPaths,
  rawInputRule,
  type ProcedureRef,
  type AnyProcedureRef,
  type HydrationEvent,
} from "../procedures/ref.js";
import { runProgram } from "../procedures/program.js";
import type { HandleScope } from "../procedures/handles.js";
import { fromEnvelopeProgram, isEnvelopeProgram, type EnvelopeProgram } from "../procedures/envelope.js";

/** Each element of each array item: the stream form of an `outputMode: "batch"` procedure. */
async function* batchElements(items: AsyncIterable<unknown>): AsyncGenerator<unknown, void, undefined> {
  for await (const item of items) {
    if (Array.isArray(item)) {
      yield* item;
    } else {
      yield item;
    }
  }
}

/**
 * The items of a source, with up to `size` items read ahead of the reader. With size 0, the
 * source runs only when the reader reads (the source itself is returned).
 */
function readAhead<T>(source: AsyncIterable<T>, size: number): AsyncIterable<T> {
  if (size <= 0) return source;
  return (async function* () {
    const iterator = source[Symbol.asyncIterator]();
    const buffer: Array<Promise<IteratorResult<T>>> = [];
    let ended = false;
    const pull = (): void => {
      while (!ended && buffer.length < size + 1) {
        const next = iterator.next();
        buffer.push(next);
        // The handler marks the end, and keeps a failure from being unhandled until it is read
        next.then(
          (result) => {
            if (result.done) ended = true;
          },
          () => {
            ended = true;
          }
        );
      }
    };
    let finished = false;
    try {
      // Before each read: the item for the reader, and `size` items ahead
      for (pull(); buffer.length > 0; pull()) {
        const result = await buffer.shift()!;
        if (result.done) break;
        yield result.value;
      }
      finished = true;
    } finally {
      if (!finished) await iterator.return?.();
    }
  })();
}

/** The metadata and the signal of a procedure, for the nested calls that it makes. */
interface CallerContext {
  metadata?: Record<string, unknown> | undefined;
  signal?: AbortSignal | undefined;
  /** The invocation whose handler makes the call: the interceptors link a nested call to it. */
  parent?: Invocation | undefined;
  /** The hydration observer of the program (`exec(ref, input, { onRef })`). */
  onRef?: ((event: HydrationEvent) => void) | undefined;
  /** The capability of the caller: the nested calls get it, or a narrower one. */
  capability?: Capability | undefined;
  /** The handle scope of the program (`exec(ref, input, { handles })`). The nested calls get the same scope. */
  handles?: HandleScope | undefined;
}

/** The options of `exec()` and `execStream()`. */
export interface ExecOptions {
  /**
   * The signal of the program: an abort stops the call that runs, and the calls that did not
   * start do not start (roadmap R14). Each nested call gets it.
   */
  signal?: AbortSignal | undefined;
  /**
   * This function gets the hydration events of this program only: the refs that hydration runs,
   * also inside control flow and runners, with the call that gets each result. A trace uses it.
   * (`observeHydration()` gets the events of every program in the process.)
   */
  onRef?: ((event: HydrationEvent) => void) | undefined;
  /**
   * The metadata of the program. A local procedure gets it as `ctx.metadata`, and a remote call
   * sends it. The narrowing key `procedure-narrowing` narrows the capability of each call of the
   * program, local or remote (CLI-30).
   */
  metadata?: Record<string, unknown> | undefined;
  /**
   * The handle scope of the program (`ctx.handles`). Each local call of the program gets it, so a
   * step can use an object that an earlier step opened. The caller ends the scope. A remote call does
   * not get it: the face of the remote host has its own scopes.
   */
  handles?: HandleScope | undefined;
}

/** The caller context of `exec()` and `execStream()`: the observer, the signal, the metadata and the handle scope. */
function callerOf(options: ExecOptions): CallerContext {
  const caller: CallerContext = {};
  if (options.onRef) caller.onRef = options.onRef;
  if (options.signal) caller.signal = options.signal;
  if (options.metadata) caller.metadata = options.metadata;
  if (options.handles) caller.handles = options.handles;
  return caller;
}

/** This function gives the stream of a route that starts after a load. A failed load is the error of the stream. */
function streamAfter<TRoute extends Route>(started: Promise<StreamingCallResponse<TRoute>>): StreamingCallResponse<TRoute> {
  const complete = started.then((response) => response.complete);
  // A caller that reads only the results gets the load error there: the promise is not an unhandled rejection
  complete.catch(() => undefined);
  return {
    results: (async function* () {
      yield* (await started).results;
    })(),
    complete,
  };
}

/**
 * The timeouts of a subscription: none. The timeout middleware takes 0 as "no timeout", so the
 * timeouts of the client do not end a subscription, which has no end (roadmap CLI-15).
 */
const NO_SUBSCRIPTION_TIMEOUT = Object.freeze({ overall: ms(0), perAttempt: ms(0) });

/**
 * Generate a unique message ID.
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Universal Client for protocol-agnostic RPC.
 *
 * Features:
 * - Works with any transport (HTTP, gRPC, WebSocket, local)
 * - Middleware composition (retry, cache, timeout, custom)
 * - Stream-first API (single response = stream with 1 item)
 * - Type-safe request/response handling
 * - **Type-accumulating middleware**: Context types build through `use()` calls
 *
 * @typeParam TContext - Accumulated context type from applied middleware.
 *   Starts as `{}` and grows as middleware is added via `use()`.
 *
 * @example
 * ```typescript
 * // HTTP client with type-accumulating middleware
 * const client = new Client({ transport: new HttpTransport({ baseUrl: "/api" }) })
 *   .use(createRetryMiddleware())    // Client<{} & RetryContext>
 *   .use(createCacheMiddleware({ methods: ["users.get"] }))    // Client<{} & RetryContext & CacheContext>
 *   .use(createAuthMiddleware({      // Client<... & AuthContext>
 *     token: "abc123"
 *   }));
 *
 * // The client type now carries all middleware context
 * const user = await client.call(
 *   { service: "users", operation: "get" },
 *   { id: 123 }
 * );
 *
 * // Streaming
 * for await (const event of client.stream(
 *   { service: "events", operation: "watch" },
 *   { topic: "orders" }
 * )) {
 *   console.log(event);
 * }
 * ```
 */
export class Client<TContext = {}> {
  private readonly transport: Transport;
  private readonly middleware: ClientMiddleware[] = [];
  private readonly defaultMetadata: Metadata;
  private readonly throwOnError: boolean;
  /** The bus of the local procedures. Undefined: the global bus. */
  private bus: EventBus | undefined;
  /** The transport of the subscriptions through the middleware, made at the first subscription */
  private subscriptionTransport: EventTransport | undefined;
  /** The interceptors of the local invocations (roadmap 1.2) */
  private interceptors: readonly Interceptor[] = [];
  /** The capability of the local invocations (CAPABILITIES-2026-10). Undefined: no limits. */
  private capability: Capability | undefined;
  /** The order of the clearance values. */
  private clearanceOrder: ClearanceOrder | undefined;
  /** The highest depth of a nested call of a local invocation. Undefined: the default 64. */
  private maxDepth: number | undefined;

  /** The facts and the rules of the trace shape of each call through the transport. */
  private readonly callEdge: CallEdge | undefined;
  private readonly callShapePolicy: readonly CallShapeRule[] | undefined;

  /**
   * Context values set via withContext().
   * Merged with parent context when creating child clients.
   */
  private readonly clientContext: Partial<TContext>;

  /**
   * Parent client reference (for context inheritance).
   * When set, middleware and transport are shared, only context differs.
   */
  private readonly parent?: Client<any>;

  constructor(options: ClientOptions | Transport) {
    // Support both new Client(transport) and new Client({ transport, ... })
    if ("send" in options && typeof options.send === "function") {
      // Direct transport passed - narrow to Transport type
      const transport = options as Transport;
      this.transport = transport;
      this.defaultMetadata = {};
      this.throwOnError = true;
    } else {
      // Options object - narrow to ClientOptions type
      const opts = options as ClientOptions;
      this.transport = opts.transport;
      this.defaultMetadata = opts.defaultMetadata || {};
      this.throwOnError = opts.throwOnError !== false;
      this.bus = opts.bus;
      this.interceptors = opts.interceptors ?? [];
      this.capability = opts.capability;
      this.clearanceOrder = opts.clearanceOrder;
      this.maxDepth = opts.maxDepth;
      this.callEdge = opts.callEdge;
      this.callShapePolicy = opts.callShapePolicy;
    }

    // Initialize empty context (child clients override this)
    this.clientContext = {};
  }

  /**
   * Create a child client from this client (private, for withContext).
   */
  private static createChild<TParentContext, TChildContext extends TParentContext>(
    parent: Client<TParentContext>,
    additionalContext: Partial<TChildContext>,
  ): Client<TChildContext> {
    // Create a child with shared middleware chain
    const child = Object.create(Client.prototype) as Client<TChildContext>;

    // Share immutable references (no copying)
    (child as any).transport = parent.transport;
    (child as any).middleware = parent.middleware;
    (child as any).defaultMetadata = parent.defaultMetadata;
    (child as any).throwOnError = parent.throwOnError;
    (child as any).bus = parent.bus;
    (child as any).interceptors = parent.interceptors;
    (child as any).capability = parent.capability;
    (child as any).clearanceOrder = parent.clearanceOrder;
    (child as any).maxDepth = parent.maxDepth;
    (child as any).callEdge = parent.callEdge;
    (child as any).callShapePolicy = parent.callShapePolicy;

    // Object.create() bypasses class-field initializers, so procedureRegistry (which normally
    // defaults to PROCEDURE_REGISTRY via a field initializer) would be undefined on the child
    // and exec()/route() would throw "Cannot read properties of undefined (reading 'get')".
    // Inherit the parent's registry; leave the lazy resolver/executor undefined so the child
    // builds its own (batchExecutor binds this.executeProcedure, which must be the child's).
    // See documentation/BUGS-2026-07.md (H1).
    (child as any).procedureRegistry = parent.procedureRegistry;
    (child as any).routeResolver = undefined;
    (child as any).batchExecutor = undefined;

    // Set parent and additional context
    (child as any).parent = parent;
    (child as any).clientContext = additionalContext;

    return child;
  }

  /**
   * Create a child client with additional context.
   *
   * Child clients:
   * - Share the middleware chain (cheap to create)
   * - Inherit parent context (merged recursively)
   * - Can override specific context fields
   *
   * Context priority (lowest to highest):
   * 1. Middleware defaults (e.g., maxRetries: 3 from createRetryMiddleware)
   * 2. Parent client context (full inheritance chain)
   * 3. This client's context
   * 4. Per-call context override
   *
   * @param context - Context to set/override on the child client
   * @returns New client with accumulated context
   *
   * @example
   * ```typescript
   * // Create authenticated child client
   * const authedClient = client.withContext({
   *   auth: { token: "user-token" },
   *   timeout: { overall: 5000 }
   * });
   *
   * // Nested children inherit and can override
   * const adminClient = authedClient.withContext({
   *   auth: { token: "admin-token" },  // Overrides parent token
   *   // timeout inherited from parent
   * });
   * ```
   */
  withContext<TAdditional extends object = {}>(
    context: TAdditional & ClientContextInput<TContext>,
  ): Client<TContext & TAdditional> {
    return Client.createChild(this, context) as Client<TContext & TAdditional>;
  }

  /**
   * Get effective context by merging entire parent chain.
   *
   * @returns Merged context from all ancestors plus this client
   */
  private getEffectiveContext(): Partial<TContext> {
    if (this.parent) {
      return mergeContext(this.parent.getEffectiveContext(), this.clientContext);
    }
    return this.clientContext;
  }

  /**
   * Add middleware to the client.
   *
   * Middleware is composed in the order added (onion model):
   * - First added = outermost layer
   * - Last added = innermost layer (closest to transport)
   *
   * **Type Accumulation**: When using `TypedClientMiddleware`, the return type
   * accumulates the middleware's provided context. This enables compile-time
   * validation of middleware chains.
   *
   * @typeParam TProvides - Context type this middleware provides
   * @typeParam TRequires - Context type this middleware requires (must be subset of TContext)
   * @param middleware - Middleware function (typed or untyped)
   * @returns Client with accumulated context type
   *
   * @example
   * ```typescript
   * // Type accumulation example
   * const client = new Client(transport)
   *   .use(createOverallTimeoutMiddleware({ overall: 5000 }))  // Client<TimeoutContext>
   *   .use(createRetryMiddleware())                     // Client<TimeoutContext & RetryContext>
   *   .use(createCacheMiddleware({ methods: ["users.get"] }));                    // Client<... & CacheContext>
   *
   * // Middleware ordering (onion model)
   * client
   *   .use(timeoutMiddleware())   // Outer: handles timeouts
   *   .use(retryMiddleware())     // Middle: handles retries
   *   .use(cacheMiddleware());    // Inner: handles caching
   * ```
   */
  use<TProvides = {}, TRequires extends TContext = TContext>(
    middleware: TypedClientMiddleware<TProvides, TRequires> | ClientMiddleware,
  ): Client<TContext & TProvides> {
    this.middleware.push(middleware as ClientMiddleware);
    // Cast is safe because we're just adding type information
    // Runtime behavior is unchanged
    return this as unknown as Client<TContext & TProvides>;
  }

  /**
   * Make a single RPC call (request/response).
   *
   * The result is the last item of the response stream: the one item of a request/response
   * call, or the final item of a streaming procedure. To read each item, use `stream()`.
   *
   * @param method - Method to invoke
   * @param payload - Request payload
   * @param options - Call options (context override, metadata, signal, schema)
   *                  OR legacy Metadata object for backward compatibility
   * @returns Response payload
   * @throws {ClientError} if response has error status (when throwOnError=true)
   *
   * @example
   * ```typescript
   * // Simple call
   * const user = await client.call(
   *   { service: "users", operation: "get" },
   *   { id: 123 }
   * );
   *
   * // With context override
   * const user = await client.call(
   *   { service: "users", operation: "get" },
   *   { id: 123 },
   *   { context: { timeout: { overall: 10000 } } }
   * );
   * ```
   */
  async call<TReq, TRes>(
    method: Method,
    payload: TReq,
    options?: CallOptions<TContext> | Metadata,
  ): Promise<TRes> {
    // The result of a stream is its last item (the "sponge" mode of procedures/types.ts). Every
    // request/response transport yields one item, so its result does not change. (Before, the
    // result was the first item, and a falsy first item - 0, false, "" - threw "No response".)
    let last: { value: TRes } | undefined;
    for await (const item of this.stream<TReq, TRes>(method, payload, options)) {
      last = { value: item };
    }
    if (!last) {
      throw new Error("No response received from stream");
    }
    return last.value;
  }

  // ===========================================================================
  // Procedure Reference Execution (Procedure-as-Data)
  // ===========================================================================

  /**
   * Execute a procedure reference with automatic input hydration.
   *
   * This method supports procedure-as-data: procedures can be passed as inputs
   * to other procedures, composed declaratively via JSON, or imperatively via TypeScript.
   *
   * **Input Hydration**: Any ProcedureRef or `$proc` objects in the input tree
   * are automatically executed and replaced with their results before the
   * main procedure runs.
   *
   * @param refOrPath - Procedure reference, JSON procedure ref, program in the envelope form, or procedure path
   * @param input - Input for the procedure. With a reference, its fields go over the fields of the reference's input.
   * @returns Output of the procedure
   *
   * @example
   * ```typescript
   * import { proc } from "@procedures/client";
   *
   * // Using proc() builder
   * const result = await client.exec(
   *   proc(["git", "add"]).input({ all: true }).build()
   * );
   *
   * // Using JSON format
   * const result = await client.exec({
   *   $proc: ["git", "add"],
   *   input: { all: true },
   * });
   *
   * // Using the envelope form (see fromEnvelopeProgram)
   * const result = await client.exec({
   *   type: ["git", "add"],
   *   value: { all: true },
   * });
   *
   * // Using path + input (simple form)
   * const result = await client.exec(["git", "add"], { all: true });
   *
   * // Nested procedure refs (hydrated automatically)
   * const result = await client.exec(
   *   proc(["dag", "traverse"]).input({
   *     visit: proc(["client", "chain"]).input({
   *       steps: [
   *         proc(["git", "add"]).input({ all: true }).ref,
   *         proc(["git", "commit"]).input({ message: "auto" }).ref,
   *       ],
   *     }).ref,
   *   }).build()
   * );
   * ```
   */
  async exec<TOutput = unknown>(
    refOrPath: AnyProcedureRef | ProcedurePath | EnvelopeProgram,
    input?: unknown,
    options: ExecOptions = {}
  ): Promise<TOutput> {
    const caller: CallerContext = callerOf(options);
    // The program is one run of the kernel: its root call is the root document (PROGRAM-FORMAT section 2)
    return (await this.runRef(this.prepareRef(refOrPath, input), caller, (path, value) =>
      this.execInternal(path, value, caller),
    )) as TOutput;
  }

  /**
   * Execute a procedure reference and read each output: each item of a streaming procedure, or
   * the one value of another procedure. The input refs run as in `exec()`. Nothing runs until
   * the caller reads the first item.
   *
   * @example
   * ```typescript
   * for await (const line of client.execStream(["logs", "tail"], { file: "app.log" })) {
   *   console.log(line);
   * }
   * ```
   */
  execStream<TOutput = unknown>(
    refOrPath: AnyProcedureRef | ProcedurePath | EnvelopeProgram,
    input?: unknown,
    options: ExecOptions = {}
  ): AsyncIterable<TOutput> {
    const self = this;
    const caller: CallerContext = callerOf(options);
    return (async function* () {
      // The root call gives the items: the kernel gets the stream of the root call as its result
      const items = await self.runRef(self.prepareRef(refOrPath, input), caller, (path, value) =>
        self.execStreamInternal<TOutput>(path, value, caller),
      );
      yield* items as AsyncIterable<TOutput>;
    })();
  }

  /**
   * This function runs a program on the kernel. The nested calls go through `execInternal`, and
   * `root` starts the root call.
   */
  private runRef(ref: ProcedureRef, caller: CallerContext, root: (path: ProcedurePath, input: unknown) => unknown): Promise<unknown> {
    // A lazy registry loads the packages of the paths of the program first: the raw-input rule
    // below reads only the procedures that have loaded (roadmap O93). An eager registry does not wait.
    const preload = preloadRefPaths(this.procedureRegistry, ref);
    if (preload) return preload.then(() => this.startProgram(ref, caller, root));
    return this.startProgram(ref, caller, root);
  }

  /** This function starts a program on the kernel, after the paths of a lazy registry loaded. */
  private startProgram(ref: ProcedureRef, caller: CallerContext, root: (path: ProcedurePath, input: unknown) => unknown): Promise<unknown> {
    // A procedure that takes its input raw (control flow, the `runs-refs` and `raw-input` tags,
    // `procedure.define`) gets its operand refs RAW: it runs them itself, with correct
    // ordering/laziness/error-scoping. Eagerly hydrating here would run the operands up-front
    // and can hijack an all-refs array into an implicit chain that clobbers `steps`. See
    // documentation/BUGS-2026-07.md (C2, H2, H3, M35). The procedure in the registry decides,
    // also for the refs nested in the input (deep dive CORE-5: before, the last path segment did).
    // The body of a defined procedure starts its root call the same way (runProgram, DOC-3)
    return runProgram(ref, {
      executor: <TIn, TOut>(path: ProcedurePath, inp: TIn): Promise<TOut> => this.execInternal<TOut>(path, inp, caller),
      rootExecutor: root,
      rawInput: rawInputRule(this.procedureRegistry),
      onRef: caller.onRef,
    });
  }

  /**
   * The root call of a program, as a ref: an envelope program changes into the `$proc` form, a
   * path gets its input, and the fields of `input` go over the fields of the input of a ref.
   */
  private prepareRef(
    refOrPathOrEnvelope: AnyProcedureRef | ProcedurePath | EnvelopeProgram,
    input: unknown,
  ): ProcedureRef {
    // A program in the envelope form (coeval M7) changes into the $proc form first. The root
    // decides the form: an envelope in the input of a $proc program stays data.
    const refOrPath = isEnvelopeProgram(refOrPathOrEnvelope)
      ? fromEnvelopeProgram(refOrPathOrEnvelope)
      : refOrPathOrEnvelope;

    // Normalize to ProcedureRef
    let ref: ProcedureRef;

    if (isAnyProcedureRef(refOrPath)) {
      ref = normalizeRef(refOrPath);
      // The fields of `input` go over the fields of the ref's input (before, `input` was ignored)
      if (input !== undefined) {
        ref = {
          ...ref,
          input: isPlainObject(ref.input) && isPlainObject(input) ? { ...ref.input, ...input } : input,
        };
      }
    } else if (Array.isArray(refOrPath) && refOrPath.every((s) => typeof s === "string")) {
      // Path array provided, use second argument as input
      ref = {
        [Symbol.for("@mark/procedure") as typeof import("../procedures/ref.js").PROCEDURE_SYMBOL]: true,
        path: refOrPath as ProcedurePath,
        input: input ?? {},
      } as ProcedureRef;
    } else {
      throw new Error("exec() requires a ProcedureRef, $proc JSON, or procedure path array");
    }
    return ref;
  }

  /**
   * The options of a local invocation. The nested calls of the procedure go through this
   * client, so a path without a local handler goes to the transport. The nested calls get the
   * metadata and the signal of the caller: when the caller aborts, its nested work stops. (Before,
   * each nested call started again with no metadata and no signal: deep dive CORE-10.)
   */
  private invokeOptions(caller: CallerContext = {}): InvokeOptions {
    const self = this;
    // The nested calls get the metadata and the signal of the invocation (an interceptor can
    // change them), and name it as their parent
    const client = (invocation: Invocation): ProcedureClient => {
      // The nested calls get the capability of the invocation, or a narrower one on request
      const nested = (options?: NestedCallOptions): CallerContext => ({
        metadata: invocation.metadata,
        signal: invocation.signal,
        parent: invocation,
        onRef: caller.onRef,
        handles: caller.handles,
        capability: options?.narrow
          ? narrowCapability(invocation.capability, options.narrow, self.clearanceOrder)
          : invocation.capability,
      });
      return {
        call: <TInput, TOutput>(path: ProcedurePath, input: TInput, options?: NestedCallOptions) =>
          self.execInternal<TOutput>(path, input, nested(options)),
        stream: <TInput, TOutput>(path: ProcedurePath, input: TInput, options?: NestedCallOptions) =>
          self.execStreamInternal<TOutput>(path, input, nested(options)),
      };
    };
    return {
      registry: this.procedureRegistry,
      metadata: caller.metadata ?? {},
      signal: caller.signal,
      client,
      bus: this.bus,
      interceptors: this.interceptors,
      parent: caller.parent,
      onRef: caller.onRef,
      handles: caller.handles,
      capability: caller.capability ?? this.capability,
      clearanceOrder: this.clearanceOrder,
      maxDepth: this.maxDepth,
    };
  }

  /**
   * The call options of a remote call for a caller: its metadata as context, and its signal. A
   * deadline goes as the remaining time (`procedure-timeout`, in milliseconds): the server
   * calculates its own deadline, so a difference between two clocks has no effect.
   */
  private remoteCallOptions(caller: CallerContext): CallOptions<TContext> {
    const deadline = (caller.capability ?? this.capability)?.deadline;
    const metadata =
      deadline === undefined ? caller.metadata ?? {} : { ...caller.metadata, [TIMEOUT_METADATA_KEY]: Math.max(0, deadline - Date.now()) };
    const options: CallOptions<TContext> = { context: metadata as ClientContextInput<TContext> };
    if (caller.signal) {
      options.signal = caller.signal;
    }
    return options;
  }

  /**
   * The input for a procedure without a local handler: validated with the local schema when
   * the registry has the procedure, then sent to the transport.
   */
  private async remoteInput(procedure: AnyProcedure | undefined, path: ProcedurePath, input: unknown): Promise<unknown> {
    if (!procedure) return input;
    const result = await validateSchema(procedure.input, input);
    if (!result.ok) {
      throw new InvocationError(
        "VALIDATION_ERROR",
        `Input validation failed for ${path.join(".")}: ${result.message}`,
        path
      );
    }
    return result.value;
  }

  /**
   * Internal procedure execution (no hydration of the top-level input).
   */
  private async execInternal<TOutput>(
    path: ProcedurePath,
    input: unknown,
    caller: CallerContext = {}
  ): Promise<TOutput> {
    // A miss of a lazy registry loads the packages of the path (roadmap O93). A hit does not wait.
    const procedure = this.procedureRegistry.get(path) ?? (this.procedureRegistry.lazy ? await this.procedureRegistry.resolve(path) : undefined);
    if (procedure?.handler) {
      const options = this.invokeOptions(caller);
      return outputValue(await invokeProcedure<TOutput>(procedure, input, options), path);
    }
    // No local handler: the transport runs it (a remote procedure)
    return this.call(
      this.pathToMethod(path),
      await this.remoteInput(procedure, path, input),
      this.remoteCallOptions(caller)
    ) as Promise<TOutput>;
  }

  /**
   * Internal streaming execution (no hydration of the top-level input).
   */
  private execStreamInternal<TOutput>(
    path: ProcedurePath,
    input: unknown,
    caller: CallerContext = {}
  ): AsyncIterable<TOutput> {
    const self = this;
    return (async function* () {
      const procedure = self.procedureRegistry.get(path) ?? (self.procedureRegistry.lazy ? await self.procedureRegistry.resolve(path) : undefined);
      if (procedure?.handler) {
        const options = self.invokeOptions(caller);
        yield* outputItems(await invokeProcedure<TOutput>(procedure, input, options));
        return;
      }
      yield* self.stream<unknown, TOutput>(
        self.pathToMethod(path),
        await self.remoteInput(procedure, path, input),
        self.remoteCallOptions(caller)
      );
    })();
  }

  /**
   * Make a streaming RPC call.
   *
   * Returns an async iterable that yields response payloads.
   * For single request/response, yields exactly one item.
   *
   * @param method - Method to invoke
   * @param payload - Request payload
   * @param options - Call options (context override, metadata, signal, schema)
   *                  OR legacy Metadata object for backward compatibility
   * @returns Async iterable of response payloads
   * @throws {ClientError} if any response item has error status (when throwOnError=true)
   *
   * @example
   * ```typescript
   * // Streaming response
   * for await (const event of client.stream(
   *   { service: "events", operation: "watch" },
   *   { topic: "orders" }
   * )) {
   *   console.log(event);
   * }
   *
   * // With context and signal
   * const controller = new AbortController();
   * for await (const event of client.stream(
   *   { service: "events", operation: "watch" },
   *   { topic: "orders" },
   *   { context: { timeout: { overall: 30000 } }, signal: controller.signal }
   * )) {
   *   console.log(event);
   * }
   * ```
   */
  async *stream<TReq, TRes>(
    method: Method,
    payload: TReq,
    options?: CallOptions<TContext> | Metadata,
  ): AsyncIterable<TRes> {
    // Normalize options (backward compatible with legacy Metadata parameter)
    const opts = normalizeCallOptions(options);

    // Merge context: parent chain -> client context -> per-call context
    const effectiveContext = mergeContext(
      this.getEffectiveContext() as object,
      (opts.context ?? {}) as object,
    );

    // Create message with merged context in metadata
    const message: Message<TReq> = {
      id: generateId(),
      method,
      payload,
      metadata: {
        ...this.defaultMetadata,
        ...effectiveContext, // Context flows into metadata
        ...opts.metadata, // Raw metadata last (highest priority)
      },
    };

    // Set signal if provided
    if (opts.signal) {
      message.signal = opts.signal;
    }

    // Store schema override in metadata for Zod middleware
    if (opts.schema) {
      (message.metadata as any).__schema = opts.schema;
    }

    // The remaining time of the caller becomes the deadline of the call: the client sends the
    // remaining time again for each try (roadmap R10)
    absorbTimeout(message.metadata);

    // Compose middleware chain. The trace context that the caller gave in the metadata is read
    // before a middleware or a try writes its own (roadmap C19 of otel-ts).
    const runner = this.composeMiddleware<TReq, TRes>(callerTraceOf(message.metadata as Record<string, unknown>), opts.callEdge);

    // Execute through middleware chain
    const context: ClientContext<TReq> = { message };
    const responseStream = runner(context);

    // Yield payloads, handling errors
    for await (const item of responseStream) {
      if (item.status.type === "error" && this.throwOnError) {
        throw new ClientError(item.status, item.id, item.metadata);
      }

      yield item.payload;
    }
  }

  /**
   * This method subscribes to topics of the event bus of the server (`documentation/EVENTS.md`).
   * The call of `events.subscribe` goes through the middleware and the context of this client, as
   * `stream()` does. Thus a token of the auth middleware goes with it. The subscriber resubscribes
   * after a failure that a retry can repair, and the subscribers of the same topics share one call.
   *
   * A subscription has no deadline: the timeouts of the client (its timeout middleware, the
   * `timeout` of its context and a `procedure-timeout` of its metadata) do not apply to it. For a
   * deadline, give it in the metadata of the options, for example
   * `{ metadata: { timeout: { overall: minutes(5) } } }`.
   *
   * @param topics - One topic, or a list of 1 to 64 topics
   * @param handler - The handler of each event. A promise that it gives holds the next event.
   * @param options - `onSubscribed`, `onError`, a signal, the metadata of the call, the resubscribe rules
   * @returns The unsubscribe function, with the `ready` promise of the first confirmation
   *
   * @example
   * ```typescript
   * const unsubscribe = client.subscribe("collections.users", (event) => console.log(event));
   * await unsubscribe.ready;
   * unsubscribe();
   * ```
   */
  subscribe<T = unknown>(topics: string | readonly string[], handler: RemoteEventHandler<T>, options: SubscribeOptions = {}): Subscription {
    return subscribeOnDemand<T>(this.eventTransport(), topics, handler, options);
  }

  /**
   * This method gives the events of topics of the event bus of the server as an async iterator,
   * through the middleware of this client. A `break` or the signal ends the subscription. As for
   * `subscribe()`, the timeouts of the client do not apply: the metadata of the options can give one.
   *
   * @param topics - One topic, or a list of 1 to 64 topics
   * @param options - A signal, `onSubscribed`, the metadata of the call, the resubscribe rules
   */
  events<T = unknown>(topics: string | readonly string[], options: RemoteEventsOptions = {}): AsyncIterable<RemoteEvent<T>> {
    return eventsOnDemand<T>(this.eventTransport(), topics, options);
  }

  /**
   * The transport of the subscriptions of this client: each call goes through the middleware, with
   * the context of the client in its metadata. The subscriptions of one client share it, so they
   * share their calls. The timeouts and the deadline of the client stay out: only the metadata of
   * the subscription can give them.
   */
  private eventTransport(): EventTransport {
    if (!this.subscriptionTransport) {
      const send = <TReq, TRes>(message: Message<TReq>): AsyncIterable<ResponseItem<TRes>> => {
        const metadata: Metadata = { ...this.defaultMetadata, ...(this.getEffectiveContext() as object) };
        delete metadata["timeout"];
        delete metadata[TIMEOUT_METADATA_KEY];
        delete metadata[DEADLINE_METADATA_KEY];
        metadata["timeout"] = NO_SUBSCRIPTION_TIMEOUT as unknown as NonNullable<Metadata["timeout"]>;
        Object.assign(metadata, message.metadata);
        absorbTimeout(metadata);
        return this.composeMiddleware<TReq, TRes>(callerTraceOf(metadata as Record<string, unknown>))({ message: { ...message, metadata } });
      };
      this.subscriptionTransport = { send };
    }
    return this.subscriptionTransport;
  }

  /**
   * Compose middleware chain using universal middleware composition.
   *
   * @param caller - The trace context that the caller gave in the metadata of the call. It is the
   *   parent of the span of each try when no span is active (roadmap C19 of otel-ts).
   * @param edge - The facts of this call for its trace shape.
   * @returns Composed runner function
   * @private
   */
  private composeMiddleware<TReq, TRes>(caller: CallerTrace, edge?: CallEdge): ClientRunner<TReq, TRes> {
    // Innermost function: call transport
    const self = this;
    /** The number of tries of this call so far: a retry middleware runs the transport again */
    let tries = 0;
    const transportRunner: ClientRunner<TReq, TRes> = async function* (context: ClientContext<TReq>) {
      const resends = tries++;
      // The remaining time of the deadline goes with each try, so the server stops the handler
      // when this client stops waiting (roadmap R10)
      writeRemainingTime(context.message.metadata);
      // With an SDK of OpenTelemetry, each try is a span of the API, and the propagator writes its
      // context into the metadata, with the mark of an internal call (roadmap C8 of otel-ts).
      // The span has the attributes of the RPC semantic conventions.
      const { metadata, method } = context.message;
      const active = callParent(caller, otelContext.active());
      const name = methodName(method);
      const attributes = rpcAttributes(name, self.transport.serverAddress);
      if (resends > 0) {
        attributes[SPAN_ATTRIBUTES.resendCount] = resends;
        recordClientRetry(name, self.transport.serverAddress, active);
      }
      // The policy picks the trace shape of the edge. For a link or a junction, the metadata tells the host
      const { shape } = callShape({ place: placeOf(self.transport.name, self.transport.serverAddress), ...self.callEdge, ...edge }, self.callShapePolicy);
      const span = startCallerSpan(name, shape, active, attributes, metadata as Record<string, unknown>);
      // The context of the try: with a span, the span is active in it
      let tried = active;
      if (span !== undefined) {
        const own = span.spanContext();
        const parent = trace.getSpanContext(active);
        tried = trace.setSpan(active, span);
        metadata.tracing = { traceId: own.traceId, spanId: own.spanId, ...(parent ? { parentSpanId: parent.spanId } : {}) };
        injectContext(asInternalCall(tried), metadata as Record<string, unknown>);
      }
      let failure: unknown;
      /** The status of the first error item of the try */
      let refused: unknown;
      const start = performance.now();
      try {
        // The span of the try is active while the transport sends: a handler in the process and
        // the instrumentation of the network get it as their parent. A transport can start its
        // request in `send` itself, so the call of `send` is in the span too.
        const send = (): AsyncIterable<ResponseItem<TRes>> => self.transport.send<TReq, TRes>(context.message);
        const sent = span === undefined ? send() : otelContext.with(tried, send);
        for await (const item of span === undefined ? sent : bindIterable(tried, sent)) {
          if (item.status.type === "error" && refused === undefined) {
            refused = item.status;
            if (span !== undefined) failApiSpan(span, item.status.code, item.status.message, item.status.code);
          }
          yield item;
        }
      } catch (error) {
        failure = error;
        throw error;
      } finally {
        if (span !== undefined) endApiSpan(span, failure);
        // One point of rpc.client.call.duration for each try, also with no SDK of the traces
        recordClientCall(name, self.transport.serverAddress, performance.now() - start, failure ?? refused, tried);
      }
    };

    // The first middleware is the outermost one (onion model)
    return compose(...(this.middleware as ClientMiddleware<TReq, TRes>[]))(transportRunner);
  }

  /**
   * Get transport name.
   */
  get transportName(): string {
    return this.transport.name;
  }

  /**
   * Close client and cleanup transport resources.
   */
  async close(): Promise<void> {
    await this.transport.close();
  }

  // ===========================================================================
  // Schema Registration (Zod Validation)
  // ===========================================================================

  /**
   * Cached reference to Zod middleware for schema registration.
   */
  private zodMiddleware: ZodMiddleware | undefined;

  /**
   * Register a validation schema for a specific method.
   *
   * Requires `createZodMiddleware()` to be added via `.use()` first.
   * Schemas are used to validate request payloads before sending and
   * response payloads after receiving.
   *
   * @param method - Method to register schema for
   * @param schemas - Input and/or output Zod schemas
   * @returns this (for chaining)
   *
   * @example
   * ```typescript
   * import * as z from "zod";
   *
   * const client = new Client({ transport })
   *   .use(createZodMiddleware())
   *   .schema({ service: "users", operation: "get" }, {
   *     input: z.object({ id: z.string() }),
   *     output: z.object({ id: z.string(), name: z.string() }),
   *   })
   *   .schema({ service: "users", operation: "create" }, {
   *     input: UserCreateSchema,
   *     output: UserSchema,
   *   });
   *
   * // Validation happens automatically on call
   * const user = await client.call(
   *   { service: "users", operation: "get" },
   *   { id: "123" }  // Validated against input schema
   * );
   * // Response validated against output schema
   * ```
   */
  schema<TInput extends ZodLike = ZodLike, TOutput extends ZodLike = ZodLike>(
    method: Method,
    schemas: {
      input?: TInput;
      output?: TOutput;
    },
  ): this {
    // Find Zod middleware (lazy lookup, cached)
    if (!this.zodMiddleware) {
      this.zodMiddleware = this.findZodMiddleware();
    }

    if (!this.zodMiddleware) {
      throw new Error(
        "Cannot register schema: createZodMiddleware() must be added via .use() first",
      );
    }

    const key = methodToKey(method);
    this.zodMiddleware[SCHEMA_REGISTRY].set(key, schemas as SchemaDefinition);

    return this;
  }

  /**
   * Find Zod middleware in the middleware chain.
   */
  private findZodMiddleware(): ZodMiddleware | undefined {
    // Check parent chain first (child clients share middleware)
    if (this.parent) {
      return this.parent.findZodMiddleware();
    }

    return this.middleware.find(
      (m): m is ZodMiddleware => SCHEMA_REGISTRY in m,
    );
  }

  // ===========================================================================
  // Nested Route API
  // ===========================================================================

  /**
   * Procedure registry for route resolution.
   * Uses global registry by default.
   */
  private procedureRegistry: ProcedureRegistry = PROCEDURE_REGISTRY;

  /**
   * Route resolver instance (lazy initialized).
   */
  private routeResolver: RouteResolver | undefined;

  /**
   * Batch executor instance (lazy initialized).
   */
  private batchExecutor: BatchExecutor | undefined;

  /**
   * Set a custom procedure registry for this client.
   *
   * @param registry - Procedure registry to use
   * @returns this (for chaining)
   */
  useRegistry(registry: ProcedureRegistry): this {
    this.procedureRegistry = registry;
    this.routeResolver = undefined; // Reset resolver
    return this;
  }

  /**
   * Set the event bus of the local procedures of this client (`ctx.bus`).
   *
   * @param bus - Event bus for the procedures
   * @returns this (for chaining)
   */
  useBus(bus: EventBus): this {
    this.bus = bus;
    return this;
  }

  /**
   * Make a call using the nested route API.
   *
   * This method supports:
   * - Per-call middleware overrides
   * - Batch execution with configurable strategies
   * - Type-safe nested route structures
   *
   * @param request - Call request with route and options
   * @returns Response mirroring the route structure
   *
   * @example
   * ```typescript
   * // Single route call
   * const result = await client.route({
   *   route: {
   *     collections: {
   *       users: {
   *         get: { id: "123" }
   *       }
   *     }
   *   }
   * });
   * // result.collections.users.get.data = { id: "123", name: "John" }
   *
   * // Batched call with middleware overrides
   * const results = await client.route({
   *   middlewares: {
   *     retry: { attempts: 3 },
   *     timeout: { ms: 5000 }
   *   },
   *   batch: { strategy: 'all' },
   *   route: {
   *     collections: {
   *       users: { get: { id: "123" } },
   *       orders: { list: { userId: "123" } }
   *     },
   *     weather: {
   *       forecast: { city: "NYC", days: 5 }
   *     }
   *   }
   * });
   * ```
   */
  async route<TRoute extends Route>(
    request: CallRequest<TRoute>
  ): Promise<CallResponse<TRoute>> {
    // A lazy registry loads the packages of the paths first: the resolver reads only what has loaded (roadmap O93)
    if (this.procedureRegistry.lazy) await this.loadRoutePaths(request.route);
    const resolver = this.getRouteResolver();

    // Resolve routes to procedures
    const resolution = resolver.resolve(request.route);

    if (!resolution.success) {
      return buildResponse<TRoute>(this.resolutionFailure(resolution));
    }

    // Create execution context
    const context = this.createExecutionContext(request, resolution.resolved.length);

    // Execute routes
    const batchConfig = request.batch ?? { strategy: "all" };
    const executor = this.batchExecutor ?? (await this.loadBatchExecutor());
    const result = await executor.executeBatch<TRoute>(
      resolution.resolved,
      context,
      batchConfig
    );

    return result.response;
  }

  /**
   * Make a streaming call using the nested route API.
   *
   * Returns an async iterator that yields results as they complete,
   * plus a promise for the final complete response.
   *
   * @param request - Call request (batch.strategy should be 'stream')
   * @returns Streaming response with iterator and completion promise
   */
  routeStream<TRoute extends Route>(
    request: CallRequest<TRoute>
  ): StreamingCallResponse<TRoute> {
    // A lazy registry without each path of the route: the stream starts after the packages loaded (roadmap O93)
    const registry = this.procedureRegistry;
    if (registry.lazy && flattenRoute(request.route).some((entry) => !registry.has(entry.path))) {
      return streamAfter(this.loadRoutePaths(request.route).then(() => this.routeStreamLoaded(request)));
    }
    return this.routeStreamLoaded(request);
  }

  /**
   * This function loads the packages of the paths of a route into a lazy registry. A package that
   * did not load rejects the promise, with the load error as the `cause`.
   */
  private async loadRoutePaths(route: Route): Promise<void> {
    for (const entry of flattenRoute(route)) {
      if (!this.procedureRegistry.has(entry.path)) await this.procedureRegistry.resolve(entry.path);
    }
  }

  /** This function starts the stream of a route whose procedures the registry has. */
  private routeStreamLoaded<TRoute extends Route>(request: CallRequest<TRoute>): StreamingCallResponse<TRoute> {
    const resolver = this.getRouteResolver();
    const resolution = resolver.resolve(request.route);

    if (!resolution.success) {
      // Return error response immediately
      const errorResults = this.resolutionFailure(resolution);

      return {
        results: (async function* () {
          for (const [path, result] of errorResults) {
            yield { path, result };
          }
        })(),
        complete: Promise.resolve(buildResponse<TRoute>(errorResults)),
      };
    }

    const context = this.createExecutionContext(request, resolution.resolved.length);
    const streamConfig = request.batch ?? { strategy: "stream" };

    const start = (executor: BatchExecutor): StreamingCallResponse<TRoute> =>
      executor.getStreamingResponse<TRoute>(resolution.resolved, context, streamConfig);
    // The first route of a client loads the executor
    return this.batchExecutor ? start(this.batchExecutor) : streamAfter(this.loadBatchExecutor().then(start));
  }

  /**
   * The results of a route that did not resolve: an error for each leaf that failed, and
   * `SKIPPED` for every other leaf, also the leaves after a validation error. (Before, the leaves
   * after a validation error were missing: deep dive CORE-14.)
   */
  private resolutionFailure(resolution: RouteResolutionResult): Array<[ProcedurePath, ProcedureCallResult]> {
    const skipped = (path: ProcedurePath): ProcedureCallResult => ({
      success: false,
      error: { code: "SKIPPED", message: "Skipped due to other route errors", retryable: false, path },
    });
    const results: Array<[ProcedurePath, ProcedureCallResult]> = resolution.errors.map((error) => [
      error.path,
      {
        success: false,
        error: {
          code: error.type === "not_found" ? "NOT_FOUND" : "VALIDATION_ERROR",
          message: error.message,
          retryable: false,
          path: error.path,
        },
      },
    ]);
    for (const resolved of resolution.resolved) results.push([resolved.path, skipped(resolved.path)]);
    for (const path of resolution.skipped) results.push([path, skipped(path)]);
    return results;
  }

  /**
   * Get the route resolver (lazy initialization).
   */
  private getRouteResolver(): RouteResolver {
    if (!this.routeResolver) {
      this.routeResolver = new RouteResolver(this.procedureRegistry);
    }
    return this.routeResolver;
  }

  /** This function makes the batch executor. Its code loads with the first route, so a client with no route has none. */
  private async loadBatchExecutor(): Promise<BatchExecutor> {
    const { BatchExecutor } = await import("./batch-executor.js");
    return (this.batchExecutor ??= new BatchExecutor(this.executeProcedure.bind(this)));
  }

  /**
   * Create execution context from call request.
   */
  private createExecutionContext<TRoute extends Route>(
    request: CallRequest<TRoute>,
    fanOut: number
  ): ExecutionContext {
    // Merge context: parent chain -> client context -> middleware overrides. The override keys
    // become the keys that the middleware reads (deep dive CORE-14). No internal key goes into
    // the metadata: a handler sees it as ctx.metadata (deep dive CORE-10).
    const effectiveContext = mergeContext(
      this.getEffectiveContext() as object,
      toMiddlewareContext(request.middlewares)
    );

    const context: ExecutionContext = {
      fanOut,
      metadata: {
        ...this.defaultMetadata,
        ...effectiveContext,
      },
    };

    // Only set signal if provided (exactOptionalPropertyTypes)
    if (request.signal) {
      context.signal = request.signal;
    }

    return context;
  }

  /**
   * Execute a single procedure call.
   * Used by BatchExecutor.
   *
   * The `out` config of the route leaf chooses the result (BUGS-2026-07 H8):
   * - sponge (the default): the value, or the last item of a stream (or `accumulate` of all items);
   * - stream: `data` is an AsyncIterable of the items. The procedure starts when the reader reads.
   *   With `bufferSize`, that many items are read ahead of the reader;
   * - handlers: `progress` gets each item but the last, `complete` gets the last, `error` gets the error.
   *
   * A procedure with `outputMode: "batch"` returns an array: sponge gives the array, and stream
   * gives each element.
   */
  private async executeProcedure(
    resolved: ResolvedRoute,
    context: ExecutionContext
  ): Promise<ProcedureCallResult> {
    const { path, outputConfig } = resolved;

    try {
      const items = this.routeItems(resolved, context);
      if (isStreamConfig(outputConfig)) {
        const elements = resolved.procedure.outputMode === "batch" ? batchElements(items) : items;
        return { success: true, data: readAhead(elements, outputConfig.bufferSize ?? 0) };
      }
      if (isHandlerConfig(outputConfig)) {
        return { success: true, data: await this.consumeWithHandlers(items, outputConfig, path) };
      }
      return { success: true, data: await this.sponge(items, outputConfig, path) };
    } catch (error) {
      return {
        success: false,
        error: {
          code: error instanceof ClientError || error instanceof InvocationError ? error.code : "EXECUTION_ERROR",
          message: errorMessage(error),
          retryable: error instanceof ClientError ? error.retryable : false,
          path,
        },
      };
    }
  }

  /**
   * The output items of a resolved route: from the local handler, or from the transport.
   */
  private routeItems(resolved: ResolvedRoute, context: ExecutionContext): AsyncGenerator<unknown, void, undefined> {
    const self = this;
    const { path, procedure, input } = resolved;
    return (async function* () {
      if (procedure.handler) {
        // The resolver validated the input already (not an asynchronous schema: see ResolvedRoute)
        const options = {
          ...self.invokeOptions({ metadata: context.metadata, signal: context.signal }),
          inputValidated: resolved.inputValidated !== false,
        };
        yield* outputItems(await invokeProcedure(procedure, input, options));
        return;
      }
      // The deadline of the capability goes with the call, as for exec() (roadmap R14: before, a
      // remote leaf of route() sent the signal, not the deadline)
      yield* self.stream(self.pathToMethod(path), input, {
        ...self.remoteCallOptions({ metadata: context.metadata, signal: context.signal }),
        ...(context.fanOut === undefined ? {} : { callEdge: { fanOut: context.fanOut } }),
      });
    })();
  }

  /** The sponge mode: the last item, or `accumulate` of all items. */
  private async sponge(items: AsyncIterable<unknown>, config: OutputConfig, path: ProcedurePath): Promise<unknown> {
    const accumulate = "type" in config && config.type === "sponge" ? config.accumulate : undefined;
    const all: unknown[] = [];
    let last: { value: unknown } | undefined;
    for await (const item of items) {
      last = { value: item };
      if (accumulate) all.push(item);
    }
    if (!last) {
      throw new InvocationError("NO_OUTPUT", `Procedure gave no output: ${path.join(".")}`, path);
    }
    return accumulate ? accumulate(all.slice(0, -1), last.value) : last.value;
  }

  /** The handlers mode: `progress` for each item but the last, then `complete`, or `error`. */
  private async consumeWithHandlers(
    items: AsyncIterable<unknown>,
    config: { progress?: HandlerCallback; complete?: HandlerCallback; error?: HandlerCallback<Error> },
    path: ProcedurePath
  ): Promise<unknown> {
    let previous: { value: unknown } | undefined;
    try {
      for await (const item of items) {
        if (previous) await this.deliver(config.progress, previous.value);
        previous = { value: item };
      }
    } catch (error) {
      await this.deliver(config.error, error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
    if (!previous) {
      throw new InvocationError("NO_OUTPUT", `Procedure gave no output: ${path.join(".")}`, path);
    }
    await this.deliver(config.complete, previous.value);
    return previous.value;
  }

  /** A handler callback gets the data: a function, or a procedure path (the data is its input). */
  private async deliver<T>(callback: HandlerCallback<T> | undefined, data: T): Promise<void> {
    if (callback === undefined) return;
    if (Array.isArray(callback)) {
      await this.execInternal(callback, data);
      return;
    }
    await callback(data);
  }

  /**
   * Convert procedure path to Method object.
   */
  private pathToMethod(path: ProcedurePath): Method {
    // The one mapping of every host (deep dive architecture review 3.3)
    return pathToMethod(path);
  }
}
