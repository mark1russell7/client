/**
 * The telemetry of llm.embed, with the capture of the SDK of `@mark1russell7/rigor-testkit/otel`. Each request to the
 * embeddings server gives a client span in the trace of the procedure call, with the names of the GenAI semantic
 * conventions. The trace header of the request names this span. Each request gives a point of the duration histogram,
 * and its tokens give a point of the token histogram. Each failure gives `error.type`, the ERROR status and a log
 * record in the span context. A seeded property holds that no text and no key goes into the telemetry.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, propagation, SpanKind, SpanStatusCode, trace, type Context, type TextMapPropagator, type TextMapSetter } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { realClock } from "polite-crawler/politeness";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { createLlmModule, type LlmEmbedModuleOptions } from "./module.js";
import { createEmbedPace } from "./procedures/llm/embed.js";
import { EMBED_ATTRIBUTES, EMBED_DURATION, EMBED_FAILURE_EVENT, EMBED_SCOPE, EMBED_TOKENS, embedErrorType } from "./embed-telemetry.js";

const KEY = "sk-embed-telemetry-key";
const MODEL = "nomic-embed-text-v1.5";

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`llm embed telemetry: ${name}`), numRuns: 30 });

const capture = captureTelemetry();

/** A propagator that writes the W3C `traceparent` of the context. A host registers its propagators with otel-ts. */
const traceparent: TextMapPropagator = {
  inject(from: Context, carrier: unknown, setter: TextMapSetter) {
    const span = trace.getSpanContext(from);
    if (span !== undefined) setter.set(carrier, "traceparent", `00-${span.traceId}-${span.spanId}-0${span.traceFlags}`);
  },
  extract: (from) => from,
  fields: () => ["traceparent"],
};

/** The record of one request of the fake fetch. */
interface Sent {
  headers: Record<string, string>;
  input: string[];
}

/** A fake fetch that gives each answer in turn: a status with an error body, or vectors of 4 numbers. */
function fakeServer(statuses: number[] = []) {
  const sent: Sent[] = [];
  const fetch = async (_url: string, init: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init.body)) as { input: string[] };
    sent.push({ headers: Object.fromEntries(new Headers(init.headers).entries()), input: body.input });
    const status = statuses.shift() ?? 200;
    // An error answer that holds the texts and the key: they must not go into the telemetry
    if (status !== 200) return Response.json({ error: { message: `refused ${body.input.join(" ")} with ${KEY}` } }, { status });
    const data = body.input.map((text, index) => ({ index, embedding: [text.length, 1, 2, 3] }));
    return Response.json({ data, model: MODEL, usage: { prompt_tokens: 5 * body.input.length, total_tokens: 5 * body.input.length } });
  };
  return { fetch, sent };
}

/** A client of the module with the fake fetch, and a call of llm.embed. */
function setup(fetch: ReturnType<typeof fakeServer>["fetch"], embed: LlmEmbedModuleOptions = {}) {
  const pace = createEmbedPace(realClock, { backoffBaseMs: 1, backoffCapMs: 2, failureStopMs: 50, blockedStopMs: 50 });
  const module = createLlmModule({ env: { EMBED_KEY: KEY }, fetch, backoff: { base: 1, cap: 2 }, embed: { model: MODEL, apiKeyEnv: "EMBED_KEY", pace, ...embed } });
  const client = new Client({ transport: new LocalTransport({ registry: createRegistry(module) }) });
  return (input: unknown) => client.call(pathToMethod(["llm", "embed"]), input);
}

const embedSpans = async (): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === EMBED_SCOPE);

/** The points of a histogram, with their counts and sums. */
async function histogram(name: string): Promise<Array<{ attributes: Record<string, unknown>; count: number; sum: number }>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const points: Array<{ attributes: Record<string, unknown>; count: number; sum: number }> = [];
  for (const scope of resourceMetrics.scopeMetrics) {
    for (const metric of scope.metrics) {
      if (metric.descriptor.name !== name) continue;
      for (const point of metric.dataPoints as readonly { attributes: Record<string, unknown>; value: { count: number; sum: number } }[]) {
        points.push({ attributes: point.attributes, count: point.value.count, sum: point.value.sum });
      }
    }
  }
  return points;
}

/** The text of each part of the telemetry that an exporter sends: of all scopes, and of the scope of this package. */
async function exported(): Promise<{ all: string; ours: string }> {
  const spans = await capture.spans();
  const records = await capture.logRecords();
  // One collection: with the delta temporality, a second collection gives no points
  const { resourceMetrics } = await capture.metricReader.collect();
  const text = (ours: (name: string) => boolean): string =>
    JSON.stringify({
      spans: spans.filter((span) => ours(span.instrumentationScope.name)).map((span) => ({ name: span.name, attributes: span.attributes, events: span.events, status: span.status })),
      records: records.filter((record) => ours(record.instrumentationScope.name)).map((record) => ({ body: record.body, attributes: record.attributes })),
      points: resourceMetrics.scopeMetrics.filter((metrics) => ours(metrics.scope.name)).flatMap((metrics) => metrics.metrics.map((metric) => metric.dataPoints)),
    });
  return { all: text(() => true), ours: text((name) => name === EMBED_SCOPE) };
}

let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(traceparent);
  unregister = capture.register();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  propagation.disable();
  context.disable();
});

afterEach(async () => {
  await capture.reset();
});

/** The attributes of each request of the fake server: the server of the default base URL. */
const common = {
  [EMBED_ATTRIBUTES.operation]: "embeddings",
  [EMBED_ATTRIBUTES.provider]: "openai",
  [EMBED_ATTRIBUTES.requestModel]: MODEL,
  [EMBED_ATTRIBUTES.serverAddress]: "127.0.0.1",
  [EMBED_ATTRIBUTES.serverPort]: 8080,
};

describe("the span of an embeddings request", () => {
  it("is a client span in the trace of the procedure call, one for each batch, and the trace header names it", async () => {
    const server = fakeServer();
    await setup(server.fetch)({ texts: ["a", "bb", "ccc"], batchSize: 2 });

    const spans = await capture.spans();
    const procedure = spans.find((span) => span.name === "llm.embed" && span.instrumentationScope.name !== EMBED_SCOPE);
    const requests = await embedSpans();
    expect(procedure).toBeDefined();
    expect(requests.map((span) => span.name)).toEqual([`embeddings ${MODEL}`, `embeddings ${MODEL}`]);
    // The procedure span is an ancestor of each request span
    const byId = new Map(spans.map((span) => [span.spanContext().spanId, span]));
    for (const [index, span] of requests.entries()) {
      expect(span.kind).toBe(SpanKind.CLIENT);
      expect(span.spanContext().traceId).toBe(procedure!.spanContext().traceId);
      const chain: string[] = [];
      for (let parent = span.parentSpanContext?.spanId; parent !== undefined && byId.has(parent); parent = byId.get(parent)!.parentSpanContext?.spanId) {
        chain.push(byId.get(parent)!.name);
      }
      expect(chain).toContain("llm.embed");
      expect(server.sent[index]?.headers["traceparent"]).toBe(`00-${span.spanContext().traceId}-${span.spanContext().spanId}-01`);
    }
    expect(requests[0]?.attributes).toEqual({
      ...common,
      [EMBED_ATTRIBUTES.encodingFormats]: ["float"],
      [EMBED_ATTRIBUTES.role]: "document",
      [EMBED_ATTRIBUTES.inputs]: 2,
      [EMBED_ATTRIBUTES.responseModel]: MODEL,
      [EMBED_ATTRIBUTES.dimensionCount]: 4,
      [EMBED_ATTRIBUTES.inputTokens]: 10,
    });
    expect(requests[1]?.attributes[EMBED_ATTRIBUTES.inputs]).toBe(1);
    expect(requests.map((span) => span.status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.UNSET]);
  });

  it("gives a failed request error.type, the ERROR status and a log record in the context of its span", async () => {
    await expect(setup(fakeServer([400]).fetch)({ texts: ["a"] })).rejects.toMatchObject({ code: "API_ERROR" });
    const [span] = await embedSpans();
    expect(span?.attributes[EMBED_ATTRIBUTES.errorType]).toBe("400");
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === EMBED_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]?.eventName).toBe(EMBED_FAILURE_EVENT);
    expect(records[0]?.severityText).toBe("ERROR");
    expect(records[0]?.body).toBe(`embeddings ${MODEL} failed: 400`);
    expect(records[0]?.attributes).toMatchObject({ ...common, [EMBED_ATTRIBUTES.errorType]: "400", "procedure.llm.error.code": "API_ERROR", "procedure.llm.error.retryable": false });
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });

  it("gives one span for each try: a failed try, then the try that succeeds", async () => {
    await setup(fakeServer([503]).fetch)({ texts: ["a"] });
    const spans = await embedSpans();
    expect(spans.map((span) => span.attributes[EMBED_ATTRIBUTES.errorType])).toEqual(["503", undefined]);
    expect(spans.map((span) => span.status.code)).toEqual([SpanStatusCode.ERROR, SpanStatusCode.UNSET]);
  });
});

describe("the metrics of the embeddings requests", () => {
  it("count the requests and the errors in the duration histogram, and the tokens of the input in the token histogram", async () => {
    await setup(fakeServer([503]).fetch)({ texts: ["a", "b", "c"], batchSize: 2 });
    const durations = await histogram(EMBED_DURATION);
    const ok = durations.find((point) => point.attributes[EMBED_ATTRIBUTES.errorType] === undefined);
    const failed = durations.find((point) => point.attributes[EMBED_ATTRIBUTES.errorType] === "503");
    expect(ok?.attributes).toEqual({ ...common, [EMBED_ATTRIBUTES.responseModel]: MODEL });
    expect(ok?.count).toBe(2);
    expect(failed?.attributes).toEqual({ ...common, [EMBED_ATTRIBUTES.errorType]: "503" });
    expect(failed?.count).toBe(1);
  });

  it("put the tokens of the input in the token histogram with the token type", async () => {
    await setup(fakeServer().fetch)({ texts: ["a", "b", "c"], batchSize: 2 });
    const tokens = await histogram(EMBED_TOKENS);
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.attributes).toEqual({ ...common, [EMBED_ATTRIBUTES.responseModel]: MODEL, [EMBED_ATTRIBUTES.tokenType]: "input" });
    expect(tokens[0]?.count).toBe(2);
    expect(tokens[0]?.sum).toBe(15);
  });
});

describe("the error type of a failure", () => {
  it("gives the name of an error with no code, and _OTHER for a value that is not an error", () => {
    expect(embedErrorType(new TypeError("fetch failed"))).toBe("TypeError");
    expect(embedErrorType("a thrown text")).toBe("_OTHER");
    expect(embedErrorType(null)).toBe("_OTHER");
  });
});

describe("the content of the telemetry", () => {
  // The procedure span of the client keeps the message of an error, and the message of the server can quote a text.
  // Thus the texts are absent from the telemetry of this package, and the key is absent from all the telemetry.
  it("holds no text and no key, also when the error answer of the server holds them", async () => {
    const text = fc.stringMatching(/^[a-z]{12,20}$/);
    await fc.assert(
      fc.asyncProperty(fc.array(text, { minLength: 1, maxLength: 4 }), fc.boolean(), async (texts, fails) => {
        await capture.reset();
        await setup(fakeServer(fails ? [400] : []).fetch)({ texts, batchSize: 2 }).catch(() => undefined);
        const { all, ours } = await exported();
        expect(ours).toContain(MODEL);
        for (const value of texts) expect(ours).not.toContain(value);
        expect(all).not.toContain(KEY);
      }),
      params("no texts")
    );
  });
});
