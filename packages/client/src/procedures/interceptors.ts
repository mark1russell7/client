/**
 * Interceptors for every host (roadmap 1.2): a timeout, tracing and metrics.
 *
 * An interceptor runs around each invocation of `invokeProcedure()`, also the nested calls. A
 * host takes a list: `ProcedureServer({ interceptors })`, `new Client({ interceptors })` or
 * `invokeProcedure(procedure, input, { interceptors })`. See `invoke.ts` for the types.
 */

import { errorMessage } from "@mark1russell7/text";
import { InvocationError, closableUnread, type Interceptor, type Invocation, type ProcedureOutput } from "./invoke.js";
import { pathToKey, type ProcedurePath } from "./types.js";
import { toMs, type Duration } from "../duration.js";
import { realClock, type Cancel } from "../clock.js";
import { deadlinePassed, type Scope } from "../call-scope.js";
import { TRACEPARENT_METADATA_KEY, formatTraceparent, newSpanId, newTraceId, parseTraceparent } from "../tracing/traceparent.js";
import { context as otelContext, isSpanContextValid, SpanKind, trace, type Context, type Span } from "@opentelemetry/api";
import { recordCallTree, recordDeadlineHit, recordRefusal, recordServedCall } from "../tracing/call-metrics.js";
import { endApiSpan, hasApiTracer, recordCallSpan, remoteParent, rpcAttributes, startApiSpan } from "../tracing/otel.js";
import { linked } from "../tracing/linked-context.js";
import { startHostSpan } from "../tracing/call-edge.js";

// =============================================================================
// Timeout
// =============================================================================

export interface TimeoutInterceptorOptions {
  /** The time limit, for example `minutes(10)`. 0 or less: no limit. */
  limit: Duration;
  /**
   * The invocations to limit. The default is the calls of the host (depth 0): a nested call gets
   * the signal of its parent, so the limit of the parent ends it too.
   */
  appliesTo?: ((invocation: Invocation) => boolean) | undefined;
  /** This function gets each invocation that the interceptor limits (for tests and logs). */
  onLimit?: ((invocation: Invocation) => void) | undefined;
}

/** A signal that aborts when one of the signals aborts. */
function anySignal(signals: AbortSignal[]): AbortSignal {
  const any = (AbortSignal as { any?: (signals: AbortSignal[]) => AbortSignal }).any;
  if (any) return any(signals);
  const controller = new AbortController();
  for (const signal of signals) {
    if (signal.aborted) {
      controller.abort(signal.reason);
      break;
    }
    signal.addEventListener("abort", () => controller.abort(signal.reason), { once: true });
  }
  return controller.signal;
}

function timeoutError(path: ProcedurePath, ms: number): InvocationError {
  return new InvocationError("TIMEOUT", `Procedure timed out after ${ms} ms: ${pathToKey(path)}`, path);
}

/**
 * The items of a stream until the deadline. At the deadline, the reader gets the TIMEOUT error
 * and the stream gets `return()`.
 */
async function* itemsUntil<T>(
  items: AsyncGenerator<T, void, undefined>,
  deadline: Promise<never>,
  done: () => void,
): AsyncGenerator<T, void, undefined> {
  let finished = false;
  try {
    for (;;) {
      const step = await Promise.race([items.next(), deadline]);
      if (step.done) {
        finished = true;
        return;
      }
      yield step.value;
    }
  } finally {
    done();
    // The generator can wait on an await that the aborted signal ends later: do not wait for it
    if (!finished) void items.return(undefined).catch(() => undefined);
  }
}

/**
 * This interceptor ends an invocation that runs longer than `ms`: the reader gets a TIMEOUT
 * error, and the handler's signal aborts. A handler that ignores its signal can run on, but its
 * result is not used. For a stream, the limit covers the whole stream.
 */
export function timeoutInterceptor(options: TimeoutInterceptorOptions): Interceptor {
  return timeoutAfterMs({ ...options, ms: toMs(options.limit, "limit") });
}

/**
 * The timeout interceptor with a limit in milliseconds. The invocation uses it for the deadline
 * of a capability, which is a time in milliseconds. A limit of `Infinity` sets no timer. The timer
 * of the clock arms a limit above 2147483647 ms (24.8 days) in steps, so a long limit holds.
 */
export function timeoutAfterMs(options: Omit<TimeoutInterceptorOptions, "limit"> & { ms: number; scope?: Scope | undefined }): Interceptor {
  const { scope } = options;
  const { ms } = options;
  const appliesTo = options.appliesTo ?? ((invocation: Invocation) => invocation.depth === 0);
  return async (invocation, next) => {
    if (!(ms > 0) || ms === Number.POSITIVE_INFINITY || !appliesTo(invocation)) return next();
    options.onLimit?.(invocation);

    const controller = new AbortController();
    const signal = invocation.signal ? anySignal([invocation.signal, controller.signal]) : controller.signal;
    let cancel: Cancel | undefined;
    /** The context of the call: the point of a deadline hit gets its context keys */
    const from = otelContext.active();
    let onScope: (() => void) | undefined;
    const stop = (): void => {
      cancel?.();
      if (onScope) scope?.signal.removeEventListener("abort", onScope);
    };
    const deadline = new Promise<never>((_resolve, reject) => {
      const end = (): void => {
        stop();
        const error = timeoutError(invocation.path, ms);
        recordDeadlineHit(pathToKey(invocation.path), invocation.depth, error, from);
        controller.abort(error);
        reject(error);
      };
      cancel = realClock.after(ms, end);
      // The scope of the request has the same deadline. Its abort can come before the timer, and the
      // handler sees it. The call then ends here too, so its error is TIMEOUT in each case.
      if (scope !== undefined) {
        onScope = () => {
          if (deadlinePassed(scope)) end();
        };
        scope.signal.addEventListener("abort", onScope, { once: true });
      }
    });
    // A deadline that no one waits for must not be an unhandled rejection
    deadline.catch(() => undefined);

    let output: ProcedureOutput<unknown>;
    try {
      // The deadline goes into the capability: the nested calls and the remote calls see it
      output = await Promise.race([next({ signal, capability: { timeoutMs: ms } }), deadline]);
    } catch (error) {
      stop();
      throw error;
    }
    if (output.kind === "value") {
      stop();
      return output;
    }
    return { kind: "stream", items: closableUnread(itemsUntil(output.items, deadline, stop), output.items, stop) };
  };
}

// =============================================================================
// Tracing
// =============================================================================

/** One invocation as a span of a trace. */
export interface InvocationSpan {
  readonly id: string;
  /**
   * The span of the invocation whose handler made this call. A call of a host has the span of its
   * remote caller, when the caller sent a `traceparent` (roadmap R16), or none.
   */
  readonly parentId: string | undefined;
  /**
   * True when the parent span came from the `traceparent` of the call: the caller of a host. With an
   * SDK of OpenTelemetry, a local call of a client also has a remote parent: the span of its client.
   */
  readonly remoteParent?: boolean | undefined;
  /** The same for every span of one call of a host, and of its caller when it sent a trace. */
  readonly traceId: string;
  readonly path: ProcedurePath;
  readonly key: string;
  readonly depth: number;
  /** The start, in milliseconds from `now()`. */
  readonly start: number;
  end: number | undefined;
  durationMs: number | undefined;
  status: "running" | "ok" | "error";
  /** The message of the error. */
  error?: string | undefined;
  /** The code of an invocation error (`TIMEOUT`, `VALIDATION_ERROR` and so on). */
  code?: string | undefined;
  kind?: "value" | "stream" | undefined;
  /** The number of items of a stream. */
  items?: number | undefined;
}

export interface TracingInterceptorOptions {
  /** This function gets each span when its invocation ends (a stream: when the stream ends). */
  onSpan: (span: InvocationSpan) => void;
  /** This function gets each span when its invocation starts. */
  onStart?: ((span: InvocationSpan) => void) | undefined;
  /** The clock. The default is `performance.now()`. */
  now?: (() => number) | undefined;
  /**
   * With an SDK of OpenTelemetry, each invocation is also a span of the API, and the span ids come
   * from it: a host span (`SERVER`) for a call of a host, an `INTERNAL` span for a nested call.
   * The handler runs in the context of its span. Each call of a host is also one point of the metric
   * `rpc.server.call.duration`. Its nested calls give one point of `procedures.server.call.depth` and
   * of `procedures.server.call.nested`. Each refused invocation is one point of
   * `procedures.call.refusals`. Default: true. With no SDK, this option does nothing.
   */
  apiSpans?: boolean | undefined;
}


/**
 * The key of the mark of a tracing interceptor that makes spans of the API. `Symbol.for` gives the
 * same key in each copy of this package, so a host finds the mark of an interceptor of another copy.
 */
const API_SPANS_MARK: unique symbol = Symbol.for("@procedures/client.tracingInterceptor.apiSpans");

/**
 * This function tells if `interceptor` is a `tracingInterceptor` that makes spans of the API (the
 * option `apiSpans` is not false). The procedures host of `@procedures/peer` adds its own tracing
 * interceptor only when the interceptors of its policy have none.
 */
export function makesApiSpans(interceptor: Interceptor): boolean {
  return (interceptor as Interceptor & { readonly [API_SPANS_MARK]?: boolean })[API_SPANS_MARK] === true;
}

/**
 * This interceptor makes a span for each invocation, with the span of its parent. A host can
 * send the spans to a trace backend, a log or the site's trace view.
 */
export function tracingInterceptor(options: TracingInterceptorOptions): Interceptor {
  const interceptor = tracingInterceptorOf(options);
  if (options.apiSpans !== false) Object.defineProperty(interceptor, API_SPANS_MARK, { value: true });
  return interceptor;
}

/** This function makes the interceptor of `tracingInterceptor`, without the mark. */
function tracingInterceptorOf(options: TracingInterceptorOptions): Interceptor {
  const now = options.now ?? (() => performance.now());
  /** The open spans, by the id of their invocation */
  const open = new Map<number, InvocationSpan>();
  /** The open spans of the API, by the id of their invocation */
  const apiOpen = new Map<number, Span>();
  /** The contexts of the open calls of the host, by the id of their invocation: each one gives a point of the metric */
  const served = new Map<number, Context>();
  /** The nested calls of each open call of the host, by the id of its invocation: the deepest level and the count */
  const trees = new Map<number, { deepest: number; nested: number }>();

  const finish = (span: InvocationSpan, invocationId: number, error?: unknown): void => {
    span.end = now();
    span.durationMs = span.end - span.start;
    if (error !== undefined) {
      span.status = "error";
      span.error = errorMessage(error);
      const code = (error as { code?: unknown }).code;
      if (typeof code === "string") span.code = code;
    } else {
      span.status = "ok";
    }
    open.delete(invocationId);
    // A call of the host has a context in `served`: its span of the API has the kind SERVER
    const from = served.get(invocationId);
    const apiSpan = apiOpen.get(invocationId);
    if (apiSpan !== undefined) {
      apiOpen.delete(invocationId);
      endApiSpan(apiSpan, error, from === undefined ? SpanKind.INTERNAL : SpanKind.SERVER);
    }
    // An error of a remote call is a refusal of the remote host: that host counts it
    if (error instanceof InvocationError && options.apiSpans !== false) recordRefusal(span.key, span.depth, error, from ?? otelContext.active());
    if (from !== undefined) {
      served.delete(invocationId);
      recordServedCall(span.key, span.durationMs, error, from);
      const tree = trees.get(invocationId);
      if (tree !== undefined) {
        trees.delete(invocationId);
        recordCallTree(span.key, tree.deepest, tree.nested, from);
      }
    }
    options.onSpan(span);
  };

  return async (invocation, next) => {
    const parent = invocation.parent ? open.get(invocation.parent.id) : undefined;
    const key = pathToKey(invocation.path);
    // With no SDK, the API gives no ids, so the call reads no parent for it
    const api = options.apiSpans !== false && hasApiTracer();
    // With an SDK, the span of the API gives the ids (roadmap C8 of otel-ts, D5). The parent is the
    // span of the parent invocation, else the span of the traceparent of the call.
    const parentApi = invocation.parent ? apiOpen.get(invocation.parent.id) : undefined;
    // A span that the handler of the parent started (a step span of client.chain) is active, in the
    // trace of the parent: it is the parent of the nested call.
    const active = parentApi === undefined ? undefined : trace.getSpan(otelContext.active());
    const handlerSpan = parentApi !== undefined && active !== undefined && active !== parentApi && active.spanContext().traceId === parentApi.spanContext().traceId;
    const apiParent = !api ? otelContext.active() : parentApi === undefined ? remoteParent(invocation.metadata) : handlerSpan ? otelContext.active() : trace.setSpan(linked(otelContext.active()), parentApi);
    // The span has the attributes of the RPC semantic conventions: the system and the method
    // A call of the host can be a link or a junction: then its span is the root of a new trace
    const host = api && !invocation.parent ? startHostSpan(key, apiParent, invocation.metadata) : undefined;
    const apiSpan = host ? host.span : api ? startApiSpan(key, SpanKind.INTERNAL, apiParent, rpcAttributes(key)) : undefined;
    const apiContext = apiSpan === undefined ? undefined : trace.setSpan(linked(apiParent), apiSpan);
    // A failure of the call goes to the log after the span ended: the host keeps this context for it
    if (apiContext !== undefined && !invocation.parent) recordCallSpan(apiContext);
    const apiParentSpan = apiSpan === undefined || host?.root ? undefined : trace.getSpanContext(apiParent);
    // With no SDK: a call of a host continues the trace of its caller (W3C traceparent, roadmap R16)
    const remote = parent || apiSpan ? undefined : parseTraceparent(invocation.metadata[TRACEPARENT_METADATA_KEY]);
    // W3C span ids, so a trace backend can join the spans of the client and of the server
    const id = apiSpan?.spanContext().spanId ?? newSpanId();
    const apiParentId = apiParentSpan !== undefined && isSpanContextValid(apiParentSpan) ? apiParentSpan.spanId : undefined;
    const span: InvocationSpan & { remoteParent?: boolean } = {
      id,
      parentId: apiSpan ? apiParentId : (parent?.id ?? remote?.spanId),
      traceId: apiSpan?.spanContext().traceId ?? parent?.traceId ?? remote?.traceId ?? newTraceId(),
      path: invocation.path,
      key,
      depth: invocation.depth,
      start: now(),
      end: undefined,
      durationMs: undefined,
      status: "running",
    };
    // Not a spread in the object above: each field after a spread makes the object larger one step at a time
    if (remote || (apiParentId !== undefined && apiParentSpan?.isRemote === true)) span.remoteParent = true;
    open.set(invocation.id, span);
    if (apiSpan !== undefined) apiOpen.set(invocation.id, apiSpan);
    if (options.apiSpans !== false && !invocation.parent) {
      // The points of the call have its own span in their context. An SDK with exemplars reads the ids there.
      const from = otelContext.active();
      served.set(invocation.id, apiSpan === undefined ? from : trace.setSpan(from, apiSpan));
      trees.set(invocation.id, { deepest: 0, nested: 0 });
    } else if (invocation.parent && trees.size > 0) {
      // A nested call counts in the tree of its call of the host, while that call is open
      let root: Invocation = invocation;
      while (root.parent) root = root.parent;
      const tree = trees.get(root.id);
      if (tree !== undefined) {
        tree.nested++;
        tree.deepest = Math.max(tree.deepest, invocation.depth);
      }
    }
    options.onStart?.(span);

    let output: ProcedureOutput<unknown>;
    try {
      // The nested calls (and their remote calls) carry the span of this invocation (R16)
      const sampled = apiSpan === undefined || (apiSpan.spanContext().traceFlags & 1) === 1;
      const run = () => next({ metadata: { ...invocation.metadata, [TRACEPARENT_METADATA_KEY]: formatTraceparent(span.traceId, id, sampled) } });
      // The handler runs in the context of its span, so its logs, metrics and calls get the ids
      output = await (apiContext === undefined ? run() : otelContext.with(apiContext, run));
    } catch (error) {
      finish(span, invocation.id, error);
      throw error;
    }
    if (output.kind === "value") {
      span.kind = "value";
      finish(span, invocation.id);
      return output;
    }
    span.kind = "stream";
    span.items = 0;
    const items = output.items;
    return {
      kind: "stream",
      items: closableUnread(
        (async function* () {
          let failure: unknown;
          try {
            for await (const item of items) {
              span.items = (span.items ?? 0) + 1;
              yield item;
            }
          } catch (error) {
            failure = error;
            throw error;
          } finally {
            finish(span, invocation.id, failure);
          }
        })(),
        items,
        // A stream closed before its first item ends its span too
        () => finish(span, invocation.id),
      ),
    };
  };
}

// =============================================================================
// Metrics
// =============================================================================

/** The counts of one procedure. */
export interface ProcedureMetrics {
  calls: number;
  errors: number;
  /** The sum of the durations, in milliseconds. */
  totalMs: number;
  maxMs: number;
  /**
   * The part of these calls that came from a caller of the host: the real requests. The nested calls
   * are not in it. It is absent for a procedure with nested calls only.
   */
  requests?: RequestMetrics | undefined;
  /** The steps of the programs of `client.chain`. It is absent for each other procedure. */
  steps?: ChainMetrics | undefined;
}

/** The calls of one procedure that came from a caller of the host. */
export interface RequestMetrics {
  calls: number;
  /** The sum of the durations, in milliseconds. The duration of a stream ends with its last item. */
  totalMs: number;
  maxMs: number;
  /**
   * The part of `totalMs` in which the event loop had no work: the wait for I/O or a timer, in
   * milliseconds. The event loop is one for the process. When requests overlap, the work of one
   * request is not in the wait of the others, so the number is a lower bound of the wait. It is
   * absent in a runtime with no `performance.eventLoopUtilization`, for example a browser.
   */
  waitMs?: number | undefined;
}

/** The lengths of the programs of `client.chain`. */
export interface ChainMetrics {
  /** The sum of the steps of each call. The mean length is `total` divided by `calls`. */
  total: number;
  /** The steps of the longest program. */
  max: number;
}

/** A metrics interceptor and its counts. */
export interface MetricsInterceptor {
  interceptor: Interceptor;
  /** A copy of the counts, by procedure key. */
  snapshot(): Record<string, ProcedureMetrics>;
  reset(): void;
}

/** The key of the procedure that runs a list of steps */
const CHAIN_KEY = "client.chain";

/** This function gives the total idle time of the event loop, in milliseconds, or `undefined` when the runtime has no such number. */
function eventLoopIdle(): number | undefined {
  const { performance: runtime } = globalThis as { performance?: { eventLoopUtilization?: () => { idle: number } } };
  return runtime?.eventLoopUtilization?.().idle;
}

/** This function gives the number of steps in the input of `client.chain`. An input with no list of steps gives `undefined`. */
function stepsOf(input: unknown): number | undefined {
  const steps = (input as { steps?: unknown } | null | undefined)?.steps;
  return Array.isArray(steps) ? steps.length : undefined;
}

/** The options of `metricsInterceptor`. */
export interface MetricsInterceptorOptions {
  /** The clock. The default is `performance.now()`. */
  now?: (() => number) | undefined;
  /** The total idle time of the event loop, in milliseconds. The default is the number of the runtime. */
  idle?: (() => number | undefined) | undefined;
}

/**
 * This function makes an interceptor that counts the calls, the errors and the time of each procedure.
 * It also counts the requests of the callers of the host with their wait, and the steps of each
 * `client.chain` call.
 */
export function metricsInterceptor(options: MetricsInterceptorOptions = {}): MetricsInterceptor {
  const idle = options.idle ?? eventLoopIdle;
  const counts = new Map<string, ProcedureMetrics>();
  /** The idle time of the event loop at the start of each open request */
  const idleAtStart = new WeakMap<InvocationSpan, number>();
  /** The number of steps of each open `client.chain` call */
  const chainLengths = new WeakMap<InvocationSpan, number>();
  /** The number of steps of the call that starts now. `onStart` runs in the same turn and reads it. */
  let starting: number | undefined;
  const entryOf = (key: string): ProcedureMetrics => {
    let entry = counts.get(key);
    if (entry === undefined) counts.set(key, (entry = { calls: 0, errors: 0, totalMs: 0, maxMs: 0 }));
    return entry;
  };
  const recordRequest = (entry: ProcedureMetrics, span: InvocationSpan, duration: number): void => {
    const requests = (entry.requests ??= { calls: 0, totalMs: 0, maxMs: 0 });
    requests.calls++;
    requests.totalMs += duration;
    requests.maxMs = Math.max(requests.maxMs, duration);
    const before = idleAtStart.get(span);
    const after = before === undefined ? undefined : idle();
    if (before !== undefined && after !== undefined) requests.waitMs = (requests.waitMs ?? 0) + Math.min(duration, Math.max(0, after - before));
  };
  const spans = tracingInterceptor({
    apiSpans: false,
    onStart: (span) => {
      if (starting !== undefined) chainLengths.set(span, starting);
      if (span.depth !== 0) return;
      const before = idle();
      if (before !== undefined) idleAtStart.set(span, before);
    },
    onSpan: (span) => {
      const duration = span.durationMs ?? 0;
      const entry = entryOf(span.key);
      entry.calls++;
      if (span.status === "error") entry.errors++;
      entry.totalMs += duration;
      entry.maxMs = Math.max(entry.maxMs, duration);
      if (span.depth === 0) recordRequest(entry, span, duration);
      const length = chainLengths.get(span);
      if (length !== undefined) {
        const steps = (entry.steps ??= { total: 0, max: 0 });
        steps.total += length;
        steps.max = Math.max(steps.max, length);
      }
    },
    ...(options.now ? { now: options.now } : {}),
  });
  return {
    interceptor: (invocation, next) => {
      starting = pathToKey(invocation.path) === CHAIN_KEY ? stepsOf(invocation.input) : undefined;
      return spans(invocation, next);
    },
    snapshot: () =>
      Object.fromEntries(
        [...counts].map(([key, value]) => [
          key,
          { ...value, ...(value.requests ? { requests: { ...value.requests } } : {}), ...(value.steps ? { steps: { ...value.steps } } : {}) },
        ]),
      ),
    reset: () => counts.clear(),
  };
}
