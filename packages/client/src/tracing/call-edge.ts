/**
 * The two sides of a call edge that is a link or a junction (`call-shape.ts`).
 *
 * - The caller starts the `CLIENT` span and sends the edge in the metadata of the call, with the key
 *   `trace-edge`. A usual call has no such key: its host continues the trace of the caller.
 * - The host starts the `SERVER` span as the root of a new trace, with a link to the `CLIENT` span.
 *   For a junction, the caller plans the ids of that root and links to it before the call.
 *
 * A host that does not know the key, or that has no SDK, continues the trace of the caller.
 *
 * This package uses the API only (decision D2 of otel-ts). So the names and the global slots of
 * `@mark1russell7/otel-ts/spans` are text here, as for `INTERNAL_CALL_KEY`.
 */
import { context, createContextKey, SpanKind, trace } from "@opentelemetry/api";
import type { Attributes, Context, Link, Span, SpanContext } from "@opentelemetry/api";
import type { ServerAddress } from "../client/types.js";
import type { CallPlace, CallShape } from "./call-shape.js";
import { rpcAttributes, startApiSpan } from "./otel.js";
import { formatTraceparent, newSpanId, newTraceId, parseTraceparent } from "./traceparent.js";

/** The metadata key of the edge of a call that is a link or a junction */
export const TRACE_EDGE_METADATA_KEY = "trace-edge";

/** The names of the junctions of otel-ts: the role of a span, and the direction of a link */
const JUNCTION_ROLE = "junction.role";
const JUNCTION_LINK = "junction.link";

/** The edge of a call as data. It holds random ids only. */
export interface TraceEdge {
  /** The `CLIENT` span of the call, as a W3C `traceparent` */
  readonly stub: string;
  /** The planned root of the new trace of a junction, as a W3C `traceparent`. A link has no planned root. */
  readonly root?: string;
}

/** The host names of the computer of the caller */
const LOOPBACK = /^(localhost|127(\.\d+){3}|::1)$/;

/**
 * This function gives the place of the host of a transport. A transport with no address operates in
 * the process, but an HTTP or WebSocket transport with a relative URL has a remote host.
 */
export function placeOf(name: string, server: ServerAddress | undefined): CallPlace {
  if (server !== undefined) return LOOPBACK.test(server.address) ? "computer" : "remote";
  return name === "http" || name === "websocket" ? "remote" : "process";
}

const junctionLink = (spanContext: SpanContext, direction: "forward" | "back"): Link => ({ context: spanContext, attributes: { [JUNCTION_LINK]: direction } });

/**
 * This function starts the `CLIENT` span of a try of a call and writes the edge of `shape` into
 * `metadata`. It removes an edge that is there: the edge of an outer call is not the edge of this call.
 */
export function startCallerSpan(name: string, shape: CallShape, parent: Context, attributes: Attributes, metadata: Record<string, unknown>): Span | undefined {
  delete metadata[TRACE_EDGE_METADATA_KEY];
  const planned = shape === "junction" ? { traceId: newTraceId(), spanId: newSpanId(), traceFlags: 0, isRemote: true } : undefined;
  const span = startApiSpan(name, SpanKind.CLIENT, parent, planned ? { ...attributes, [JUNCTION_ROLE]: "stub" } : attributes, planned && { links: [junctionLink(planned, "forward")] });
  if (span !== undefined && shape !== "parent") {
    const { traceId, spanId, traceFlags } = span.spanContext();
    const edge: TraceEdge = {
      stub: formatTraceparent(traceId, spanId, (traceFlags & 1) === 1),
      // The caller does not sample the new trace: the flags are 00
      ...(planned && { root: formatTraceparent(planned.traceId, planned.spanId, false) }),
    };
    metadata[TRACE_EDGE_METADATA_KEY] = edge;
  }
  return span;
}

/** This key holds true in the context of a call whose caller the host trusts. */
const TRUSTED_CALLER: symbol = createContextKey("@procedures/client trusted caller");

/** The key of a planned trace id of a caller that is not trusted. The sampler of otel-ts then decides on a new random id. */
const UNTRUSTED_PLAN: symbol = createContextKey("@mark1russell7/otel-ts/spans untrusted plan");

/** This function gives `from` with the trust of the host in the caller. */
export function withCallerTrust(from: Context, trusted: boolean): Context {
  return from.setValue(TRUSTED_CALLER, trusted);
}

/** The id generator of a tracer provider, and the ids that its next span start takes */
interface IdGenerator {
  generateTraceId(): string;
  generateSpanId(): string;
}
type PlannedIds = { traceId?: string | undefined; spanId?: string | undefined };

/** The two global slots of otel-ts: the planned ids, and the id generator of its registration */
const PLAN_SLOT = Symbol.for("@mark1russell7/otel-ts/spans planned ids");
const GENERATOR_SLOT = Symbol.for("@mark1russell7/otel-ts/spans id generator");

/**
 * This function runs `start`, one start of a span, with the ids of `planned`. An id generator that is
 * the `plannedIdGenerator()` of otel-ts reads the first slot. The generator of its registration is in the
 * second slot, and it gives the ids during `start` only. With each other generator, the span gets new ids.
 */
function withPlannedIds<T>({ traceId, spanId }: SpanContext, start: () => T): T {
  const slots = globalThis as { [PLAN_SLOT]?: PlannedIds | undefined; [GENERATOR_SLOT]?: IdGenerator | undefined };
  const before = slots[PLAN_SLOT];
  const generator = slots[GENERATOR_SLOT];
  const own = generator && Object.getOwnPropertyDescriptors(generator);
  slots[PLAN_SLOT] = { traceId, spanId };
  if (generator) Object.assign(generator, { generateTraceId: () => traceId, generateSpanId: () => spanId });
  try {
    return start();
  } finally {
    slots[PLAN_SLOT] = before;
    for (const method of ["generateTraceId", "generateSpanId"] as const) {
      if (!generator) break;
      delete (generator as Partial<IdGenerator>)[method];
      if (own?.[method]) Object.defineProperty(generator, method, own[method]);
    }
  }
}

/** The span context of a `traceparent` of an edge, or undefined when it is not valid */
function remoteSpan(value: unknown): SpanContext | undefined {
  const parsed = parseTraceparent(value);
  return parsed && { traceId: parsed.traceId, spanId: parsed.spanId, traceFlags: parsed.sampled ? 1 : 0, isRemote: true };
}

/** The `SERVER` span of a call */
export interface HostSpan {
  readonly span: Span | undefined;
  /** True when the span is the root of a new trace */
  readonly root: boolean;
}

/**
 * This function starts the `SERVER` span of the procedure `key` in `parent`, with the edge of `metadata`.
 * With no valid edge, the span is a child of the span of `parent`.
 *
 * The caller chose the ids of a junction. When the host does not trust the caller, the sampler of otel-ts
 * decides on a new random id, so a caller cannot choose an id that is always sampled.
 */
export function startHostSpan(key: string, parent: Context, metadata: Readonly<Record<string, unknown>>): HostSpan {
  const edge = metadata[TRACE_EDGE_METADATA_KEY] as Partial<TraceEdge> | null | undefined;
  const stub = remoteSpan(edge?.stub);
  const attributes = rpcAttributes(key);
  if (stub === undefined) return { span: startApiSpan(key, SpanKind.SERVER, parent, attributes), root: false };
  const planned = remoteSpan(edge?.root);
  if (planned === undefined) return { span: startApiSpan(key, SpanKind.SERVER, parent, attributes, { root: true, links: [{ context: stub }] }), root: true };
  // A local transport runs the host in the active span of its call: that caller is this process
  const active = trace.getSpanContext(context.active());
  const trusted = parent.getValue(TRUSTED_CALLER) === true || (active?.spanId === stub.spanId && active.isRemote !== true);
  const span = withPlannedIds(planned, () =>
    startApiSpan(key, SpanKind.SERVER, trusted ? parent : parent.setValue(UNTRUSTED_PLAN, planned.traceId), { ...attributes, [JUNCTION_ROLE]: "root" }, { root: true, links: [junctionLink(stub, "back")] }),
  );
  return { span, root: true };
}
