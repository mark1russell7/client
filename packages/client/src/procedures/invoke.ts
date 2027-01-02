/**
 * Procedure invocation: the one way to run a procedure.
 *
 * `Client.exec()`, `Client.route()`, the local transport and `ProcedureServer` run each
 * procedure through `invokeProcedure()`. The function validates the input, makes the context,
 * runs the handler and validates each output. Thus every host applies the same rules
 * (ARCHITECTURE-PROPOSALS-2026-10 P1).
 *
 * A handler gives one value, or it is a generator that yields values (a stream). The result
 * tells which: `{ kind: "value" }` or `{ kind: "stream" }`. A caller that wants one value uses
 * `outputValue()` (the last item of a stream). A caller that wants each value uses `outputItems()`.
 *
 * Interceptors run around each invocation, the nested calls too (roadmap 1.2): policy, tracing,
 * timeouts and metrics for every host. `interceptors.ts` has a timeout, a tracing and a metrics
 * interceptor.
 *
 * Each invocation operates with a capability (CAPABILITIES-2026-10, `capability.ts`). A nested
 * call gets the same capability or a narrower one. The admission refuses a procedure whose
 * declared effects the capability does not permit (`FORBIDDEN`). The host can give resources
 * for the capability (`ctx.resources`) and a filter of the output that leaves the host.
 */

import type {
  AnyProcedure,
  Capability,
  CapabilityRequest,
  ClearanceOrder,
  NestedCallOptions,
  ProcedureClient,
  ProcedureContext,
  ProcedurePath,
  RepositoryProvider,
  ResourcesOf,
} from "./types.js";
import { context as otelContext, type Context } from "@opentelemetry/api";
import { pathToKey } from "./types.js";
import { keyOfProcedurePath } from "./path-key.js";
import { stepsIn } from "../tracing/otel.js";
import { recordDeadlineHit, recordHandler, recordRefusal, recordServedCall } from "../tracing/call-metrics.js";
import { validateSchema, type SchemaResult } from "./schema.js";
import type { ProcedureRegistry } from "./registry.js";
import { PROCEDURE_REGISTRY } from "./registry.js";
import { nestedCallRefusal } from "./policy.js";
import { scopeOf, withScope, type HydrationEvent } from "./ref.js";
import { NARROWING_METADATA_KEY, UNLIMITED_CAPABILITY, capabilityRefusal, examinesNestedCall, narrowCapability, type CapabilityRefusalReason } from "./capability.js";
import type { NarrowingNote } from "./narrowing.js";
import { afterLoad } from "../after-load.js";
import { makesApiSpans, timeoutAfterMs } from "./interceptors.js";
import { carryUntrustedMarks, markUntrusted, untrustedFieldsOf } from "./untrusted.js";
import type { Elicit } from "./elicit.js";
import type { HandleScope } from "./handles.js";
import type { ReportProgress } from "./progress.js";
import type { EventBus } from "../events/types.js";
import type { Principal } from "../server/types.js";
import { getGlobalEventBus, withEventBusSignal } from "../events/bus.js";
import { PRINCIPAL, deadlinePassed, endScope, follow, withActiveScope, type Scope, type ScopeKey } from "../call-scope.js";

// =============================================================================
// Errors
// =============================================================================

/** The reasons for which an invocation fails before or after the handler. */
export type InvocationErrorCode =
  | "NOT_FOUND"
  | "NO_HANDLER"
  | "NOT_EXPOSED"
  | "NOT_DECLARED"
  | "VALIDATION_ERROR"
  | "OUTPUT_VALIDATION_ERROR"
  | "NO_OUTPUT"
  | "ABORTED"
  | "TIMEOUT"
  /** The capability of the call does not permit it (CAPABILITIES-2026-10). `reason` tells why. */
  | "FORBIDDEN";

/**
 * The reason of a `FORBIDDEN` error. It is a refusal of the capability, or a refusal of a module
 * that the host configured:
 * - `outside-root`: the input has a path outside the root of the host (`createFsModule({ root })`
 *   of `@procedures/fs`).
 * - `host-not-allowed`: the input has a URL whose host the host does not allow, or a redirect goes
 *   to such a host (`createHttpModule({ allow })` of `@procedures/http`).
 * - `topic-not-allowed`: the `allow` function of an `EventPublisher` refuses a topic of a
 *   subscription (`documentation/EVENTS.md`).
 * - `partition-not-allowed`: the partition resolver of the collection procedures refuses the
 *   partition of a call (roadmap CLI-17).
 * - `write-not-allowed`: the guard of a collection (`admission.guard`) refuses a write (roadmap
 *   CLI-41).
 * - `depth`: the nested call is deeper than the depth limit of the host (`maxDepth`, 64 by
 *   default).
 */
export type ForbiddenReason = CapabilityRefusalReason | "outside-root" | "host-not-allowed" | "topic-not-allowed" | "partition-not-allowed" | "write-not-allowed" | "depth";

/** An error of the invocation itself. An error that the handler throws passes through unchanged. */
export class InvocationError extends Error {
  override readonly name = "InvocationError";
  readonly code: InvocationErrorCode;
  readonly path: ProcedurePath;
  readonly retryable: boolean = false;
  /**
   * The reason of a `FORBIDDEN` error: `effects-undeclared`, `effects-exceeded`, `clearance`,
   * `deadline`, `outside-root`, `host-not-allowed`, `topic-not-allowed`, `partition-not-allowed`,
   * `write-not-allowed` or `depth`.
   */
  readonly reason: ForbiddenReason | undefined;

  constructor(code: InvocationErrorCode, message: string, path: ProcedurePath, reason?: ForbiddenReason) {
    super(message);
    this.code = code;
    this.path = path;
    this.reason = reason;
  }
}

/** The highest depth of a nested call when the options give no `maxDepth`. */
const DEFAULT_MAX_DEPTH = 64;

/**
 * This function refuses an invocation over the depth limit with `FORBIDDEN` and the reason
 * `depth`. The limit is `maxDepth`, or 64 when the options give no value.
 */
function checkDepth(invocation: Invocation, maxDepth: number | undefined): void {
  if (maxDepth !== undefined && (!Number.isSafeInteger(maxDepth) || maxDepth < 0)) {
    throw new TypeError(`The option maxDepth is a whole number of 0 or more, not ${String(maxDepth)}`);
  }
  const limit = maxDepth ?? DEFAULT_MAX_DEPTH;
  const { depth, path } = invocation;
  if (depth > limit) {
    // The refusal comes before the interceptors, so it records its own point
    throw refused(new InvocationError("FORBIDDEN", `The call of ${pathToKey(path)} is at the depth ${String(depth)} of nested calls, over the limit ${String(limit)}`, path, "depth"), depth);
  }
}

/** The error of a call whose signal aborted: `TIMEOUT` when the deadline of its scope passed, else `ABORTED`. */
function abortError(path: ProcedurePath, scope?: Scope): InvocationError {
  if (deadlinePassed(scope)) return new InvocationError("TIMEOUT", `The deadline of the call passed: ${pathToKey(path)}`, path);
  return new InvocationError("ABORTED", `Procedure was aborted: ${pathToKey(path)}`, path);
}

// =============================================================================
// Types
// =============================================================================

/** The output of an invocation: one value, or a stream of values. */
export type ProcedureOutput<T = unknown> =
  | { readonly kind: "value"; readonly value: T }
  | { readonly kind: "stream"; readonly items: AsyncGenerator<T, void, undefined> };

export interface InvokeOptions {
  /**
   * The hydration observer of the program (see `HydrateOptions.onRef`). It goes to the context
   * (`ctx.onRef`) and to the nested calls, so the hydrations of this program report to it.
   */
  onRef?: ((event: HydrationEvent) => void) | undefined;
  /** The nested calls of `ctx.client` find their procedures here. The default is `PROCEDURE_REGISTRY`. */
  registry?: ProcedureRegistry | undefined;
  metadata?: Record<string, unknown> | undefined;
  /** When the signal aborts, a stream stops, and its handler gets `return()`. */
  signal?: AbortSignal | undefined;
  /**
   * The scope of the request of the call. The call then runs in a `call` child of it
   * (`ctx.scope`), and each nested call runs in a `call` child of the scope of its parent.
   */
  scope?: Scope | undefined;
  repository?: RepositoryProvider | undefined;
  /** The bus of `ctx.bus`. The default is the global bus of `getGlobalEventBus()`. */
  bus?: EventBus | undefined;
  /**
   * The function that asks the person at the caller (`ctx.elicit`, CLI-12). A face of the host
   * gives it. The nested calls get the same function.
   */
  elicit?: Elicit | undefined;
  /** The handle scope of the owner of the call (`ctx.handles`). The nested calls get the same scope. */
  handles?: HandleScope | undefined;
  /**
   * The function that tells the caller the progress of the call (`ctx.progress`). Only the call
   * of the host gets it in its context, not its nested calls.
   */
  progress?: ReportProgress | undefined;
  /**
   * The input of this call is valid already (for example, the route resolver validated it). The
   * nested calls do not get it: each one validates its own input.
   */
  inputValidated?: boolean | undefined;
  /**
   * This client replaces the default `ctx.client`, for example a Client that sends unknown paths
   * to its transport. A function gets the invocation, so its nested calls can name their parent.
   */
  client?: ProcedureClient | ((invocation: Invocation) => ProcedureClient) | undefined;
  /**
   * The expose rule of a server. A data-driven procedure (control flow, `runs-refs`, a procedure
   * that `procedure.define` made) can call only the paths for which it gives true. A code
   * procedure with `metadata.calls` can call what it declares and the exposed paths. See
   * `policy.ts` (deep dive MCP-3).
   */
  expose?: ((path: ProcedurePath) => boolean) | undefined;
  /** True: a code procedure without `metadata.calls` can call only the exposed paths. */
  strictCalls?: boolean | undefined;
  /** The interceptors of each invocation, the outermost first. The nested calls get them too. */
  interceptors?: readonly Interceptor[] | undefined;
  /** The invocation whose handler makes this call. The context client sets it for a nested call. */
  parent?: Invocation | undefined;
  /**
   * The highest depth of a nested call: a whole number of 0 or more. The default is 64. A call at
   * a larger depth gets `FORBIDDEN` with the reason `depth`, and its handler does not start. The
   * nested calls get the same limit.
   */
  maxDepth?: number | undefined;
  /**
   * The capability of the call: its clearance, permitted effects and deadline. The host makes it
   * from its authentication. The nested calls get it, or a narrower one. Absent: no limits.
   */
  capability?: Capability | undefined;
  /**
   * A narrower capability that the caller asks for (CLI-30). The invocation of the host combines
   * it with the narrowing key of `metadata` (`procedure-narrowing`) by the meet, so each source can
   * only narrow. A part that asks for more has no effect. The nested calls get the narrowed
   * capability.
   */
  narrow?: CapabilityRequest | undefined;
  /**
   * This function gets the notes of the narrowing of the call (CLI-30): each part that has no
   * effect, and the part that refuses the call. A server gives them to its debug reports.
   */
  onNarrowingNotes?: ((notes: readonly NarrowingNote[]) => void) | undefined;
  /** The order of the clearance values. Narrowing two different clearances needs it. */
  clearanceOrder?: ClearanceOrder | undefined;
  /** The resources of an invocation for its capability (`ctx.resources`). */
  resources?: ((invocation: Invocation) => ResourcesOf) | undefined;
  /**
   * The filter of the output that leaves the host (the call of the host, not its nested calls).
   * It drops a refused stream item. A refused value gives `FORBIDDEN` (reason `clearance`).
   */
  admitItem?: AdmitItem | undefined;
  /**
   * The admission of each nested call: an invocation at the depth 1 or more. It runs after the
   * check of the capability and before the validation of the input. It throws to refuse the call. A
   * server gives its limits here. The nested calls get it too.
   *
   * The admission can give a release (CLI-132). The invocation calls it one time at the end of the
   * nested call: at its value, its error, the end of its stream or the stop of its reader. The
   * release must not reject: the host reports its own failures.
   */
  admitNested?: ((invocation: Invocation) => Promise<(() => Promise<void> | void) | void> | (() => Promise<void> | void) | void) | undefined;
  /**
   * The principal of the call, from the authentication of the host. It goes to `ctx.principal`,
   * to the invocation and to the nested calls.
   */
  principal?: Principal | undefined;
}

/**
 * The output filter of a host. It can look up data (the clearance of a record), so it can give a
 * promise.
 */
export type AdmitItem = (item: unknown, invocation: Invocation) => boolean | Promise<boolean>;

// =============================================================================
// Interceptors
// =============================================================================

let invocationCount = 0;

/** One invocation, as an interceptor sees it. */
export interface Invocation {
  /** A number that identifies the invocation in this process. `next()` keeps it. */
  readonly id: number;
  readonly procedure: AnyProcedure;
  readonly path: ProcedurePath;
  /** The input before its validation. */
  readonly input: unknown;
  readonly metadata: Record<string, unknown>;
  readonly signal: AbortSignal | undefined;
  /** The invocation whose handler made this nested call. A call of a host has none. */
  readonly parent: Invocation | undefined;
  /** 0 for a call of a host, 1 for its nested calls, and so on. */
  readonly depth: number;
  /** The capability of the invocation (frozen). */
  readonly capability: Capability;
  /** The principal of the call: who sends it. A call from this process has none. */
  readonly principal?: Principal | undefined;
}

/** The changes that an interceptor gives to the next step: the handler and the nested calls get them. */
export interface InvocationChanges {
  signal?: AbortSignal | undefined;
  metadata?: Record<string, unknown> | undefined;
  /** A request for a narrower capability. The framework calculates the result: it is never wider. */
  capability?: CapabilityRequest | undefined;
}

/** The rest of the chain: the next interceptors, then the validation and the handler. */
export type InvocationNext = (changes?: InvocationChanges) => Promise<ProcedureOutput<unknown>>;

/**
 * A function around an invocation. It can examine the invocation, refuse it (throw), change its
 * signal or metadata (`next(changes)`), and examine or wrap the output.
 */
export type Interceptor = (invocation: Invocation, next: InvocationNext) => Promise<ProcedureOutput<unknown>>;

// =============================================================================
// Invocation
// =============================================================================

/** True for a value that `for await` can read: a generator, a stream. A string is not one. */
export function isAsyncIterable(value: unknown): value is AsyncIterable<unknown> {
  return (
    value !== null &&
    (typeof value === "object" || typeof value === "function") &&
    typeof (value as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === "function"
  );
}

/**
 * The output (or one stream item), validated by the output schema of the procedure. A synchronous schema gives the
 * value at once, with no promise.
 */
function validateOutput(procedure: AnyProcedure, output: unknown): unknown {
  const result = validateSchema(procedure.output, output);
  return result instanceof Promise ? result.then((done) => validOutput(procedure, output, done)) : validOutput(procedure, output, result);
}

/** The value of a validation of an output. It throws `OUTPUT_VALIDATION_ERROR` for a value that is not valid. */
function validOutput(procedure: AnyProcedure, output: unknown, result: Awaited<ReturnType<typeof validateSchema>>): unknown {
  if (!result.ok) {
    throw new InvocationError(
      "OUTPUT_VALIDATION_ERROR",
      `Output validation failed for ${pathToKey(procedure.path)}: ${result.message}`,
      procedure.path,
    );
  }
  // The check makes new objects: the marks of the untrusted fields go to them
  return carryUntrustedMarks(output, result.value);
}

/**
 * This function gives a stream its own signal, which aborts with the signal of the call. Many streams can share one signal.
 * Each add of a listener examines each listener that the signal holds. The signal of a stream holds one listener at
 * most. So an item costs the same at any count of streams (roadmap CLI-90).
 */
function streamSignal(signal: AbortSignal): AbortSignal {
  const any = (AbortSignal as { any?: (signals: AbortSignal[]) => AbortSignal }).any;
  return any ? any([signal]) : signal;
}

/**
 * True when the reader of a stream stopped it at a limit of its own: the reason of the abort has the name
 * `ReaderStop`. The name, and not a class, tells it, because a host and a face can hold two copies of this package.
 */
function stoppedByReader(signal: AbortSignal | undefined): boolean {
  return signal?.aborted === true && (signal.reason as { name?: unknown } | null | undefined)?.name === "ReaderStop";
}

/** The next item, or an abort error when the signal aborts first. */
function nextOrAbort<T>(iterator: AsyncIterator<T>, signal: AbortSignal, path: ProcedurePath): Promise<IteratorResult<T>> {
  if (signal.aborted) return Promise.reject(abortError(path));
  return new Promise((resolve, reject) => {
    const onAbort = (): void => reject(abortError(path));
    signal.addEventListener("abort", onAbort, { once: true });
    iterator.next().then(
      (result) => {
        signal.removeEventListener("abort", onAbort);
        resolve(result);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

/**
 * This function gives a generator of the items of `source` a `return()` that also works before
 * the first `next()`. An async generator ignores such a `return()`: its body and its `finally` do
 * not run. Then this `return()` gives `return()` to `source`, and `end` runs. Each wrapper of a
 * stream of the server uses it. Thus a face that refuses a stream before its first item ends the
 * call, its storages and its source (audit s21).
 */
export function closableUnread<T>(generator: AsyncGenerator<T, void, undefined>, source: AsyncIterable<unknown>, end?: () => void | Promise<void>): AsyncGenerator<T, void, undefined> {
  let started = false;
  const next = generator.next.bind(generator);
  const close = generator.return.bind(generator);
  generator.next = (...args) => {
    started = true;
    return next(...args);
  };
  generator.return = async (value) => {
    if (started) return close(value);
    started = true;
    const result = await close(value);
    try {
      await source[Symbol.asyncIterator]().return?.();
    } finally {
      await end?.();
    }
    return result;
  };
  return generator;
}

/**
 * The items of a stream. At the end of the stream, or when its reader stops, `release` runs one
 * time. A reader that stops before the first item also releases it (audit s21).
 */
export function releasedAtEnd<T>(items: AsyncIterable<T>, release: () => void | Promise<void>): AsyncGenerator<T, void, undefined> {
  const released = (async function* () {
    try {
      yield* items;
    } finally {
      await release();
    }
  })();
  return closableUnread(released, items, release);
}

/**
 * The items of a handler's stream, each validated with the output schema. When the reader stops
 * early or an item is not valid, the handler's generator gets `return()`, so its `finally` runs.
 * A reader that stops a silent stream through its signal ends the stream with no error: the call
 * did its work, so its span and its counts have no error. That is true only for the call of the
 * host. A nested stream gets the same signal, and its reader is a handler that did not stop it. So
 * the nested stream ends with the error, and the handler does not take a cut list for a complete one.
 */
async function* validatedItems({ procedure, signal, depth }: Invocation, source: AsyncIterable<unknown>): AsyncGenerator<unknown, void, undefined> {
  const iterator = source[Symbol.asyncIterator]();
  const own = signal && streamSignal(signal);
  const untrusted = untrustedFieldsOf(procedure);
  let done = false;
  let aborted = false;
  try {
    for (;;) {
      let step: IteratorResult<unknown>;
      try {
        step = own ? await nextOrAbort(iterator, own, procedure.path) : await iterator.next();
      } catch (error) {
        // The handler threw (its generator is done), or the signal aborted (it is not)
        if (error instanceof InvocationError && error.code === "ABORTED") {
          aborted = true;
          if (depth === 0 && stoppedByReader(own)) return;
        } else done = true;
        throw error;
      }
      if (step.done) {
        done = true;
        return;
      }
      // Each item carries the mark of its untrusted fields, as a single value does
      yield markUntrusted(await validateOutput(procedure, step.value), untrusted);
    }
  } finally {
    if (!done) {
      // The generator of an aborted handler can wait on an await: do not wait for it
      const closing = Promise.resolve(iterator.return?.()).catch(() => undefined);
      if (!aborted) await closing;
    }
  }
}

/** The rules of the narrowing, after the first call that asks for one loaded them. */
let narrowingRules: typeof import("./narrowing.js") | undefined;

/** The value of the narrowing key in the metadata of a call of the host, or undefined without the key. */
function narrowingKey({ parent, metadata }: InvokeOptions): { value: unknown } | undefined {
  if (parent !== undefined || metadata === undefined || !Object.hasOwn(metadata, NARROWING_METADATA_KEY)) return undefined;
  return { value: metadata[NARROWING_METADATA_KEY] };
}

/** True when a call asks for a narrower capability, with the option `narrow` or with the key of its metadata. */
function asksForNarrowing(options: InvokeOptions): boolean {
  return options.narrow !== undefined || narrowingKey(options) !== undefined;
}

/**
 * The options of an invocation with its narrowing applied (CLI-30). The sources are the narrowing
 * key of the metadata, for the call of a host only (the nested calls get the metadata of their
 * caller), and the option `narrow`. They combine by the meet. A part that is not valid throws:
 * `INVALID_REQUEST` for a part that is not well formed, `FORBIDDEN` (reason `clearance`) for a
 * clearance outside the order or clearances without a meet.
 */
function narrowedOptions(path: ProcedurePath, options: InvokeOptions): InvokeOptions {
  if (!asksForNarrowing(options)) return options;
  // invokeProcedure() loads the rules first. Without them, the call does not run
  if (!narrowingRules) throw new Error("The rules of the narrowing did not load");
  const { narrowWithin, narrowingOf } = narrowingRules;
  const wire = narrowingOf(narrowingKey(options)?.value);
  const sources = options.narrow ? [...wire.narrowings, options.narrow] : wire.narrowings;
  const narrowed = narrowWithin(options.capability, sources, options.clearanceOrder);
  const notes = [...wire.notes, ...narrowed.notes];
  if (notes.length > 0) options.onNarrowingNotes?.(notes);
  const refusal = notes.find((note) => note.kind === "refused");
  if (refusal?.code === "FORBIDDEN") throw refused(new InvocationError("FORBIDDEN", refusal.message, path, "clearance"), options.parent ? options.parent.depth + 1 : 0);
  if (refusal) throw Object.assign(new Error(refusal.message), { code: "INVALID_REQUEST" });
  return { ...options, narrow: undefined, capability: narrowed.capability };
}

/**
 * This function does the steps of an invocation before its interceptors: the narrowing, the checks
 * of the handler, the signal and the depth. It gives the invocation and the list of interceptors.
 */
function prepareInvocation(
  procedure: AnyProcedure,
  input: unknown,
  options: InvokeOptions,
): { invocation: Invocation; interceptors: readonly Interceptor[]; options: InvokeOptions } {
  const { path } = procedure;
  // The narrowing of the call applies one time, here, for each face and each path of the process:
  // the nested calls get the result (CLI-30)
  options = narrowedOptions(path, options);
  if (!procedure.handler) {
    throw new InvocationError("NO_HANDLER", `Procedure has no handler: ${pathToKey(path)}`, path);
  }
  if (options.signal?.aborted) throw abortError(path, options.scope);

  const invocation: Invocation = {
    id: ++invocationCount,
    procedure,
    path,
    input,
    metadata: options.metadata ?? {},
    signal: options.signal,
    parent: options.parent,
    depth: options.parent ? options.parent.depth + 1 : 0,
    capability: options.capability ?? UNLIMITED_CAPABILITY,
    ...(options.principal !== undefined ? { principal: options.principal } : {}),
  };
  // A procedure that calls itself stops at the depth limit of the host, before its interceptors
  checkDepth(invocation, options.maxDepth);
  // A deadline that the parent does not have (from a host, a request or a narrowed nested call)
  // ends the invocation at that time, as the timeout interceptor does
  const deadline = invocation.capability.deadline;
  const ownDeadline = deadline !== undefined && options.parent?.capability.deadline !== deadline;
  const interceptors = ownDeadline
    ? [timeoutAfterMs({ ms: Math.max(0, deadline - Date.now()), appliesTo: () => true, scope: options.scope }), ...(options.interceptors ?? [])]
    : (options.interceptors ?? []);
  return { invocation, interceptors, options };
}

/**
 * This function records the point of a call of the host that ends before its interceptors. The tracing interceptor
 * does not run for such a call, so it records no point.
 */
function recordUnstarted(procedure: AnyProcedure, options: InvokeOptions, start: number, error: unknown, from: Context): void {
  if (options.parent !== undefined || !(options.interceptors ?? []).some(makesApiSpans)) return;
  recordServedCall(pathToKey(procedure.path), performance.now() - start, error, from);
}

/**
 * This function runs a procedure: it validates the input, makes the context, runs the handler
 * and validates the output. It throws an `InvocationError` for an invocation that cannot run,
 * and the handler's own error when the handler throws. The interceptors of the options run
 * around these steps.
 */
export function invokeProcedure<TOutput = unknown>(
  procedure: AnyProcedure,
  input: unknown,
  options: InvokeOptions = {},
): Promise<ProcedureOutput<TOutput>> {
  const start = performance.now();
  if (!narrowingRules && asksForNarrowing(options)) {
    const from = otelContext.active();
    // The rules load with the first call that narrows. A failed load rejects the call, so no call runs without its narrowing
    const load = import("./narrowing.js").catch((error: unknown) => {
      recordUnstarted(procedure, options, start, error, from);
      throw error;
    });
    return afterLoad(load, (rules) => {
      narrowingRules = rules;
      return invokeProcedure<TOutput>(procedure, input, options);
    });
  }
  let invocation: Invocation;
  let interceptors: readonly Interceptor[];
  try {
    ({ invocation, interceptors, options } = prepareInvocation(procedure, input, options));
  } catch (error) {
    recordUnstarted(procedure, options, start, error, otelContext.active());
    return Promise.reject(error);
  }
  if (interceptors.length === 0) return runInvocation<TOutput>(invocation, options);

  // The invocation holds what an interceptor can change: the signal, the metadata and the capability. Thus the options
  // stay the same object for each interceptor, and no step copies them
  const fixed = options;
  const dispatch = (index: number, current: Invocation): Promise<ProcedureOutput<unknown>> => {
    const interceptor = interceptors[index];
    if (!interceptor) return runInvocation(current, fixed);
    try {
      return interceptor(current, (changes) => {
        if (!changes) return dispatch(index + 1, current);
        const changed: Invocation = {
          ...current,
          signal: changes.signal ?? current.signal,
          metadata: changes.metadata ?? current.metadata,
          capability: changes.capability
            ? narrowCapability(current.capability, changes.capability, fixed.clearanceOrder)
            : current.capability,
        };
        return dispatch(index + 1, changed);
      });
    } catch (error) {
      // An interceptor that is no async function can throw at once. The caller of `next()` always gets a promise
      return Promise.reject(error);
    }
  };
  return dispatch(0, invocation) as Promise<ProcedureOutput<TOutput>>;
}

/** True when the declared effects of a procedure read or write the registry. */
function usesRegistry(procedure: AnyProcedure): boolean {
  const effects = (procedure.metadata as { effects?: { reads?: unknown; writes?: unknown } } | undefined)?.effects;
  const names = (list: unknown): boolean => Array.isArray(list) && list.includes("registry");
  return names(effects?.reads) || names(effects?.writes);
}

/**
 * The end of the chain: the admission of the call, then its run (`runAdmitted`). It is no async function: each nested
 * call goes through it, and an async function that only passes a promise on allocates a second one. An error is a rejection.
 */
function runInvocation<TOutput>(invocation: Invocation, options: InvokeOptions): Promise<ProcedureOutput<TOutput>> {
  try {
    examineCall(invocation, options);
    return invocation.parent && options.admitNested ? runNested<TOutput>(invocation, options, options.admitNested) : runAdmitted<TOutput>(invocation, options);
  } catch (error) {
    return Promise.reject(error);
  }
}

/** This function throws the refusal of a call: its signal aborted, or its capability does not cover the procedure. */
function examineCall(invocation: Invocation, options: InvokeOptions): void {
  const { procedure, path } = invocation;
  if (invocation.signal?.aborted) throw abortError(path, options.scope);

  // The admission: before the input validation, so a refused call learns nothing from its input
  const parent = invocation.parent;
  if (!parent || examinesNestedCall(parent.procedure, parent.capability, invocation.capability, procedure)) {
    const refusal = capabilityRefusal(procedure, invocation.capability);
    if (refusal?.reason === "deadline") {
      const error = new InvocationError("TIMEOUT", refusal.message, path);
      recordDeadlineHit(pathToKey(path), invocation.depth, error, otelContext.active());
      throw error;
    }
    if (refusal) throw new InvocationError("FORBIDDEN", refusal.message, path, refusal.reason);
  }
}

/**
 * The admission of a nested call by the host, for example its limits. A call of the host passed
 * the admission of its face. Without a promise, the handler starts before an await.
 */
async function runNested<TOutput>(invocation: Invocation, options: InvokeOptions, admitNested: NonNullable<InvokeOptions["admitNested"]>): Promise<ProcedureOutput<TOutput>> {
  const admitted = admitNested(invocation);
  const release = typeof admitted === "function" || !admitted ? admitted : await admitted;
  if (invocation.signal?.aborted) {
    if (release) await release();
    throw abortError(invocation.path, options.scope);
  }
  if (!release) return runAdmitted<TOutput>(invocation, options);
  return releasedAfter(runAdmitted<TOutput>(invocation, options), release);
}

/**
 * The output of a call whose admission gave a release (CLI-132). The release runs one time: at the
 * value, at the error, or at the end of the stream.
 */
async function releasedAfter<TOutput>(running: Promise<ProcedureOutput<TOutput>>, release: () => Promise<void> | void): Promise<ProcedureOutput<TOutput>> {
  let output: ProcedureOutput<TOutput>;
  try {
    output = await running;
  } catch (error) {
    await release();
    throw error;
  }
  if (output.kind === "stream") return { kind: "stream", items: releasedAtEnd(output.items, release) };
  await release();
  return output;
}

/**
 * This function makes the scope of an invocation: a `call` child of the scope of its request or of
 * its parent invocation. A narrower deadline of the capability is its deadline. It follows the signal
 * of the call, so a stop that does not come from the scope of the request also reaches it.
 */
function openCallScope(outer: Scope, invocation: Invocation): Scope {
  const { capability, parent, path, principal, signal } = invocation;
  const own = capability.deadline === undefined ? undefined : Math.max(0, capability.deadline - Date.now());
  // The two clocks can differ by a part of a millisecond, so an equal deadline makes no timer
  const timeout = own !== undefined && own < outer.remaining() - 1 ? { timeout: own } : undefined;
  const bind = principal !== undefined && parent === undefined ? { bind: [{ key: PRINCIPAL as ScopeKey<unknown>, value: principal }] } : undefined;
  // Most nested calls have neither
  const scope = outer.child("call", keyOfProcedurePath(path), timeout || bind ? { ...timeout, ...bind } : undefined);
  follow(scope, signal);
  return scope;
}

/** The run of an admitted call. With the scope of a request, it runs in a scope of its own until its end. */
function runAdmitted<TOutput>(invocation: Invocation, options: InvokeOptions): Promise<ProcedureOutput<TOutput>> {
  if (options.scope === undefined) return runHandler<TOutput>(invocation, options, undefined);
  return runHandler<TOutput>(invocation, options, openCallScope(options.scope, invocation));
}

/**
 * The steps of an admitted call: the validation, the context, the handler and the output. The scope of the call closes at
 * the value, at the error, or at the end of the stream. Each nested call goes through here, so it is no async function:
 * an async function keeps all its variables on the heap while it waits.
 */
function runHandler<TOutput>(invocation: Invocation, options: InvokeOptions, scope: Scope | undefined): Promise<ProcedureOutput<TOutput>> {
  // A browser has no context after the wait, so the steps of a stream get the context from here
  const from = otelContext.active();
  return handlerResult(invocation, options, scope).then(
    (result) => outputOf<TOutput>(result, invocation, options, scope, from),
    (error: unknown) => {
      if (scope !== undefined) endScope(scope);
      throw error;
    },
  );
}

/** This function validates the input and starts the handler. The handler starts at once, unless its schema or its registry has a wait. */
function handlerResult(invocation: Invocation, options: InvokeOptions, scope: Scope | undefined): Promise<unknown> {
  const { procedure, input } = invocation;
  try {
    const parsed = options.inputValidated ? undefined : validateSchema(procedure.input, input);
    // A procedure that declares a read or a write of the registry sees each procedure of a lazy
    // registry (roadmap O93). An eager registry does not wait here.
    if (parsed instanceof Promise || (options.registry?.lazy && usesRegistry(procedure))) return waitedResult(parsed, invocation, options, scope);
    return Promise.resolve(startHandler(parsed === undefined ? input : acceptedInput(parsed, invocation), invocation, options, scope));
  } catch (error) {
    return Promise.reject(error);
  }
}

/** The result of a handler that starts after the wait for its schema or for its registry. */
async function waitedResult(parsing: SchemaResult<unknown> | Promise<SchemaResult<unknown>> | undefined, invocation: Invocation, options: InvokeOptions, scope: Scope | undefined): Promise<unknown> {
  const parsed = await parsing;
  const data = parsed === undefined ? invocation.input : acceptedInput(parsed, invocation);
  if (options.registry?.lazy && usesRegistry(invocation.procedure)) await options.registry.loadAll();
  return startHandler(data, invocation, options, scope);
}

/** This function makes the output of a call from the result of its handler, and closes the scope of the call. */
function outputOf<TOutput>(result: unknown, invocation: Invocation, options: InvokeOptions, scope: Scope | undefined, from: Context): ProcedureOutput<TOutput> | Promise<ProcedureOutput<TOutput>> {
  const { procedure } = invocation;
  // The scope of a stream closes at the end of the stream, and the scope of a value with a wait after that wait
  let later = false;
  try {
    if (isAsyncIterable(result)) {
      const output: ProcedureOutput<TOutput> = { kind: "stream", items: streamOf<TOutput>(result, invocation, options, scope, from) };
      later = true;
      return output;
    }
    const valid = validateOutput(procedure, result);
    // The output filter examines only what leaves the host
    const admit = invocation.depth === 0 ? options.admitItem : undefined;
    if (valid instanceof Promise || admit) {
      later = true;
      return admittedOutput<TOutput>(valid, admit, invocation, scope);
    }
    return { kind: "value", value: markedOutput(procedure, valid) as TOutput };
  } finally {
    if (scope !== undefined && !later) endScope(scope);
  }
}

/** The mark of the untrusted fields goes with the value, also into the output of a caller. */
function markedOutput(procedure: AnyProcedure, valid: unknown): unknown {
  return markUntrusted(valid, untrustedFieldsOf(procedure));
}

/** The output of a call that has an asynchronous schema or an output filter. */
async function admittedOutput<TOutput>(validating: unknown, admit: InvokeOptions["admitItem"], invocation: Invocation, scope: Scope | undefined): Promise<ProcedureOutput<TOutput>> {
  try {
    const { path, procedure } = invocation;
    const value = markedOutput(procedure, validating instanceof Promise ? await validating : validating);
    if (admit && !(await admit(value, invocation))) {
      throw new InvocationError("FORBIDDEN", `The clearance of the call does not permit the output of ${pathToKey(path)}`, path, "clearance");
    }
    return { kind: "value", value: value as TOutput };
  } finally {
    if (scope !== undefined) endScope(scope);
  }
}

/** This function gives the data of a parsed input. It throws the error `VALIDATION_ERROR` for a refused input. */
function acceptedInput(parsed: SchemaResult<unknown>, { input, path }: Invocation): unknown {
  if (!parsed.ok) throw new InvocationError("VALIDATION_ERROR", `Input validation failed for ${pathToKey(path)}: ${parsed.message}`, path);
  // A parse makes a new object, without the hidden scope of a raw input (`withScope()`). The
  // scope goes onto the parsed data, so a runner with a Zod schema can read the names of the
  // caller (docs review DOC-10: before, each runner needed its own workaround).
  return parsed.value === input ? input : withScope(parsed.value, scopeOf(input));
}

/** The context of a handler in the context `from` of its call. With a scope, it is the active scope: a client of the service reads it there. */
function handlerContext(from: Context, scope: Scope | undefined): Context {
  return scope === undefined ? from : withActiveScope(from, scope);
}

/** This function starts the handler of a call in its context, and gives what the handler returns. */
function startHandler(data: unknown, invocation: Invocation, options: InvokeOptions, scope: Scope | undefined): unknown {
  const { procedure } = invocation;
  const run = (): unknown => procedure.handler!(data, contextOf(procedure, options, invocation, invocation, scope));
  const start = invocation.depth === 0 ? (): unknown => timedHandler(invocation.path, run) : run;
  return scope === undefined ? start() : otelContext.with(handlerContext(otelContext.active(), scope), start);
}

/** The items of a handler that gives a stream. The scope of the call closes at their end. */
function streamOf<TOutput>(result: AsyncIterable<unknown>, invocation: Invocation, options: InvokeOptions, scope: Scope | undefined, from: Context): AsyncGenerator<TOutput, void, undefined> {
  // The reader takes the items after this call returned, in its own context. Thus each step of the
  // handler runs in the context of its call, as the handler of a single value does.
  const steps = stepsIn(handlerContext(from, scope), result);
  // A reader that closes the stream before its first item closes the result of the handler too
  const items = closableUnread(validatedItems(invocation, steps), steps);
  const admit = invocation.depth === 0 ? options.admitItem : undefined;
  const admitted = (admit ? closableUnread(admittedItems(items, admit, invocation), items) : items) as AsyncGenerator<TOutput, void, undefined>;
  return scope === undefined ? admitted : releasedAtEnd(admitted, () => endScope(scope));
}

/**
 * The result of the handler of a call of the host, with one point of its time (`procedures.server.handler.duration`).
 * The handler starts before an await. A stream gives no point: the reader sets the pace of its items.
 */
async function timedHandler(path: ProcedurePath, run: () => unknown): Promise<unknown> {
  const from = otelContext.active();
  const start = performance.now();
  let result: unknown;
  try {
    result = await run();
  } catch (error) {
    recordHandler(pathToKey(path), performance.now() - start, error, from);
    throw error;
  }
  if (!isAsyncIterable(result)) recordHandler(pathToKey(path), performance.now() - start, undefined, from);
  return result;
}

/** This function records one point of the refusal `error` of a call at `depth`, then gives the error. */
function refused(error: InvocationError, depth: number): InvocationError {
  recordRefusal(pathToKey(error.path), depth, error, otelContext.active());
  return error;
}

/** The items that the output filter of the host admits. */
async function* admittedItems(
  items: AsyncGenerator<unknown, void, undefined>,
  admit: AdmitItem,
  invocation: Invocation,
): AsyncGenerator<unknown, void, undefined> {
  for await (const item of items) {
    if (await admit(item, invocation)) yield item;
  }
}

/** This function finds the procedure at a path in the registry of the options, then runs it. */
export function invokePath<TOutput = unknown>(
  path: ProcedurePath,
  input: unknown,
  options: InvokeOptions = {},
): Promise<ProcedureOutput<TOutput>> {
  try {
    const registry = options.registry ?? PROCEDURE_REGISTRY;
    const procedure = registry.get(path);
    if (procedure) return invokeProcedure<TOutput>(procedure, input, options);
    // A miss of a lazy registry loads the packages of the path (roadmap O93). A hit does not wait.
    return resolvedCall<TOutput>(registry, path, input, options);
  } catch (error) {
    return Promise.reject(error);
  }
}

/** The call of a procedure that the registry does not have yet: a lazy registry loads it, and another registry gives the error `NOT_FOUND`. */
async function resolvedCall<TOutput>(registry: ProcedureRegistry, path: ProcedurePath, input: unknown, options: InvokeOptions): Promise<ProcedureOutput<TOutput>> {
  const procedure = registry.lazy ? await registry.resolve(path) : undefined;
  if (!procedure) {
    throw new InvocationError("NOT_FOUND", `Procedure not found: ${pathToKey(path)}`, path);
  }
  return invokeProcedure<TOutput>(procedure, input, options);
}

// =============================================================================
// Consumption
// =============================================================================

/**
 * One value of an output: the value, or the last item of a stream (the "sponge" mode). An
 * empty stream is an error.
 */
export async function outputValue<T>(output: ProcedureOutput<T>, path: ProcedurePath = []): Promise<T> {
  if (output.kind === "value") return output.value;
  let last: { value: T } | undefined;
  for await (const item of output.items) last = { value: item };
  if (!last) {
    throw new InvocationError("NO_OUTPUT", `Procedure gave no output: ${pathToKey(path)}`, path);
  }
  return last.value;
}

/** Each value of an output: the items of a stream, or the one value. */
export async function* outputItems<T>(output: ProcedureOutput<T>): AsyncGenerator<T, void, undefined> {
  if (output.kind === "value") {
    yield output.value;
    return;
  }
  yield* output.items;
}

/** The items of an output that `start` gives. Nothing runs until the reader asks for the first item. */
export async function* streamOutput<T>(start: () => Promise<ProcedureOutput<T>>): AsyncGenerator<T, void, undefined> {
  yield* outputItems(await start());
}

// =============================================================================
// Context
// =============================================================================

/**
 * The context of a procedure. Its `client` calls other procedures through `invokePath()` with
 * the same options, so the nested calls get the same metadata, signal, rules and interceptors.
 * With an invocation, the nested calls name it as their parent.
 */
export function createProcedureContext(
  procedure: AnyProcedure,
  options: InvokeOptions = {},
  invocation?: Invocation,
): ProcedureContext {
  return contextOf(procedure, options, options, invocation, options.scope);
}

/** The parts of a call that an interceptor can change. */
type CallParts = Pick<InvokeOptions, "signal" | "metadata" | "capability">;

/**
 * The context of a procedure, with the signal, the metadata and the capability of `parts`. Most handlers call no other
 * procedure, so the options of the nested calls are made at the first nested call.
 */
function contextOf(procedure: AnyProcedure, options: InvokeOptions, parts: CallParts, invocation: Invocation | undefined, scope: Scope | undefined): ProcedureContext {
  const { signal, metadata, capability } = parts;
  // Every context has a bus. With a signal, the waits of the handler on the bus end when the
  // invocation aborts, so a stream handler that waits on ctx.bus.stream() can finish. (Before,
  // no host set ctx.bus: deep dive CORE-15.) A nested call with the same signal gets the same view.
  const hostBus = options.bus ?? getGlobalEventBus();
  const bus = signal ? withEventBusSignal(hostBus, signal) : hostBus;
  let client: ProcedureClient | undefined;
  if (typeof options.client !== "function") client = options.client;
  else if (invocation) client = options.client(invocation);
  if (!client) {
    let nested: InvokeOptions | undefined;
    // The flag inputValidated is a fact about the input of this call, so each nested call
    // validates its own input
    client = registryClient(procedure, () => (nested ??= { ...options, scope, signal, metadata, capability, bus, inputValidated: undefined, parent: invocation ?? options.parent }));
  }
  const context: ProcedureContext = {
    metadata: metadata ?? {},
    path: procedure.path,
    client,
    bus,
    registry: options.registry ?? PROCEDURE_REGISTRY,
    capability: capability ?? UNLIMITED_CAPABILITY,
    resources: invocation && options.resources ? options.resources(invocation) : (EMPTY_RESOURCES as ResourcesOf),
  };
  if (signal) context.signal = signal;
  if (scope) context.scope = scope;
  if (options.expose) context.expose = options.expose;
  if (options.repository) context.repository = options.repository;
  if (options.onRef) context.onRef = options.onRef;
  if (options.principal !== undefined) context.principal = options.principal;
  // The procedure of the parent invocation made this call (roadmap R33: the root of the files)
  if (invocation?.parent) context.caller = invocation.parent.procedure;
  // The rules of the rows of a collection get the invocation of the call (roadmap CLI-41)
  if (invocation) context.invocation = invocation;
  // The output filter of the host, for the data that a handler sends later (roadmap CLI-15)
  const admitItem = options.admitItem;
  if (invocation && invocation.depth === 0 && admitItem) context.admit = async (item) => admitItem(item, invocation);
  // What the face of the call offers (CLI-12): the nested calls ask the same person, and only
  // the call of the host reports its progress, so the values of one call stay in order
  if (options.elicit) context.elicit = options.elicit;
  if (options.handles) context.handles = options.handles;
  if (options.progress && !invocation?.parent && !options.parent) context.progress = options.progress;
  return context;
}

/** The resources of an invocation when the host gives none. */
const EMPTY_RESOURCES = Object.freeze({});

/** The client of a procedure's context: it runs the nested calls from the registry. The first call makes the options. */
function registryClient(caller: AnyProcedure, optionsOf: () => InvokeOptions): ProcedureClient {
  return {
    async call<TInput, TOutput>(path: ProcedurePath, input: TInput, callOptions?: NestedCallOptions): Promise<TOutput> {
      const output = await startNested<TOutput>(caller, optionsOf(), path, input, callOptions);
      return output.kind === "value" ? output.value : outputValue(output, path);
    },
    stream<TInput, TOutput>(path: ProcedurePath, input: TInput, callOptions?: NestedCallOptions): AsyncIterable<TOutput> {
      return streamOutput(() => startNested<TOutput>(caller, optionsOf(), path, input, callOptions));
    },
  };
}

/** This function starts a nested call of `caller`. */
function startNested<TOutput>(caller: AnyProcedure, options: InvokeOptions, path: ProcedurePath, input: unknown, callOptions: NestedCallOptions | undefined): Promise<ProcedureOutput<TOutput>> {
  // The call policy of the host, with the immediate caller (BUGS-2026-07 H18, deep dive MCP-3).
  // It runs before the lookup, so a refused path tells nothing about the procedure.
  const refusal = nestedCallRefusal(caller, path, options);
  if (refusal) {
    // The refusal comes before the invocation and its interceptors, so it records its own point
    return Promise.reject(refused(new InvocationError(refusal.code, refusal.message, path), options.parent ? options.parent.depth + 1 : 1));
  }
  // A nested call gets the capability of its caller, or a narrower one that it asks for
  const narrow = callOptions?.narrow;
  if (!narrow) return invokePath<TOutput>(path, input, options);
  let capability: Capability;
  try {
    capability = narrowCapability(options.capability, narrow, options.clearanceOrder);
  } catch (error) {
    return Promise.reject(error);
  }
  return invokePath<TOutput>(path, input, { ...options, capability });
}
