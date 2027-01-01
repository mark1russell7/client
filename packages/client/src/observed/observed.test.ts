/**
 * The tests of the shared telemetry wrapper of the packages of procedures: the span, the duration point and the log
 * record of a call, with the options that the packages `apps`, `pages` and `workflow` give.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createDurationHistograms, createProcedureTelemetry, errorTypeOf, OBSERVED_ATTRIBUTES, OBSERVED_DURATION_BUCKETS, OTHER_ERROR_TYPE, withinBudget } from "./index.js";

const SECRET = "secret-value-7f3a";

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** The telemetry of a package with an outcome, as `workflow` makes it. */
const withOutcome = createProcedureTelemetry<"ok" | "problems">({
  scope: "@test/with-outcome",
  durationMetric: "test.with.duration",
  durationDescription: "The duration of a test call.",
  histograms: { "test.with.other": "The duration of another part." },
  buckets: OBSERVED_DURATION_BUCKETS,
  failureEvent: "test.with.failure",
  failureBody: (method, type) => `The procedure ${method} failed: ${type}`,
  outcomeAttribute: "test.outcome",
});

/** The telemetry of a package with no outcome and with common attributes, as `apps` makes it. */
const plain = createProcedureTelemetry({
  scope: "@test/plain",
  durationMetric: "test.plain.duration",
  durationDescription: "The duration of a test call.",
  failureEvent: "test.plain.failure",
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
  errorType: (error) => (error instanceof RangeError ? "RANGE" : errorTypeOf(error)),
  failureAttributes: (point) => ({ [OBSERVED_ATTRIBUTES.errorType]: point[OBSERVED_ATTRIBUTES.errorType] }),
});

const keyOf = (attributes: Record<string, unknown>): string => JSON.stringify(attributes, Object.keys(attributes).sort());

/** The count of the points of a histogram for each set of attributes. */
async function counts(name: string): Promise<Map<string, number>> {
  const points = (await capture.metricPoints()).filter((point) => point.name === name);
  return new Map(points.map((point) => [keyOf(point.attributes), (point.value as { count: number }).count]));
}

describe("errorTypeOf", () => {
  it("gives the text code, else the class name, else _OTHER", () => {
    expect(errorTypeOf(Object.assign(new Error("a"), { code: "NO_CATALOG" }))).toBe("NO_CATALOG");
    expect(errorTypeOf(new RangeError("a"))).toBe("RangeError");
    expect(errorTypeOf("text")).toBe(OTHER_ERROR_TYPE);
    expect(errorTypeOf(null)).toBe(OTHER_ERROR_TYPE);
    expect(errorTypeOf(undefined)).toBe(OTHER_ERROR_TYPE);
    expect(errorTypeOf(Object.assign(new Error("a"), { code: "" }))).toBe("Error");
  });

  it("gives a non-empty text for each thrown value, and never throws", () => {
    fc.assert(
      fc.property(fc.anything(), (thrown) => {
        const type = errorTypeOf(thrown);
        expect(typeof type).toBe("string");
        expect(type).not.toBe("");
      }),
    );
  });
});

describe("the wrapper of a call", () => {
  it("gives an INTERNAL span, a duration point with the outcome and the value of the handler", async () => {
    const value = await withOutcome.observed(
      "test.add",
      () => 41 + 1,
      (result) => ({ outcome: "ok", spanAttributes: { "test.sum": result } }),
    );
    expect(value).toBe(42);
    const [span] = await capture.spans();
    expect(span?.name).toBe("test.add");
    expect(span?.kind).toBe(SpanKind.INTERNAL);
    expect(span?.instrumentationScope.name).toBe("@test/with-outcome");
    expect(span?.attributes).toEqual({ [OBSERVED_ATTRIBUTES.method]: "test.add", "test.outcome": "ok", "test.sum": 42 });
    expect(span?.status.code).not.toBe(SpanStatusCode.ERROR);
    expect((await counts("test.with.duration")).get(keyOf({ [OBSERVED_ATTRIBUTES.method]: "test.add", "test.outcome": "ok" }))).toBe(1);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives the outcome ok when the call has no report, and the report outcome when it has one", async () => {
    await withOutcome.observed("test.a", () => 1);
    await withOutcome.observed("test.b", () => 1, () => ({ outcome: "problems" }));
    const spans = await capture.spans();
    expect(spans.map((span) => [span.name, span.attributes["test.outcome"]])).toEqual([
      ["test.a", "ok"],
      ["test.b", "problems"],
    ]);
  });

  it("counts each call, so the count gives the rate", async () => {
    for (let i = 0; i < 3; i++) await withOutcome.observed("test.rate", () => i);
    expect((await counts("test.with.duration")).get(keyOf({ [OBSERVED_ATTRIBUTES.method]: "test.rate", "test.outcome": "ok" }))).toBe(3);
  });

  it("awaits an async handler, and lets it add attributes to its span", async () => {
    const value = await withOutcome.observed("test.async", async (note) => {
      await Promise.resolve();
      note({ "test.rows": 3 });
      return "done";
    });
    expect(value).toBe("done");
    const [span] = await capture.spans();
    expect(span?.attributes["test.rows"]).toBe(3);
  });

  it("makes the span of the call the parent of the spans inside it", async () => {
    await withOutcome.observed("test.parent", async () => {
      trace.getTracer("inner").startActiveSpan("inner", (inner) => inner.end());
    });
    const spans = await capture.spans();
    const parent = spans.find((span) => span.name === "test.parent");
    const inner = spans.find((span) => span.name === "inner");
    expect(inner?.parentSpanContext?.spanId).toBe(parent?.spanContext().spanId);
  });

  it("gives a failure the status ERROR, error.type, one log record in the trace and a point, and throws the same error", async () => {
    const thrown = Object.assign(new Error(SECRET), { code: "NO_CATALOG" });
    await expect(
      withOutcome.observed("test.fail", () => {
        throw thrown;
      }),
    ).rejects.toBe(thrown);
    const [span] = await capture.spans();
    const attributes = { [OBSERVED_ATTRIBUTES.method]: "test.fail", [OBSERVED_ATTRIBUTES.errorType]: "NO_CATALOG", "test.outcome": "error" };
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR, message: "NO_CATALOG" });
    expect(span?.attributes).toEqual(attributes);
    expect(span?.events.map((event) => [event.name, event.attributes])).toEqual([["exception", { "exception.type": "NO_CATALOG" }]]);
    const records = await capture.logRecords();
    expect(records).toHaveLength(1);
    expect(records[0]?.eventName).toBe("test.with.failure");
    expect(records[0]?.body).toBe("The procedure test.fail failed: NO_CATALOG");
    expect(records[0]?.attributes).toEqual(attributes);
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
    expect((await counts("test.with.duration")).get(keyOf(attributes))).toBe(1);
  });

  it("puts no message of an error into a span, a point or a log record, for any thrown value", async () => {
    await fc.assert(
      fc.asyncProperty(fc.oneof(fc.string({ minLength: 4 }).map((text) => new TypeError(`${SECRET}${text}`)), fc.constant(SECRET)), async (thrown) => {
        await expect(
          withOutcome.observed("test.private", () => {
            throw thrown;
          }),
        ).rejects.toBe(thrown);
        const text = JSON.stringify({
          spans: (await capture.spans()).map((span) => ({ attributes: span.attributes, events: span.events, status: span.status })),
          records: (await capture.logRecords()).map((record) => ({ body: record.body, attributes: record.attributes })),
          points: await capture.metricPoints(),
        });
        expect(text).not.toContain(SECRET);
        await capture.reset();
      }),
      { numRuns: 25 },
    );
  });

  it("gives a span of an error from a failed report, and the error goes to the caller", async () => {
    await expect(
      withOutcome.observed(
        "test.report",
        () => 1,
        () => {
          throw new RangeError("bad report");
        },
      ),
    ).rejects.toThrow("bad report");
    const [span] = await capture.spans();
    expect(span?.attributes["test.outcome"]).toBe("error");
    expect(span?.attributes[OBSERVED_ATTRIBUTES.errorType]).toBe("RangeError");
  });

  it("sets no outcome when the options name none, and puts the common attributes on the span and the point", async () => {
    await plain.observed("plain.ok", () => 1);
    const [span] = await capture.spans();
    expect(span?.attributes).toEqual({ "rpc.system.name": "procedures", [OBSERVED_ATTRIBUTES.method]: "plain.ok" });
    expect((await counts("test.plain.duration")).get(keyOf({ "rpc.system.name": "procedures", [OBSERVED_ATTRIBUTES.method]: "plain.ok" }))).toBe(1);
  });

  it("uses the error type function and the failure attributes of the options", async () => {
    await expect(
      plain.observed("plain.fail", () => {
        throw new RangeError(SECRET);
      }),
    ).rejects.toBeInstanceOf(RangeError);
    const [record] = await capture.logRecords();
    expect(record?.attributes).toEqual({ [OBSERVED_ATTRIBUTES.errorType]: "RANGE" });
    expect(record?.body).toBe("plain.fail failed: RANGE");
    expect(plain.errorTypeOf(new RangeError("a"))).toBe("RANGE");
    expect((await counts("test.plain.duration")).get(keyOf({ "rpc.system.name": "procedures", [OBSERVED_ATTRIBUTES.method]: "plain.fail", [OBSERVED_ATTRIBUTES.errorType]: "RANGE" }))).toBe(1);
  });
});

describe("the parts for a child span", () => {
  it("records a duration in a named histogram of the package", async () => {
    const started = withOutcome.startedAt();
    withOutcome.recordDuration("test.with.other", started, { part: "a" });
    expect((await counts("test.with.other")).get(keyOf({ part: "a" }))).toBe(1);
  });

  it("gives a log record of severity ERROR in the active context", async () => {
    await withOutcome.observed("test.record", () => {
      withOutcome.failureRecord("part failed", { part: "a" });
    });
    const [record] = await capture.logRecords();
    const [span] = await capture.spans();
    expect([record?.eventName, record?.body, record?.attributes]).toEqual(["test.with.failure", "part failed", { part: "a" }]);
    expect(record?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });
});

describe("the wrapper of a part of a call", () => {
  /** The telemetry of a package that observes the calls of its store. */
  const parts = createProcedureTelemetry<"ok">({
    scope: "@test/parts",
    durationMetric: "test.parts.duration",
    durationDescription: "The duration of a test call.",
    histograms: { "test.parts.store": "The duration of a call of the store." },
    failureEvent: "test.parts.failure",
    failureBody: (method, type) => `${method} failed: ${type}`,
    outcomeAttribute: "test.outcome",
  });
  const read = { name: "test.store", attributes: { "test.operation": "read" }, words: "A call of the store failed", histogram: "test.parts.store" };

  it("gives a child span and one point with the outcome", async () => {
    expect(await parts.observed("test.call", () => parts.observedPart(read, async (span) => (span.setAttribute("test.cache", "hit"), 7)))).toBe(7);
    const [part, call] = await capture.spans();
    expect(part).toMatchObject({ name: "test.store", kind: SpanKind.INTERNAL, attributes: { "test.operation": "read", "test.cache": "hit", "test.outcome": "ok" } });
    expect(part?.parentSpanContext?.spanId).toBe(call?.spanContext().spanId);
    expect([...(await counts("test.parts.store"))]).toEqual([[keyOf({ "test.operation": "read", "test.outcome": "ok" }), 1]]);
    expect(await capture.logRecords()).toEqual([]);
  });

  it("gives the status, one point and one log record with the type of a failure, and no message", async () => {
    const failure = Object.assign(new Error(SECRET), { code: "EPIPE" });
    await expect(parts.observedPart(read, () => Promise.reject(failure))).rejects.toBe(failure);
    const [part] = await capture.spans();
    expect(part?.status).toEqual({ code: SpanStatusCode.ERROR, message: "EPIPE" });
    expect(part?.attributes).toEqual({ "test.operation": "read", "test.outcome": "error", "error.type": "EPIPE" });
    expect([...(await counts("test.parts.store"))]).toEqual([[keyOf(part!.attributes), 1]]);
    const [record, ...rest] = await capture.logRecords();
    expect(rest).toEqual([]);
    expect(record).toMatchObject({ eventName: "test.parts.failure", body: "A call of the store failed: EPIPE", attributes: { "test.operation": "read", "error.type": "EPIPE" } });
    expect(record?.spanContext?.spanId).toBe(part?.spanContext().spanId);
    expect(JSON.stringify([part?.events, part?.status, record?.body, record?.attributes])).not.toContain(SECRET);
  });

  it("sets no outcome for a package with none, and records no point for a part with no histogram", async () => {
    await plain.observedPart({ name: "test.part", words: "A part failed" }, async () => undefined);
    expect((await capture.spans())[0]?.attributes).toEqual({});
    await expect(plain.observedPart({ name: "test.part", words: "A part failed" }, async () => Promise.reject(new RangeError("a")))).rejects.toThrow(RangeError);
    expect((await capture.spans())[1]?.attributes).toEqual({ "error.type": "RANGE" });
  });
});

describe("withinBudget", () => {
  /** A clock whose timers run only when the test runs them. */
  const fakeClock = () => {
    const timers = new Set<() => void>();
    return { timers, after: (_ms: number, run: () => void) => (timers.add(run), () => void timers.delete(run)) };
  };
  const late = (): Error => new RangeError("late");

  it("gives the value of a run in its budget, and stops the timer", async () => {
    const clock = fakeClock();
    expect(await withinBudget(() => 3, 10, late, clock)).toBe(3);
    expect(clock.timers.size).toBe(0);
  });

  it("gives the error of the run, also of a run that throws before it gives a promise", async () => {
    const clock = fakeClock();
    const failure = new Error("a");
    await expect(withinBudget(() => { throw failure; }, 10, late, clock)).rejects.toBe(failure);
    expect(clock.timers.size).toBe(0);
  });

  it("gives the error of the caller after the budget, and drops the late answer", async () => {
    const clock = fakeClock();
    let answer: (value: number) => void = () => undefined;
    const run = withinBudget(() => new Promise<number>((resolve) => (answer = resolve)), 10, late, clock);
    for (const timer of clock.timers) timer();
    await expect(run).rejects.toThrow("late");
    answer(1);
    await expect(run).rejects.toThrow("late");
  });

  it("aborts the signal of the run after the budget, with the error of the caller, and not before", async () => {
    const clock = fakeClock();
    let seen: AbortSignal | undefined;
    const run = withinBudget((signal) => ((seen = signal), new Promise(() => undefined)), 10, late, clock);
    await Promise.resolve();
    expect(seen?.aborted).toBe(false);
    for (const timer of clock.timers) timer();
    await expect(run).rejects.toThrow("late");
    expect(seen?.reason).toEqual(late());
  });

  it("aborts the signal of the run at the abort of the caller", async () => {
    const outer = new AbortController();
    let seen: AbortSignal | undefined;
    await withinBudget((signal) => void (seen = signal), 10, late, fakeClock(), outer.signal);
    expect(seen?.aborted).toBe(false);
    outer.abort("stop");
    expect(seen?.reason).toBe("stop");
  });

  it("uses the timer of the platform by default", async () => {
    await expect(withinBudget(() => new Promise(() => undefined), 5, late)).rejects.toThrow("late");
    expect(await withinBudget(async () => "now", 5_000, late)).toBe("now");
  });
});

describe("createDurationHistograms", () => {
  it("gives one histogram for each name, and the points go to the provider of now", async () => {
    const histogramOf = createDurationHistograms({ scope: "@test/histograms", buckets: [1, 2] });
    expect(histogramOf("test.one")).toBe(histogramOf("test.one"));
    histogramOf("test.one").record(1.5, { part: "a" });
    histogramOf("test.two").record(0.5);
    const points = (await capture.metricPoints()).filter((point) => ["test.one", "test.two"].includes(point.name));
    expect(points.map((point) => point.name).sort()).toEqual(["test.one", "test.two"]);
  });
});
