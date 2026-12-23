/**
 * The telemetry of llm.embed, with the capture of the SDK. Each request gives a client span below the span of the call, and the trace
 * header of the request names this span. Each request gives a point of the HTTP duration histogram, and its tokens give a point of the
 * token histogram. Each failure gives `error.type`, the ERROR status and a log record in the span context. A seeded property
 * holds that no text and no key goes into the telemetry of the package.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context, propagation, SpanKind, SpanStatusCode, trace, type Context, type TextMapPropagator, type TextMapSetter } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, LocalTransport, pathToMethod } from "@procedures/client";
import { EMBED_FAILURE_EVENT, serverAttributes } from "./embed-telemetry.js";
import { DURATION_BUCKETS, HTTP_DURATION_METRIC, LOCAL_SCOPE, OPERATION_DURATION_METRIC, TOKEN_USAGE_METRIC } from "./local/telemetry.js";
import { createLlmModule } from "./module.js";

const KEY = "sk-embed-telemetry-key";
const MODEL = "local-model";
const CALL = `embeddings ${MODEL}`;
const REQUEST = "POST /v1/embeddings";

const capture = captureTelemetry();

/** A propagator that writes the W3C `traceparent` and the baggage of the context. A host registers its propagators with otel-ts. */
const propagator: TextMapPropagator = {
  inject(from: Context, carrier: unknown, setter: TextMapSetter) {
    const span = trace.getSpanContext(from);
    if (span !== undefined) setter.set(carrier, "traceparent", `00-${span.traceId}-${span.spanId}-0${span.traceFlags}`);
    if (propagation.getBaggage(from) !== undefined) setter.set(carrier, "baggage", "present");
  },
  extract: (from) => from,
  fields: () => ["traceparent", "baggage"],
};

/** A fake fetch that gives each status in turn with an error body, and then vectors of 4 numbers. */
function fakeServer(statuses: number[] = []) {
  const sent: Record<string, string>[] = [];
  const fetch = async (_url: string, init: RequestInit): Promise<Response> => {
    const { input } = JSON.parse(String(init.body)) as { input: string[] };
    sent.push(Object.fromEntries(new Headers(init.headers)));
    const status = statuses.shift() ?? 200;
    // An error answer that holds the texts and the key: they must not go into the telemetry
    if (status !== 200) return Response.json({ error: { message: `refused ${input.join(" ")} with ${KEY}` } }, { status });
    return Response.json({ data: input.map((text, index) => ({ index, embedding: [text.length, 1, 2, 3] })), model: MODEL, usage: { prompt_tokens: 5 * input.length } });
  };
  return { fetch, sent };
}

/** A call of llm.embed through a client, so the procedure has its own span. */
function setup(fetch: ReturnType<typeof fakeServer>["fetch"]) {
  const module = createLlmModule({ env: { EMBED_KEY: KEY }, fetch, backoff: { base: 1, cap: 2 }, embeddings: { baseUrl: "http://127.0.0.1:8080", model: MODEL, apiKeyEnv: "EMBED_KEY" } });
  const client = new Client({ transport: new LocalTransport({ registry: createRegistry(module) }) });
  return (input: object) => client.call(pathToMethod(["llm", "embed"]), { role: "document", ...input });
}

const ours = async (name: string): Promise<ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === LOCAL_SCOPE && span.name === name);

interface Point {
  readonly attributes: Record<string, unknown>;
  readonly value: { readonly count: number; readonly sum: number; readonly buckets: { readonly boundaries: readonly number[] } };
}

/** The points of each histogram of the package, by name. One collection gives all of them. */
async function histograms(): Promise<Map<string, readonly Point[]>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const scopes = resourceMetrics.scopeMetrics.filter((metrics) => metrics.scope.name === LOCAL_SCOPE);
  return new Map(scopes.flatMap((scope) => scope.metrics.map((metric) => [metric.descriptor.name, metric.dataPoints as unknown as readonly Point[]] as const)));
}

let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(propagator);
  unregister = capture.register();
});

afterAll(async () => {
  unregister();
  await capture.shutdown();
  propagation.disable();
  context.disable();
});

afterEach(() => capture.reset());

const server = { "server.address": "127.0.0.1", "server.port": 8080 };
const http = { "http.request.method": "POST", "url.template": "/v1/embeddings", ...server };

describe("the spans of llm.embed", () => {
  it("are one span of the call and one client span below it for each batch, and the trace header names the client span", async () => {
    const fake = fakeServer();
    await setup(fake.fetch)({ texts: ["a", "bb", "ccc"], batchSize: 2 });
    const [call] = await ours(CALL);
    const requests = await ours(REQUEST);
    expect(call?.attributes).toMatchObject({ ...server, "gen_ai.request.encoding_formats": ["float"], "procedure.llm.embed.role": "document", "procedure.llm.embed.inputs": 3, "gen_ai.response.model": MODEL, "gen_ai.embeddings.dimension.count": 4, "gen_ai.usage.input_tokens": 15 });
    expect(requests).toHaveLength(2);
    for (const [index, span] of requests.entries()) {
      expect(span.kind).toBe(SpanKind.CLIENT);
      expect(span.status.code).toBe(SpanStatusCode.UNSET);
      expect(span.parentSpanContext?.spanId).toBe(call?.spanContext().spanId);
      expect(span.attributes).toEqual({ ...http, "http.response.status_code": 200 });
      expect(fake.sent[index]?.["traceparent"]).toBe(`00-${span.spanContext().traceId}-${span.spanContext().spanId}-01`);
    }
    const procedure = (await capture.spans()).find((span) => span.name === "llm.embed");
    expect(call?.spanContext().traceId).toBe(procedure?.spanContext().traceId);
  });

  it("sends no baggage of the caller to the server", async () => {
    const fake = fakeServer();
    const baggage = propagation.createBaggage({ user: { value: "private" } });
    await context.with(propagation.setBaggage(context.active(), baggage), () => setup(fake.fetch)({ texts: ["a"] }));
    expect(fake.sent[0]).toHaveProperty("traceparent");
    expect(fake.sent[0]).not.toHaveProperty("baggage");
  });

  it("give a failed request error.type, the ERROR status and a log record in the context of its span", async () => {
    await expect(setup(fakeServer([400]).fetch)({ texts: ["a"] })).rejects.toMatchObject({ code: "API_ERROR" });
    const [span] = await ours(REQUEST);
    expect(span?.attributes).toEqual({ ...http, "http.response.status_code": 400, "error.type": "400" });
    expect(span?.status).toEqual({ code: SpanStatusCode.ERROR });
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === LOCAL_SCOPE);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ eventName: EMBED_FAILURE_EVENT, severityText: "ERROR", body: "POST /v1/embeddings failed: 400", attributes: { ...http, "error.type": "400" } });
    expect(records[0]?.spanContext?.spanId).toBe(span?.spanContext().spanId);
  });

  it.each([
    [400, false],
    [503, true],
  ])("give the log record of a failure with status %i the code of the error and retryable %s", async (status, retryable) => {
    await expect(setup(fakeServer([status]).fetch)({ texts: ["a"], retries: 0 })).rejects.toMatchObject({ code: "API_ERROR" });
    const record = (await capture.logRecords()).find((each) => each.eventName === EMBED_FAILURE_EVENT);
    expect(record?.attributes).toEqual({
      ...http,
      "http.response.status_code": status,
      "error.type": String(status),
      "procedure.llm.error.code": "API_ERROR",
      "procedure.llm.error.retryable": retryable,
    });
    // The two facts are only on the record: the point of the histogram keeps its small set of attributes
    expect((await histograms()).get(HTTP_DURATION_METRIC)?.[0]?.attributes).toEqual({ ...http, "http.response.status_code": status, "error.type": String(status) });
  });

  it("give one span for each try, and a new try has its number", async () => {
    await setup(fakeServer([503]).fetch)({ texts: ["a"] });
    const spans = await ours(REQUEST);
    expect(spans.map((span) => span.attributes["error.type"])).toEqual(["503", undefined]);
    expect(spans.map((span) => span.attributes["http.request.resend_count"])).toEqual([undefined, 1]);
  });

  it("give a failed connection the code of its error", async () => {
    const fetch = async (): Promise<Response> => {
      throw new TypeError("no route");
    };
    await expect(setup(fetch)({ texts: ["a"], retries: 0 })).rejects.toMatchObject({ code: "CONNECTION" });
    expect((await ours(REQUEST))[0]?.attributes).toEqual({ ...http, "error.type": "CONNECTION" });
  });
});

describe("the metrics of llm.embed", () => {
  it("count the requests, the errors and the tokens of the input", async () => {
    await setup(fakeServer([503]).fetch)({ texts: ["a", "b", "c"], batchSize: 2 });
    const found = await histograms();
    const counts = (found.get(HTTP_DURATION_METRIC) ?? []).map((point) => [point.attributes["error.type"], point.value.count]);
    expect(counts).toEqual([["503", 1], [undefined, 2]]);
    expect(found.get(OPERATION_DURATION_METRIC)?.map((point) => point.value.count)).toEqual([1]);
    const tokens = found.get(TOKEN_USAGE_METRIC) ?? [];
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.attributes).toEqual({ "gen_ai.operation.name": "embeddings", "gen_ai.provider.name": "_OTHER", "gen_ai.request.model": MODEL, ...server, "gen_ai.token.type": "input" });
    expect(tokens[0]?.value).toMatchObject({ count: 2, sum: 15 });
  });

  it("have duration buckets in seconds, and not the buckets of the SDK, which are for milliseconds", async () => {
    await setup(fakeServer().fetch)({ texts: ["a"] });
    const found = await histograms();
    for (const name of [OPERATION_DURATION_METRIC, HTTP_DURATION_METRIC]) {
      expect(found.get(name)?.map((point) => point.value.buckets.boundaries), name).toEqual([[...DURATION_BUCKETS]]);
    }
    expect(DURATION_BUCKETS.filter((boundary) => boundary < 1)).toHaveLength(7);
  });
});

describe("the server of the telemetry", () => {
  it("has the default port of the scheme, and an IPv6 address with no brackets", () => {
    expect(serverAttributes("https://api.example/v1/embeddings")).toEqual({ "server.address": "api.example", "server.port": 443 });
    expect(serverAttributes("http://api.example/")).toEqual({ "server.address": "api.example", "server.port": 80 });
    expect(serverAttributes("http://[::1]:8080/")).toEqual({ "server.address": "::1", "server.port": 8080 });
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
        const spans = (await capture.spans()).map((span) => ({ scope: span.instrumentationScope.name, text: JSON.stringify([span.name, span.attributes, span.events, span.status]) }));
        const records = (await capture.logRecords()).map((record) => ({ scope: record.instrumentationScope.name, text: JSON.stringify([record.body, record.attributes]) }));
        const all = [...spans, ...records];
        const own = all.filter((part) => part.scope === LOCAL_SCOPE).map((part) => part.text).join("\n") + JSON.stringify([...(await histograms())]);
        expect(own).toContain(MODEL);
        for (const value of texts) expect(own).not.toContain(value);
        expect(all.map((part) => part.text).join("\n")).not.toContain(KEY);
      }),
      { seed: seedOf("llm embed telemetry: no texts"), numRuns: 30 },
    );
  });
});
