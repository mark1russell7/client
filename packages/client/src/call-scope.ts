/**
 * The scope of a call: the call context of a request, as a scope of `@mark1russell7/service/scope`.
 *
 * The HTTP transport of the service makes one scope for each request. The scope has the signal, the
 * deadline (the header `timeout-ms` included), the trace and the identity of the request. A face
 * gives this scope to the server (`ServerRequest.scope`), and the server makes the context of the
 * procedure from it. A nested call is a `call` child of the scope of its parent. Thus the host keeps
 * no second store of the call context.
 *
 * This module imports only the types of the service. A caller without a scope loses nothing: the
 * signal, the metadata and the active context of OpenTelemetry then give the context, as before.
 */

import type { CallContext } from "@mark1russell7/service";
import type { Scope, ScopeKey } from "@mark1russell7/service/scope";
import { ROOT_CONTEXT, context, createContextKey, isSpanContextValid, trace, type Context } from "@opentelemetry/api";
import type { Principal } from "./server/types.js";
import { linked } from "./tracing/linked-context.js";
import { callerContext, injectContext } from "./tracing/otel.js";

export type { Scope, ScopeKey } from "@mark1russell7/service/scope";

/**
 * This key holds the principal of a call in its scope: `ctx.scope.get(PRINCIPAL)`. The server binds
 * it after the authentication, and the scopes of the nested calls give it too.
 */
export const PRINCIPAL: ScopeKey<Principal> = { name: "@procedures/client principal" };

/**
 * This key holds the active scope in a context of OpenTelemetry. It is the key of the entry `/otel`
 * of the service, so `currentScope()` of that entry gives the scope of the call. This package does
 * not import that entry, because it needs `@mark1russell7/otel-ts`. A test holds the two keys equal.
 */
const ACTIVE_SCOPE: symbol = createContextKey("@mark1russell7/service/scope");

/** The header with the remaining time of a call in milliseconds: `TIMEOUT_HEADER` of the service. */
const TIMEOUT_HEADER = "timeout-ms";

/** This function tells a context of OpenTelemetry from another value of the trace of a scope. */
function isContext(value: unknown): value is Context {
  return typeof value === "object" && value !== null && typeof (value as Context).getValue === "function" && typeof (value as Context).setValue === "function";
}

/** This function tells a scope from another third argument of a handler, for example `next` of Express. */
export function asScope(value: unknown): Scope | undefined {
  return typeof value === "object" && value !== null && typeof (value as Scope).child === "function" && (value as Scope).signal instanceof AbortSignal ? (value as Scope) : undefined;
}

/** This function gives the context of OpenTelemetry `from` with `scope` as its active scope. */
export function withActiveScope(from: Context, scope: Scope): Context {
  return linked(from).setValue(ACTIVE_SCOPE, scope);
}

/**
 * This function gives the context from which a call starts: the trace of its scope, or else the
 * active context. In the line of the scope, the active context stays, with each span that started in it.
 */
export function contextOfScope(scope: Scope | undefined): Context {
  const active = context.active();
  if (scope === undefined || !isContext(scope.trace)) return active;
  const current = active.getValue(ACTIVE_SCOPE) as Scope | undefined;
  for (let at: Scope | null = scope; at !== null && current !== undefined; at = at.parent) {
    if (at === current && current.trace === scope.trace) return active;
  }
  return scope.trace;
}

/**
 * The call context of the listeners of a host, for the option `callContext` of `httpTransport`. The
 * scope of each request then has the trace of the headers of the request. The headers of a request
 * without a trace keep the active span, for example the span of an HTTP instrumentation.
 */
export const requestCallContext: CallContext = {
  trace(headers, trusted) {
    const active = context.active();
    const span = trace.getSpanContext(active);
    return callerContext(headers, trusted, span !== undefined && isSpanContextValid(span) ? active : ROOT_CONTEXT);
  },
  run: (scope, fn) => context.with(withActiveScope(contextOfScope(scope), scope), fn),
  current: () => context.active().getValue(ACTIVE_SCOPE) as Scope | undefined,
  headers(scope) {
    const headers: Record<string, string> = {};
    injectContext(contextOfScope(scope), headers);
    const remaining = scope?.remaining() ?? Number.POSITIVE_INFINITY;
    if (Number.isFinite(remaining)) headers[TIMEOUT_HEADER] = String(Math.max(0, Math.floor(remaining)));
    return headers;
  },
};

/** True when a scope stopped at its deadline. The reason of its signal is then a `TimeoutError`. */
export function deadlinePassed(scope: Scope | undefined): boolean {
  return scope !== undefined && scope.signal.aborted && (scope.signal.reason as { name?: unknown } | undefined)?.name === "TimeoutError";
}

/** The signal that a scope follows (`follow()`). */
const FOLLOWED = new WeakMap<Scope, AbortSignal>();

/** True when a scope above `scope` aborts with `signal`. The abort of a scope goes to each open child, with its reason. */
function aboveFollows(scope: Scope, signal: AbortSignal): boolean {
  for (let at = scope.parent; at !== null; at = at.parent) if (at.signal === signal || FOLLOWED.get(at) === signal) return true;
  return false;
}

/**
 * This function aborts `scope` when `signal` aborts, until the close of the scope. A nested call has the signal of its
 * caller in most cases, and then the scope of the caller gives it the abort: the nested call adds no listener. The timer of an
 * interceptor can end a call before the timer of its scope, with an error of the code `TIMEOUT`.
 * The reason of the scope is a `TimeoutError` in each case, so `deadlinePassed()` sees the deadline.
 */
export function follow(scope: Scope, signal: AbortSignal | undefined): void {
  if (signal === undefined || signal === scope.signal || scope.closed || (!signal.aborted && aboveFollows(scope, signal))) return;
  const abort = (): void => {
    const { reason } = signal;
    scope.abort(reason?.code === "TIMEOUT" ? new DOMException(reason.message, "TimeoutError") : reason);
  };
  if (signal.aborted) {
    abort();
    return;
  }
  FOLLOWED.set(scope, signal);
  signal.addEventListener("abort", abort, { once: true });
  scope.defer(() => signal.removeEventListener("abort", abort));
}

/** The options of `requestEntry()`. */
interface RequestEntryOptions {
  /** The trace of the request. */
  readonly trace: unknown;
  /** The metadata of the request: its text `timeout-ms` is the remaining time of the sender. */
  readonly metadata?: Readonly<Record<string, unknown>> | undefined;
}

/**
 * This function makes the scope of a request that comes inside the scope of another request: a frame
 * of a WebSocket connection, or a call of a batch. A request has its own trace and its own time, so
 * its scope is an entry next to `outer`, not a child of it. The deadline is not later than the
 * deadline of `outer`. The caller of the function gives the signals that stop the request to `follow()`.
 */
export function requestEntry(outer: Scope, name: string, options: RequestEntryOptions): Scope {
  let home = outer;
  while (home.parent !== null && home.kind !== "phase" && home.kind !== "service" && home.kind !== "process") home = home.parent;
  const sent = options.metadata?.[TIMEOUT_HEADER];
  const remaining = outer.remaining();
  return home.entry("request", name, {
    trace: options.trace,
    identity: outer.identity,
    ...(typeof sent === "string" ? { headers: { [TIMEOUT_HEADER]: sent } } : {}),
    ...(Number.isFinite(remaining) ? { timeout: remaining } : {}),
  });
}

/**
 * This function closes the scope of a call that ended. An error of a resource of the scope does not
 * change the result of the call. It goes to `onError`, or else to the close of the parent, and the
 * service reports it from there.
 */
export function endScope(scope: Scope, onError?: (error: unknown) => void): void {
  scope.close().catch((error: unknown) => {
    if (onError) {
      onError(error);
      return;
    }
    // A closing parent waits for this scope, and then it has the error already
    if (scope.parent === null || scope.parent.closed) return;
    scope.parent.defer(() => Promise.reject(error));
  });
}
