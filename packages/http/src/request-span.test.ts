/** The client span, the duration metric and the trace headers of each request. No path, no query and no body goes into them. */

import { createServer, type IncomingHttpHeaders } from "node:http";
import { createServer as createSocketServer, type AddressInfo } from "node:net";
import { context, createContextKey, propagation, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace, type Context, type TextMapPropagator } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { assertSpansEnded, captureTelemetry, type OtelMetricPoint } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createHostFetch } from "./host-fetch.js";
import { longFetch } from "./long-fetch.js";
import { httpSettings } from "./module.js";
import { httpNdjson } from "./procedures/http/ndjson.js";
import { httpRequest } from "./procedures/http/request.js";
import { REQUEST_DURATION, REQUEST_SCOPE } from "./request-span.js";

/** A text of the caller that no telemetry can hold. */
const SECRET = "zq-private";
/** The mark of `withInternalCall` of otel-ts: the same text gives the same key. */
const INTERNAL = createContextKey("@mark1russell7/otel-ts/context internal call");

/** A propagator that sends the baggage with each call, as the default one of an SDK does. */
const everything: TextMapPropagator = {
  inject(from, carrier, setter) {
    const span = trace.getSpanContext(from);
    if (span) setter.set(carrier, "traceparent", `00-${span.traceId}-${span.spanId}-01`);
    const baggage = propagation.getBaggage(from)?.getAllEntries() ?? [];
    if (baggage.length > 0) setter.set(carrier, "baggage", baggage.map(([key, { value }]) => `${key}=${value}`).join(","));
  },
  extract: (from) => from,
  fields: () => ["traceparent", "baggage"],
};

const requests: { readonly path: string; readonly headers: IncomingHttpHeaders }[] = [];
let other = "";
const server = createServer((req, res) => {
  const path = (req.url ?? "").split("?")[0]!;
  requests.push({ path, headers: req.headers });
  if (path === "/move") res.writeHead(302, { location: "/here" }).end();
  else if (path === "/leave") res.writeHead(302, { location: `${other}/there` }).end();
  else if (path === "/missing") res.writeHead(404).end("no");
  else if (path === "/stream") {
    res.writeHead(200);
    res.write("1\n");
  } else if (path === "/slow-body") {
    res.writeHead(200);
    res.write("a");
    setTimeout(() => res.end("b"), 120);
  } else if (path === "/long") {
    res.writeHead(200);
    res.write("aaaa");
  } else if (path === "/cut") {
    res.writeHead(200, { "content-length": "100" });
    res.write("a", () => res.socket?.destroy());
  } else if (path !== "/hang") res.end(SECRET);
});
const second = createServer((req, res) => {
  requests.push({ path: req.url ?? "", headers: req.headers });
  res.end("ok");
});
const capture = captureTelemetry();
let unregister: () => void;
let base = "";
let port = 0;
const settings = httpSettings({ allow: ["127.0.0.1"] });

const clientSpans = async (): Promise<readonly ReadableSpan[]> => (await capture.spans()).filter((span) => span.instrumentationScope.name === REQUEST_SCOPE && span.kind === SpanKind.CLIENT);
const durations = async (): Promise<readonly OtelMetricPoint[]> => (await capture.metricPoints()).filter((point) => point.name === REQUEST_DURATION);
const secondsOf = (span: ReadableSpan): number => span.duration[0] + span.duration[1] / 1e9;

beforeAll(async () => {
  for (const one of [server, second]) await new Promise<void>((resolve) => one.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
  base = `http://127.0.0.1:${port}`;
  other = `http://127.0.0.1:${(second.address() as AddressInfo).port}`;
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(everything);
  unregister = capture.register();
});
beforeEach(async () => {
  requests.length = 0;
  await capture.reset();
});
afterEach(() => assertSpansEnded(capture));
afterAll(async () => {
  unregister();
  propagation.disable();
  context.disable();
  await capture.shutdown();
  for (const one of [server, second]) {
    one.closeAllConnections();
    await new Promise<void>((resolve) => one.close(() => resolve()));
  }
});

describe("the client span", () => {
  it("names the method, the host and the status, and is below the active span", async () => {
    let trail = "";
    await trace.getTracer("test").startActiveSpan("parent", async (parent) => {
      trail = parent.spanContext().spanId;
      await httpRequest({ url: `${base}/a/${SECRET}?q=${SECRET}`, method: "POST", body: SECRET }, {}, settings);
      parent.end();
    });
    const [span, ...more] = await clientSpans();
    expect(more).toEqual([]);
    expect(span!.name).toBe("POST");
    expect(span!.parentSpanContext?.spanId).toBe(trail);
    expect(span!.attributes).toEqual({ "http.request.method": "POST", "server.address": "127.0.0.1", "server.port": port, "url.scheme": "http", "http.response.status_code": 200 });
    expect(span!.status.code).toBe(SpanStatusCode.UNSET);
    const points = await durations();
    expect(points).toHaveLength(1);
    expect(points[0]!.attributes).toEqual(span!.attributes);
    // The bounds of the semantic conventions, in seconds
    expect(points[0]!.value).toMatchObject({ count: 1, buckets: { boundaries: [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10] } });
    expect(JSON.stringify([span!.name, span!.attributes, span!.events, span!.status, points])).not.toContain(SECRET);
  });

  it("is one span for each request of a redirect", async () => {
    await httpRequest({ url: `${base}/move` }, {}, settings);
    expect((await clientSpans()).map((span) => [span.attributes["http.response.status_code"], span.attributes["http.request.resend_count"]])).toEqual([
      [302, undefined],
      [200, 1],
    ]);
  });

  it("has an error for a status of 400 or more, and for a failure", async () => {
    await httpRequest({ url: `${base}/missing` }, {}, settings);
    const free = createSocketServer();
    await new Promise<void>((resolve) => free.listen(0, "127.0.0.1", resolve));
    const gone = (free.address() as AddressInfo).port;
    await new Promise<void>((resolve) => free.close(() => resolve()));
    await expect(httpRequest({ url: `http://127.0.0.1:${gone}/` }, {}, settings)).rejects.toMatchObject({ code: "CONNECTION" });
    await expect(httpRequest({ url: `${base}/cut` }, {}, settings)).rejects.toMatchObject({ code: "CONNECTION" });
    await expect(httpRequest({ url: `${base}/hang`, timeoutMs: 50 }, {}, settings)).rejects.toThrow();
    await expect(httpRequest({ url: `${base}/a`, maxResponseBytes: 2 }, {}, settings)).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
    // A body with no declared length: the limit stops the read after the head
    await expect(httpRequest({ url: `${base}/long`, maxResponseBytes: 2 }, {}, settings)).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
    const spans = await clientSpans();
    expect(spans.map((span) => span.status.code)).toEqual(spans.map(() => SpanStatusCode.ERROR));
    const types = spans.map((span) => span.attributes["error.type"]);
    expect(types).toEqual(["404", "ECONNREFUSED", "ECONNRESET", "TIMEOUT", "RESPONSE_TOO_LARGE", "RESPONSE_TOO_LARGE"]);
    const points = await durations();
    expect(points.map((point) => point.attributes["error.type"]).sort()).toEqual([...new Set(types)].sort());
    expect(points.reduce((sum, point) => sum + (point.value as { count: number }).count, 0)).toBe(types.length);
  });

  it("has an error for a host with no address, and for a look-up that is too slow", async () => {
    const waitMs = 60;
    const failing = httpSettings({
      allow: ["gone.test", "slow.test"],
      resolve: async (name) => {
        if (name === "slow.test") return new Promise(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${name}`), { code: "ENOTFOUND" });
      },
    });
    await expect(httpRequest({ url: "http://gone.test/" }, {}, failing)).rejects.toThrow("has no address (ENOTFOUND)");
    await expect(httpRequest({ url: "http://slow.test:81/", timeoutMs: 50 }, {}, failing)).rejects.toMatchObject({ code: "TIMEOUT" });
    const spans = await clientSpans();
    expect(spans.map((span) => [span.attributes["server.address"], span.attributes["server.port"], span.attributes["error.type"], span.status.code])).toEqual([
      ["gone.test", 80, "ENOTFOUND", SpanStatusCode.ERROR],
      ["slow.test", 81, "TIMEOUT", SpanStatusCode.ERROR],
    ]);
    // The time of the look-up is a part of the span and of the duration. A timer can end one millisecond early
    expect(secondsOf(spans[0]!)).toBeGreaterThanOrEqual((waitMs - 2) / 1000);
    const points = await durations();
    expect(points.map((point) => point.attributes["error.type"]).sort()).toEqual(["ENOTFOUND", "TIMEOUT"]);
    for (const point of points) expect((point.value as { sum: number }).sum).toBeGreaterThan(0.04);
  });

  it("contains the body of a whole response, and ends with the head of a stream", async () => {
    await httpRequest({ url: `${base}/slow-body` }, {}, settings);
    expect(secondsOf((await clientSpans())[0]!)).toBeGreaterThan(0.1);
    await capture.reset();
    const lines = await httpNdjson({ url: `${base}/stream` }, {}, settings);
    expect(await lines.next()).toEqual({ done: false, value: 1 });
    // The stream is open, and its span has its end
    expect(await clientSpans()).toHaveLength(1);
    await lines.return();
    expect(await clientSpans()).toHaveLength(1);
  });

  it("is there for each fetch of this package", async () => {
    await createHostFetch({ allow: ["127.0.0.1"] })(`${base}/a`);
    await (await longFetch(`${base}/a`)).text();
    expect(await clientSpans()).toHaveLength(2);
  });

  it("is not there with requestSpans: false, and for a refused host", async () => {
    await createHostFetch({ allow: ["127.0.0.1"], requestSpans: false })(`${base}/a`);
    expect(requests[0]!.headers).not.toHaveProperty("traceparent");
    await expect(httpRequest({ url: "http://10.0.0.1/" }, {}, settings)).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await clientSpans()).toEqual([]);
    expect(await durations()).toEqual([]);
  });
});

describe("the trace headers", () => {
  const withBaggage = (from: Context): Context => propagation.setBaggage(from, propagation.createBaggage({ user: { value: SECRET } }));
  const at = (path: string): IncomingHttpHeaders => requests.find((one) => one.path === path)!.headers;

  it("carry the span of each request, and no baggage to a server of others", async () => {
    await context.with(withBaggage(ROOT_CONTEXT), () => httpRequest({ url: `${base}/move` }, {}, settings));
    const spans = await clientSpans();
    for (const [index, path] of ["/move", "/here"].entries()) {
      const { traceId, spanId } = spans[index]!.spanContext();
      expect(at(path)["traceparent"]).toBe(`00-${traceId}-${spanId}-01`);
      expect(at(path)).not.toHaveProperty("baggage");
    }
  });

  it("carry the baggage of an internal call, and only to the origin of the call", async () => {
    await context.with(withBaggage(ROOT_CONTEXT).setValue(INTERNAL, true), () => httpRequest({ url: `${base}/leave` }, {}, settings));
    expect(at("/leave")["baggage"]).toBe(`user=${SECRET}`);
    expect(at("/there")).not.toHaveProperty("baggage");
    expect(at("/there")).toHaveProperty("traceparent");
  });

  it("keep a trace header of the caller", async () => {
    const traceparent = "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01";
    await httpRequest({ url: `${base}/a`, headers: { Traceparent: traceparent } }, {}, settings);
    expect(at("/a")["traceparent"]).toBe(traceparent);
  });

  it("drop a trace state of the caller that has no trace parent", async () => {
    await httpRequest({ url: `${base}/a`, headers: { TraceState: "other=1" } }, {}, settings);
    expect(at("/a")).toHaveProperty("traceparent");
    expect(at("/a")).not.toHaveProperty("tracestate");
    await httpRequest({ url: `${base}/b`, headers: { traceparent: "00-0af7651916cd43dd8448eb211c80319c-b7ad6b7169203331-01", tracestate: "other=1" } }, {}, settings);
    expect(at("/b")["tracestate"]).toBe("other=1");
  });
});
