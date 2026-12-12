/**
 * The W3C fallback of the propagation (`w3c-fallback.ts`): the trace context and the baggage of a
 * call when no registered propagator reads or writes the field.
 *
 * - The codecs give the same results as the W3C propagators of `@opentelemetry/core`. Property
 *   tests compare the two, with seeds from rigor-generators.
 * - With an SDK and no registered propagator, `injectContext`, `remoteParent` and `callerContext`
 *   use the fallback. A registered propagator that reads the field keeps its decision.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { baggageEntryMetadataFromString, context, createTraceState, defaultTextMapGetter, defaultTextMapSetter, propagation, ROOT_CONTEXT, trace, TraceFlags, type BaggageEntry, type Context, type TextMapPropagator } from "@opentelemetry/api";
import { W3CBaggagePropagator, W3CTraceContextPropagator } from "@opentelemetry/core";
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider } from "@opentelemetry/sdk-trace";
import { seedOf } from "@mark1russell7/rigor-generators";
import { asInternalCall, callerContext, injectContext, remoteParent } from "./otel.js";
import { decodeW3cBaggage, encodeW3cBaggage, extractW3cTraceContext, injectW3cTraceContext, TRACESTATE_LONG_MEMBER, TRACESTATE_MAX_LENGTH, TRACESTATE_MAX_MEMBERS, tracestateMembers, W3C_FIELDS } from "./w3c-fallback.js";

const core = { baggage: new W3CBaggagePropagator(), traceContext: new W3CTraceContextPropagator() };

/** The entries of a baggage as plain data, sorted by key */
const entriesOf = (entries: readonly (readonly [string, BaggageEntry])[] | undefined): Array<[string, string, string | undefined]> =>
  (entries ?? []).map(([key, entry]): [string, string, string | undefined] => [key, entry.value, entry.metadata?.toString()]).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

/** A baggage entry: any text, with metadata or not */
const entryArbitrary = fc.record({
  value: fc.string({ unit: "grapheme", maxLength: 40 }),
  metadata: fc.option(fc.constantFrom("p", "p=1", "a;b=c"), { nil: undefined }),
});

/** The members of a baggage value, with the separators, the escapes and the spaces that a parser must handle */
const headerArbitrary = fc
  .array(fc.oneof(fc.constantFrom(",", ";", "=", " ", "%", "%20", "%E2%82%AC", "%ZZ", "k", "v", "key", "value", "prop"), fc.string({ maxLength: 6 })), { maxLength: 40 })
  .map((parts) => parts.join(""));

describe("the W3C codecs of the fallback, against the propagators of @opentelemetry/core", () => {
  it("encodes each baggage as the W3C baggage propagator does", () => {
    fc.assert(
      fc.property(fc.dictionary(fc.string({ unit: "grapheme", minLength: 1, maxLength: 20 }), entryArbitrary, { maxKeys: 12 }), (record) => {
        const entries: Record<string, BaggageEntry> = {};
        for (const [key, { value, metadata }] of Object.entries(record)) entries[key] = metadata === undefined ? { value } : { value, metadata: baggageEntryMetadataFromString(metadata) };
        const baggage = propagation.createBaggage(entries);
        const carrier: Record<string, string> = {};
        core.baggage.inject(propagation.setBaggage(ROOT_CONTEXT, baggage), carrier, defaultTextMapSetter);
        expect(encodeW3cBaggage(baggage)).toBe(carrier["baggage"]);
      }),
      { seed: seedOf("w3c-fallback encode baggage"), numRuns: 300 },
    );
  });

  it("decodes each baggage value as the W3C baggage propagator does, also a value that is not valid", () => {
    fc.assert(
      fc.property(headerArbitrary, (header) => {
        const expected = propagation.getBaggage(core.baggage.extract(ROOT_CONTEXT, { baggage: header }, defaultTextMapGetter));
        expect(entriesOf(decodeW3cBaggage(header)?.getAllEntries())).toEqual(entriesOf(expected?.getAllEntries()));
      }),
      { seed: seedOf("w3c-fallback decode baggage"), numRuns: 500 },
    );
  });

  it("keeps the limits of the W3C baggage propagator: 180 entries, 4096 characters an entry and 8192 characters a value", () => {
    const many = Array.from({ length: 200 }, (_, index) => `k${index}=v`).join(",");
    expect(decodeW3cBaggage(many)?.getAllEntries()).toHaveLength(180);
    const long = `big=${"x".repeat(4100)},small=1`;
    expect(entriesOf(decodeW3cBaggage(long)?.getAllEntries())).toEqual([["small", "1", undefined]]);
    const wide = Array.from({ length: 3 }, (_, index) => `k${index}=${"y".repeat(3000)}`).join(",");
    expect(decodeW3cBaggage(wide)?.getAllEntries()).toHaveLength(2);
    expect(decodeW3cBaggage("")).toBeUndefined();
    expect(decodeW3cBaggage("=v,k=,;p")).toBeUndefined();
  });

  it("reads and writes each valid trace context as the W3C trace context propagator does", () => {
    // An id of only zeros is not valid. The API refuses it, and the propagator of core does not check it: the last test holds it.
    const hex = (length: number) => fc.string({ unit: fc.constantFrom(..."0123456789abcdef"), minLength: length, maxLength: length }).filter((id) => /[^0]/.test(id));
    // One member for each key: with a duplicate key, the propagator of core keeps the rightmost member. The W3C rule keeps the leftmost member (the next test).
    const members = fc.uniqueArray(fc.tuple(fc.constantFrom("a", "vendor", "x@y", "k1"), fc.constantFrom("1", "opaque", "v=", "w")), { maxLength: 4, selector: ([key]) => key });
    fc.assert(
      fc.property(hex(32), hex(16), fc.constantFrom("00", "01", "03"), fc.option(members.map((list) => list.map(([key, value]) => `${key}=${value}`).join(",")), { nil: undefined }), (traceId, spanId, flags, tracestate) => {
        const traceparent = `00-${traceId}-${spanId}-${flags}`;
        const carrier: Record<string, string> = tracestate === undefined ? { traceparent } : { traceparent, tracestate };
        const expected = trace.getSpanContext(core.traceContext.extract(ROOT_CONTEXT, carrier, defaultTextMapGetter));
        const actual = trace.getSpanContext(extractW3cTraceContext(ROOT_CONTEXT, traceparent, tracestate));
        // The fallback keeps the sampled flag only: an SDK gives each child the flags of its own sampler
        const view = (span: typeof actual) =>
          span === undefined ? undefined : { traceId: span.traceId, spanId: span.spanId, sampled: span.traceFlags & TraceFlags.SAMPLED, isRemote: span.isRemote, state: span.traceState?.serialize() || undefined };
        expect(view(actual)).toEqual(view(expected));
        if (actual === undefined) return;
        const ours: Record<string, unknown> = {};
        const theirs: Record<string, string> = {};
        injectW3cTraceContext(trace.setSpanContext(ROOT_CONTEXT, actual), ours);
        core.traceContext.inject(trace.setSpanContext(ROOT_CONTEXT, { ...actual, traceFlags: actual.traceFlags & TraceFlags.SAMPLED }), theirs, defaultTextMapSetter);
        expect(ours).toEqual(theirs);
      }),
      { seed: seedOf("w3c-fallback trace context"), numRuns: 300 },
    );
  });

  it("keeps the W3C rules of tracestate: valid members, the leftmost member of a key, and whole members cut to 32 and 512 characters", () => {
    // The oracle of a valid member is the parser of the API: it keeps one valid member as it is
    const isValid = (member: string) => createTraceState(member).serialize() === member;
    const key = fc.oneof(fc.constantFrom("a", "b", "vendor", "x@y", "k1", "Bad", "@x"), fc.integer({ min: 0, max: 40 }).map((index) => `k${index}`));
    const value = fc.oneof(fc.constantFrom("1", "w", "v=", "a,b", "", " sp", "sp "), fc.integer({ min: 100, max: 256 }).map((length) => "x".repeat(length)));
    const part = fc.oneof({ weight: 6, arbitrary: fc.tuple(key, value).map(([k, v]) => `${k}=${v}`) }, { weight: 1, arbitrary: fc.constantFrom("", " ", "junk", "=v", " a=1 ") });
    fc.assert(
      fc.property(fc.array(part, { maxLength: 45 }), (parts) => {
        const tracestate = parts.join(",");
        const kept = tracestateMembers(tracestate);
        // The valid members of the input, with the leftmost member of each key
        const keys = new Set<string>();
        const valid = tracestate.split(",").map((p) => p.trim()).filter((member) => {
          const k = member.slice(0, member.indexOf("="));
          if (!member.includes("=") || !isValid(member) || keys.has(k)) return false;
          keys.add(k);
          return true;
        });
        // The kept members are valid members in their order, within the limits
        let at = 0;
        for (const member of kept) {
          at = valid.indexOf(member, at);
          expect(at).toBeGreaterThanOrEqual(0);
          at += 1;
        }
        expect(kept.length).toBeLessThanOrEqual(TRACESTATE_MAX_MEMBERS);
        expect(kept.join(",").length).toBeLessThanOrEqual(TRACESTATE_MAX_LENGTH);
        // A list in the limits stays whole. Else the long members go first, then the members at the end.
        if (valid.length <= TRACESTATE_MAX_MEMBERS && valid.join(",").length <= TRACESTATE_MAX_LENGTH) expect(kept).toEqual(valid);
        const short = (members: string[]) => members.filter((member) => member.length <= TRACESTATE_LONG_MEMBER);
        if (short(kept).length < short(valid).length) expect(kept.filter((member) => member.length > TRACESTATE_LONG_MEMBER)).toEqual([]);
        expect(short(valid).slice(0, short(kept).length)).toEqual(short(kept));
        // The trace state of the span is these members, in their order
        const state = trace.getSpanContext(extractW3cTraceContext(ROOT_CONTEXT, `00-${"ab".repeat(16)}-${"cd".repeat(8)}-01`, tracestate))?.traceState?.serialize();
        expect(state ?? "").toBe(kept.join(","));
      }),
      { seed: seedOf("w3c-fallback tracestate rules"), numRuns: 400 },
    );
  });

  it("keeps the leftmost member of a duplicate key: the case that the property against core found", () => {
    // The propagator of core 3.1.1 gives "x@y=w" for this value. The leftmost entry is the newest (W3C Trace Context, sections 3.3.1.4 and 3.5).
    const state = (tracestate: string) => trace.getSpanContext(extractW3cTraceContext(ROOT_CONTEXT, `00-${"0".repeat(31)}b-${"0".repeat(15)}7-00`, tracestate))?.traceState?.serialize();
    expect(state("x@y=1,x@y=w")).toBe("x@y=1");
    // 40 members: the first 32 stay, in their order. The parser of the API alone reverses them.
    const forty = Array.from({ length: 40 }, (_, index) => `k${index}=v`);
    expect(state(forty.join(","))).toBe(forty.slice(0, 32).join(","));
    // Over 512 characters: the long member at the end goes first, not the short member at the end
    const long = (name: string) => `${name}=${"x".repeat(250)}`;
    expect(state(["a=1", long("l1"), "b=1", long("l2"), "c=1"].join(","))).toBe(["a=1", long("l1"), "b=1", "c=1"].join(","));
  });

  it("refuses a traceparent that is not valid, and writes nothing for a context with no span", () => {
    for (const bad of ["", "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331", `00-${"0".repeat(32)}-b7ad6b7169203331-01`, `00-0af7651916cd43dd8448eb211c80319c-${"0".repeat(16)}-01`, "zz-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01"]) {
      expect(extractW3cTraceContext(ROOT_CONTEXT, bad)).toBe(ROOT_CONTEXT);
    }
    const carrier: Record<string, unknown> = {};
    injectW3cTraceContext(ROOT_CONTEXT, carrier);
    expect(carrier).toEqual({});
  });
});

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const SPAN_ID = "00f067aa0ba902b7";
const TRACEPARENT = `00-${TRACE_ID}-${SPAN_ID}-01`;

describe("the context of a call with an SDK and no registered propagator", () => {
  const exporter = new InMemorySpanExporter();

  beforeEach(() => {
    trace.setGlobalTracerProvider(new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] }));
  });

  afterEach(() => {
    trace.disable();
    propagation.disable();
    exporter.reset();
  });

  it("has no registered propagator: the fields of the no-op propagator are empty", () => {
    expect(propagation.fields()).toEqual([]);
  });

  it("remoteParent gives the remote span of the traceparent, with its tracestate", () => {
    const parent = trace.getSpanContext(remoteParent({ traceparent: TRACEPARENT, tracestate: "vendor=opaque" }, ROOT_CONTEXT));
    expect(parent).toMatchObject({ traceId: TRACE_ID, spanId: SPAN_ID, traceFlags: TraceFlags.SAMPLED, isRemote: true });
    expect(parent?.traceState?.serialize()).toBe("vendor=opaque");
    // A traceparent that is not valid gives the context of the caller
    expect(remoteParent({ traceparent: "00-bad" }, ROOT_CONTEXT)).toBe(ROOT_CONTEXT);
    expect(remoteParent({}, ROOT_CONTEXT)).toBe(ROOT_CONTEXT);
  });

  it("injectContext writes the trace context of the span, and the baggage only on an internal call (D3)", () => {
    const span = trace.getTracer("test").startSpan("call", {}, remoteParent({ traceparent: TRACEPARENT, tracestate: "vendor=opaque" }, ROOT_CONTEXT));
    const from = propagation.setBaggage(trace.setSpan(ROOT_CONTEXT, span), propagation.createBaggage({ "request.id": { value: "r 1" } }));
    const external: Record<string, unknown> = { traceparent: "00-11111111111111111111111111111111-2222222222222222-01" };
    injectContext(from, external);
    // The trace context of the span replaces the trace context of the caller
    expect(external).toEqual({ traceparent: `00-${TRACE_ID}-${span.spanContext().spanId}-01`, tracestate: "vendor=opaque" });
    const internal: Record<string, unknown> = {};
    injectContext(asInternalCall(from), internal);
    expect(internal["baggage"]).toBe("request.id=r%201");
    span.end();
  });

  it("callerContext takes the baggage of a trusted caller only", () => {
    const metadata = { traceparent: TRACEPARENT, baggage: "request.id=r%201,enduser.id=u" };
    const trusted = callerContext(metadata, true, ROOT_CONTEXT);
    expect(trace.getSpanContext(trusted)?.spanId).toBe(SPAN_ID);
    expect(entriesOf(propagation.getBaggage(trusted)?.getAllEntries())).toEqual([["enduser.id", "u", undefined], ["request.id", "r 1", undefined]]);
    expect(propagation.getBaggage(callerContext(metadata, false, ROOT_CONTEXT))).toBeUndefined();
  });

  it("keeps the decision of a registered propagator that reads the field: no fallback", () => {
    // A propagator that reads the W3C fields and refuses each value, for example at a trust boundary
    const refusing: TextMapPropagator = { inject: () => undefined, extract: (from: Context) => from, fields: () => [W3C_FIELDS.traceparent, W3C_FIELDS.tracestate, W3C_FIELDS.baggage] };
    propagation.setGlobalPropagator(refusing);
    expect(remoteParent({ traceparent: TRACEPARENT }, ROOT_CONTEXT)).toBe(ROOT_CONTEXT);
    expect(propagation.getBaggage(callerContext({ baggage: "request.id=r1" }, true, ROOT_CONTEXT))).toBeUndefined();
    const span = trace.getTracer("test").startSpan("call");
    const carrier: Record<string, unknown> = {};
    injectContext(asInternalCall(trace.setSpan(context.active(), span)), carrier);
    expect(carrier).toEqual({});
    span.end();
  });
});
