/**
 * The context of OpenTelemetry for the calls of a client and the invocations of a host (roadmap
 * item C8 of otel-ts, decisions D5 and D6). This module uses `@opentelemetry/api` only. The API
 * does nothing until a program registers an SDK, for example with `startNodeTelemetry()` of
 * `@mark1russell7/otel-ts/node`.
 *
 * - With an SDK, each call gets a span of the API, and the registered propagator writes the
 *   context of the call into its metadata: `traceparent`, `tracestate` and `baggage`.
 * - With an SDK and no registered propagator, the W3C fallback of `w3c-fallback.ts` writes and
 *   reads these fields. No code of this package registers a propagator.
 * - With no SDK, `startApiSpan` gives undefined, and the W3C code of `traceparent.ts` operates as
 *   before (D6).
 */
import { context, createContextKey, isSpanContextValid, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import type { Attributes, Context, Span, SpanOptions, TextMapSetter } from "@opentelemetry/api";
import { errorMessage } from "@mark1russell7/text";
import type { ServerAddress } from "../client/types.js";
import { isCallerErrorCode } from "../client/errors/known-codes.js";
import { telemetryErrorOf } from "../private-message.js";
import { newIdempotencyKey } from "../procedures/idempotency.js";
import { decodeW3cBaggage, extractW3cTraceContext, injectW3cBaggage, injectW3cTraceContext, registeredFields, W3C_FIELDS } from "./w3c-fallback.js";

/** The name of the tracer of the spans of this package */
export const TRACER_NAME = "@procedures/client";

/**
 * The value of `rpc.system.name` for the spans of this package. The semantic conventions define
 * no value for this RPC system, and `procedures` is not one of the defined values.
 */
export const RPC_SYSTEM_NAME = "procedures";

/**
 * The names of the span attributes. The names of `rpc.*`, `server.*` and `error.type` are the
 * stable RPC names of `@opentelemetry/semantic-conventions` 1.45. The source copies them, because
 * that package is not a dependency of the published code. The names of `procedure.*` are of
 * this package: the conventions define no RPC attribute for them.
 */
export const SPAN_ATTRIBUTES = {
  /** The RPC system: always `RPC_SYSTEM_NAME` */
  rpcSystemName: "rpc.system.name",
  /** The fully-qualified name of the procedure, with dots: `users.get` */
  rpcMethod: "rpc.method",
  /** The error code of a failed call, the same as `procedure.error.code` */
  rpcStatusCode: "rpc.status_code",
  /** The host name or the IP address of the server of a client span */
  serverAddress: "server.address",
  /** The port of the server of a client span */
  serverPort: "server.port",
  /** The class of the error of a failed span: the error code, else the name of the error class */
  errorType: "error.type",
  /** The error code of a failed call */
  errorCode: "procedure.error.code",
  /** The number of the resend of a client span: 1 for the first retry. The first try has no value. */
  resendCount: "procedure.request.resend_count",
} as const;

/** The value of `error.type` for an error with no code and no class name */
const OTHER_ERROR_TYPE = "_OTHER";

/** The default port of each URL scheme of a transport */
const DEFAULT_PORTS: Readonly<Record<string, number>> = { "http:": 80, "https:": 443, "ws:": 80, "wss:": 443 };

/**
 * This function gives the server address of an absolute URL, or undefined for a relative URL or a
 * URL with no host. The port is the port of the URL, else the default port of its scheme.
 */
export function serverAddressOf(url: string): ServerAddress | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const address = parsed.hostname.replace(/^\[(.*)\]$/, "$1");
  if (address === "") return undefined;
  const port = parsed.port === "" ? DEFAULT_PORTS[parsed.protocol] : Number(parsed.port);
  return port === undefined ? { address } : { address, port };
}

/** This function gives the RPC attributes of a span of the procedure `method` (a name with dots) */
export function rpcAttributes(method: string, server?: ServerAddress): Attributes {
  const attributes: Attributes = { [SPAN_ATTRIBUTES.rpcSystemName]: RPC_SYSTEM_NAME, [SPAN_ATTRIBUTES.rpcMethod]: method };
  if (server !== undefined) attributes[SPAN_ATTRIBUTES.serverAddress] = server.address;
  if (server?.port !== undefined) attributes[SPAN_ATTRIBUTES.serverPort] = server.port;
  return attributes;
}

/** This function gives the value of `error.type` of `error`: its code, else the name of its class, else `_OTHER` */
export function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string" && code !== "") return code;
  if (error instanceof Error && error.name !== "") return error.name;
  return OTHER_ERROR_TYPE;
}

/**
 * This function gives `span` the status of an error, with the attributes `error.type`, and
 * `rpc.status_code` and `procedure.error.code` when the error has a code.
 */
export function failApiSpan(span: Span, type: string, message: string, code?: string): void {
  span.setStatus({ code: SpanStatusCode.ERROR, message });
  setErrorAttributes(span, type, code);
}

/** This function gives `span` the attribute `error.type`, and `rpc.status_code` and `procedure.error.code` when `code` is set. */
function setErrorAttributes(span: Span, type: string, code?: string): void {
  span.setAttribute(SPAN_ATTRIBUTES.errorType, type);
  if (code !== undefined) {
    span.setAttribute(SPAN_ATTRIBUTES.rpcStatusCode, code);
    span.setAttribute(SPAN_ATTRIBUTES.errorCode, code);
  }
}

/**
 * The key of the mark `internal call`. It is the same key as the key of `withInternalCall` of
 * `@mark1russell7/otel-ts/context`, because `createContextKey` gives `Symbol.for(description)`.
 * The propagator of otel-ts sends the baggage only on a call with this mark. A test pins the
 * description against otel-ts.
 */
export const INTERNAL_CALL_KEY: symbol = createContextKey("@mark1russell7/otel-ts/context internal call");

/** This function gives `from` with the mark `internal call`. */
export function asInternalCall(from: Context): Context {
  return from.setValue(INTERNAL_CALL_KEY, true);
}

/**
 * This function tells if a span of the API can have ids of its own. With no SDK, the provider of the API is a proxy
 * that has no tracer of an SDK, so a call makes no parent context and no span for the API.
 */
export function hasApiTracer(): boolean {
  const provider = trace.getTracerProvider() as { getDelegateTracer?: (name: string) => unknown };
  return typeof provider.getDelegateTracer !== "function" || provider.getDelegateTracer(TRACER_NAME) !== undefined;
}

/**
 * This function starts a span of the API, or gives undefined when no SDK gives the span ids of
 * its own. With no SDK, the API gives a span with no ids, or with the ids of its parent. `more` has
 * the links of the span, and `root` for a span that starts a new trace.
 */
export function startApiSpan(name: string, kind: SpanKind, parent: Context, attributes?: Attributes, more?: Pick<SpanOptions, "links" | "root">): Span | undefined {
  const parentSpan = trace.getSpanContext(parent);
  const span = trace.getTracer(TRACER_NAME).startSpan(name, attributes === undefined ? { kind, ...more } : { kind, attributes, ...more }, parent);
  const own = span.spanContext();
  if (isSpanContextValid(own) && own.spanId !== parentSpan?.spanId) return span;
  span.end();
  return undefined;
}

/**
 * This function ends `span`. When the call failed, the span gets the exception event and the
 * attributes of `error`, and the status of an error.
 *
 * The rule of OpenTelemetry for a server span: a caller error leaves the status unset. Thus a span
 * of the kind `SERVER` with a caller error (`isCallerErrorCode`) gets the event and the attributes,
 * and no status. `kind` is the kind of `span`. Without `kind`, each error gives the status of an error.
 *
 * An error whose message holds data of the caller (`withPrivateMessage`) gives its code in place of its message.
 */
export function endApiSpan(span: Span, failure?: unknown, kind?: SpanKind): void {
  if (failure !== undefined) {
    const error = telemetryErrorOf(failure);
    span.recordException(error instanceof Error ? error : String(error));
    const own = (error as { code?: unknown } | null)?.code;
    const code = typeof own === "string" ? own : undefined;
    if (kind === SpanKind.SERVER && code !== undefined && isCallerErrorCode(code)) setErrorAttributes(span, errorTypeOf(error), code);
    else failApiSpan(span, errorTypeOf(error), errorMessage(error), code);
  }
  span.end();
}

/**
 * This function gives the items of `source`, and makes `active` the active context during each
 * step of it: the start, each `next()` and the `return()` of an early stop. Thus the work of a
 * transport for one call, for example a handler in the process, runs in the span of the call.
 */
export async function* bindIterable<T>(active: Context, source: AsyncIterable<T>): AsyncGenerator<T, void, undefined> {
  const iterator = context.with(active, () => source[Symbol.asyncIterator]());
  let finished = false;
  try {
    for (;;) {
      let result: IteratorResult<T>;
      try {
        result = await context.with(active, () => iterator.next());
      } catch (error) {
        finished = true;
        throw error;
      }
      if (result.done === true) {
        finished = true;
        return;
      }
      yield result.value;
    }
  } finally {
    // A consumer that stops early stops the source too, as `yield*` does
    if (!finished && iterator.return !== undefined) await context.with(active, () => iterator.return!());
  }
}

/**
 * This function gives `source` with `active` as the active context of each step of its iterator: the
 * start, each `next()` and the `return()`. It adds no generator, so a `return()` goes to the iterator
 * at once, also while a `next()` waits. In the root context, for example with no SDK, it gives `source`.
 */
export function stepsIn<T>(active: Context, source: AsyncIterable<T>): AsyncIterable<T> {
  if (active === ROOT_CONTEXT) return source;
  return {
    [Symbol.asyncIterator]: (): AsyncIterator<T> => {
      const iterator = context.with(active, () => source[Symbol.asyncIterator]());
      return {
        next: () => context.with(active, () => iterator.next()),
        ...(iterator.return === undefined ? {} : { return: (value?: unknown) => context.with(active, () => iterator.return!(value)) }),
      };
    },
  };
}

const metadataSetter: TextMapSetter<Record<string, unknown>> = {
  set: (carrier, key, value) => {
    carrier[key] = value;
  },
};

/**
 * This function writes the context `from` into `metadata`, with the registered propagator.
 *
 * - When the registered propagator writes no `traceparent`, the W3C fallback writes the trace
 *   context (`w3c-fallback.ts`). An example is a process with an SDK and no registered propagator.
 * - When it writes no `baggage`, the fallback writes the baggage, but only on an internal call (D3).
 */
export function injectContext(from: Context, metadata: Record<string, unknown>): void {
  propagation.inject(from, metadata, metadataSetter);
  const fields = registeredFields();
  if (!fields.includes(W3C_FIELDS.traceparent)) injectW3cTraceContext(from, metadata);
  if (!fields.includes(W3C_FIELDS.baggage) && from.getValue(INTERNAL_CALL_KEY) === true) injectW3cBaggage(from, metadata);
}

/**
 * This function gives the parent context of an invocation of a host: the active context, with the
 * remote span of the `traceparent` and `tracestate` of `metadata` when they are valid. The baggage
 * of the metadata is not read: the host reads it only from a trusted caller (`@procedures/peer`).
 *
 * The registered propagator reads the trace context. When it reads no `traceparent`, the W3C
 * fallback reads it (`w3c-fallback.ts`). An example is a process with an SDK and no registered
 * propagator: before, each call of a host in it started a new trace.
 */
export function remoteParent(metadata: Record<string, unknown>, from: Context = context.active()): Context {
  const traceparent = metadata["traceparent"];
  if (typeof traceparent !== "string") return from;
  const tracestate = typeof metadata["tracestate"] === "string" ? metadata["tracestate"] : undefined;
  const carrier: Record<string, string> = tracestate === undefined ? { traceparent } : { traceparent, tracestate };
  const extracted = propagation.extract(from, carrier);
  const remote = trace.getSpanContext(extracted);
  if (extracted !== from && remote !== undefined && isSpanContextValid(remote)) return extracted;
  return registeredFields().includes(W3C_FIELDS.traceparent) ? from : extractW3cTraceContext(from, traceparent, tracestate);
}

/** The trace context that the caller of a call gave in its metadata: `traceparent` and `tracestate`, strings only */
export type CallerTrace = { readonly traceparent?: string; readonly tracestate?: string };

/** This function gives the `traceparent` and `tracestate` of `metadata`, before the client writes its own. */
export function callerTraceOf(metadata: Readonly<Record<string, unknown>>): CallerTrace {
  const { traceparent, tracestate } = metadata;
  return {
    ...(typeof traceparent === "string" ? { traceparent } : {}),
    ...(typeof tracestate === "string" ? { tracestate } : {}),
  };
}

/**
 * This function gives the parent context of a try of a call of a client (roadmap item C19 of
 * otel-ts): the active context when it has a valid span, else the remote span of `caller`, the
 * trace context that the caller gave in the metadata of the call. For example, `mark` gives the
 * environment variables `TRACEPARENT` and `TRACESTATE` there. Without this, the span of the call
 * started a new trace, and the propagator wrote that trace over the trace context of the caller.
 */
export function callParent(caller: CallerTrace, from: Context = context.active()): Context {
  const active = trace.getSpanContext(from);
  return active !== undefined && isSpanContextValid(active) ? from : remoteParent(caller, from);
}

/**
 * This function gives the context of the caller of an invocation of a host (roadmap item C10 of
 * otel-ts): the handler runs in it, so its logs, metrics, spans and nested calls carry the ids of
 * the caller.
 *
 * - The remote span of the `traceparent` and `tracestate` of `metadata` is always the parent.
 * - The `baggage` of `metadata` replaces the baggage of `from` only when the caller is trusted.
 *   When the registered propagator reads no baggage, the W3C fallback reads it.
 * - When the caller is not trusted, the context has no baggage: an end user cannot set the
 *   baggage of the services. The baggage of `from` can come from the headers of the same request,
 *   for example from the HTTP instrumentation of an SDK, so the function removes it too.
 */
export function callerContext(metadata: Record<string, unknown>, trusted: boolean, from: Context = context.active()): Context {
  const parent = remoteParent(metadata, from);
  if (!trusted) return propagation.getBaggage(parent) === undefined ? parent : propagation.deleteBaggage(parent);
  const baggage = metadata["baggage"];
  if (typeof baggage !== "string") return parent;
  // When the registered propagator reads no baggage, the W3C fallback reads it
  const extracted = propagation.getBaggage(propagation.extract(ROOT_CONTEXT, { baggage })) ?? (registeredFields().includes(W3C_FIELDS.baggage) ? undefined : decodeW3cBaggage(baggage));
  return extracted === undefined ? parent : propagation.setBaggage(parent, extracted);
}

/**
 * The context keys of a served call. They are common context keys of `@mark1russell7/otel-ts/context`
 * (`COMMON_CONTEXT_KEYS`), with `propagate: "internal"`: thus they are entries of the W3C baggage. The
 * processors of otel-ts copy them to each span and each log record, and to no metric. This package uses
 * the API only (D2), so the names are text here. A test holds them equal to the keys of otel-ts.
 */
export const CALL_CONTEXT_KEYS = { requestId: "request.id", enduserId: "enduser.id" } as const;

/** The longest value of a context key: the default `maxLength` of otel-ts. A longer value is not used. */
export const MAX_CONTEXT_VALUE_LENGTH = 256;

const usable = (value: string | undefined): value is string => value !== undefined && value.length > 0 && value.length <= MAX_CONTEXT_VALUE_LENGTH;

/**
 * This function gives the context of one call that a host serves: `from`, with `request.id` and
 * `enduser.id` in its baggage. `from` is the result of `callerContext`, so it has a baggage only from a
 * trusted caller.
 *
 * - `request.id`: the value of a trusted caller stays. Thus a nested call and the calls of a trusted
 *   service keep the id of the request of the user. Else the call gets a new random id. The id of the
 *   request of a transport is not used: the caller chooses it.
 * - `enduser.id`: the value of a trusted caller stays, because a trusted service sends the end user that
 *   it serves. Else the id of `enduser`, the principal that the server authenticated, when it is known.
 *
 * With no SDK, the API keeps no context, and the cost is one random id and one context object.
 */
export function servedCallContext(from: Context, enduser: string | undefined, newId: () => string = newIdempotencyKey): Context {
  const baggage = propagation.getBaggage(from) ?? propagation.createBaggage();
  let next = baggage;
  if (!usable(baggage.getEntry(CALL_CONTEXT_KEYS.requestId)?.value)) next = next.setEntry(CALL_CONTEXT_KEYS.requestId, { value: newId() });
  if (!usable(baggage.getEntry(CALL_CONTEXT_KEYS.enduserId)?.value) && usable(enduser)) next = next.setEntry(CALL_CONTEXT_KEYS.enduserId, { value: enduser });
  return next === baggage ? from : propagation.setBaggage(from, next);
}

/** The context of a call that a host serves, for the log lines after the call. The SERVER span replaces it at its start. */
export interface CallSlot {
  active: Context;
  /** True after the SERVER span of the call started. A later root invocation in the handler does not replace it. */
  hasSpan: boolean;
}

/** This key holds the slot of the served call in its context. */
const CALL_SLOT: symbol = createContextKey("@procedures/client call slot");

/**
 * This function gives the context of a served call with its slot. A failure of the call goes to the
 * log after the handler and its span ended. The slot keeps the context of the span for that line.
 */
export function withCallSlot(from: Context): { readonly context: Context; readonly slot: CallSlot } {
  const slot: CallSlot = { active: from, hasSpan: false };
  const context = from.setValue(CALL_SLOT, slot);
  slot.active = context;
  return { context, slot };
}

/** This function records `active`, the context of the SERVER span, in the slot of its call. Outside a served call, it does nothing. */
export function recordCallSpan(active: Context): void {
  const slot = active.getValue(CALL_SLOT) as CallSlot | undefined;
  if (slot === undefined || slot.hasSpan) return;
  slot.active = active;
  slot.hasSpan = true;
}
