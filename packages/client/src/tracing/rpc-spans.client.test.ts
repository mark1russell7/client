/**
 * The spans of the calls follow the RPC semantic conventions of OpenTelemetry
 * (`@opentelemetry/semantic-conventions` 1.45): the attributes `rpc.system.name`, `rpc.method`,
 * `server.address`, `server.port`, `error.type` and `rpc.status_code`. The span of a try of a
 * client is active while the transport sends, so the work of the transport nests under it.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { context, ROOT_CONTEXT, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider, type ReadableSpan } from "@opentelemetry/sdk-trace";
import { Client } from "../client/client.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { createRetryMiddleware } from "../client/middleware/retry.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { LocalTransport } from "../adapters/local/client/transport.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import { ms } from "../duration.js";
import { RPC_SYSTEM_NAME, SPAN_ATTRIBUTES, bindIterable, serverAddressOf } from "./otel.js";

const exporter = new InMemorySpanExporter();

beforeEach(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  trace.setGlobalTracerProvider(new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] }));
});

afterEach(() => {
  trace.disable();
  context.disable();
  exporter.reset();
});

const finished = (kind: SpanKind): ReadableSpan[] => exporter.getFinishedSpans().filter((span) => span.kind === kind);
const only = (kind: SpanKind): ReadableSpan => {
  const spans = finished(kind);
  expect(spans).toHaveLength(1);
  return spans[0]!;
};

/** The item of a success or of an error, for the message `message` */
const success = <T>(message: Message<unknown>, payload: T): ResponseItem<T> => ({ id: message.id, status: { type: "success", code: 200 }, payload, metadata: {} });
const failure = <T>(message: Message<unknown>, code: string, retryable = false): ResponseItem<T> => ({
  id: message.id,
  status: { type: "error", code, message: `failed with ${code}`, retryable },
  payload: null as T,
  metadata: {},
});

/** A transport whose `send` is `send`, with no address */
const transportOf = (send: (message: Message<unknown>) => AsyncIterable<ResponseItem<unknown>>): Transport => ({
  name: "test",
  send: send as Transport["send"],
  close: async () => undefined,
});

describe("the RPC attributes of the spans", () => {
  it("gives a call in the process one trace: CLIENT, then SERVER, then INTERNAL, each with the RPC attributes", async () => {
    const registry = createRegistry({
      name: "rpc",
      procedures: [
        createProcedure()
          .path(["test", "outer"])
          .input(z.object({}))
          .output(z.number())
          .meta({ effects: { reads: [], writes: [] }, calls: ["test.inner"] })
          .handler(async (_input, ctx) => ctx.client.call(["test", "inner"], {}) as Promise<number>)
          .build(),
        createProcedure()
          .path(["test", "inner"])
          .input(z.object({}))
          .output(z.number())
          .meta({ effects: { reads: [], writes: [] } })
          .handler(async () => 7)
          .build(),
      ],
    });
    const client = new Client(new LocalTransport({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
    expect(await client.call({ service: "test", operation: "outer" }, {})).toBe(7);

    const call = only(SpanKind.CLIENT);
    const host = only(SpanKind.SERVER);
    const nested = only(SpanKind.INTERNAL);
    const traceId = call.spanContext().traceId;
    expect([host, nested].map((span) => span.spanContext().traceId)).toEqual([traceId, traceId]);
    expect(host.parentSpanContext?.spanId).toBe(call.spanContext().spanId);
    expect(nested.parentSpanContext?.spanId).toBe(host.spanContext().spanId);

    // The span name is rpc.method, as the conventions give it
    expect(call.name).toBe("test.outer");
    expect(call.attributes).toEqual({ [SPAN_ATTRIBUTES.rpcSystemName]: RPC_SYSTEM_NAME, [SPAN_ATTRIBUTES.rpcMethod]: "test.outer" });
    expect(host.attributes).toEqual({ "rpc.system.name": "procedures", "rpc.method": "test.outer" });
    expect(nested.attributes).toEqual({ "rpc.system.name": "procedures", "rpc.method": "test.inner" });
  });

  it("gives server.address and server.port to the client span of an HTTP transport", async () => {
    const fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof globalThis.fetch;
    const client = new Client(new HttpTransport({ baseUrl: "http://127.0.0.1:4567/api", fetch }));
    await client.call({ service: "test", operation: "outer" }, {}).catch(() => undefined);
    const call = finished(SpanKind.CLIENT)[0]!;
    expect(call.attributes).toMatchObject({ "server.address": "127.0.0.1", "server.port": 4567, "rpc.method": "test.outer" });
  });

  it("gives the server address of an absolute URL only, with the default port of its scheme", () => {
    expect(serverAddressOf("http://example.com/api")).toEqual({ address: "example.com", port: 80 });
    expect(serverAddressOf("https://example.com/api")).toEqual({ address: "example.com", port: 443 });
    expect(serverAddressOf("wss://[::1]:9000/ws")).toEqual({ address: "::1", port: 9000 });
    expect(serverAddressOf("/api")).toBeUndefined();
  });
});

describe("the errors of the spans", () => {
  it("gives an error item the status of an error, error.type and rpc.status_code", async () => {
    const client = new Client(transportOf(async function* (message) {
      yield failure(message, "UNAVAILABLE");
    }));
    await expect(client.call({ service: "test", operation: "outer" }, {})).rejects.toThrow();
    const call = only(SpanKind.CLIENT);
    expect(call.status.code).toBe(SpanStatusCode.ERROR);
    expect(call.attributes).toMatchObject({ "error.type": "UNAVAILABLE", "rpc.status_code": "UNAVAILABLE", "procedure.error.code": "UNAVAILABLE" });
  });

  it("gives a thrown error with no code the name of its class as error.type", async () => {
    const client = new Client(transportOf(async function* () {
      throw new TypeError("broken");
    }));
    await expect(client.call({ service: "test", operation: "outer" }, {})).rejects.toThrow();
    const call = only(SpanKind.CLIENT);
    expect(call.status.code).toBe(SpanStatusCode.ERROR);
    expect(call.attributes["error.type"]).toBe("TypeError");
    expect(call.attributes["rpc.status_code"]).toBeUndefined();
  });

  it("gives the host span of a failed handler error.type", async () => {
    const registry = createRegistry({
      name: "rpc",
      procedures: [
        createProcedure()
          .path(["test", "fails"])
          .input(z.object({}))
          .output(z.number())
          .meta({ effects: { reads: [], writes: [] } })
          .handler(async () => {
            throw new RangeError("out of range");
          })
          .build(),
      ],
    });
    const client = new Client(new LocalTransport({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
    await expect(client.call({ service: "test", operation: "fails" }, {})).rejects.toThrow();
    const host = only(SpanKind.SERVER);
    expect(host.status.code).toBe(SpanStatusCode.ERROR);
    expect(typeof host.attributes["error.type"]).toBe("string");
    expect(only(SpanKind.CLIENT).attributes["error.type"]).toBeDefined();
  });

  it("gives each retry of a call its own span, with the resend count", async () => {
    let tries = 0;
    const client = new Client(transportOf(async function* (message) {
      tries++;
      yield tries === 1 ? failure(message, "UNAVAILABLE", true) : success(message, 7);
    })).use(createRetryMiddleware({ retryDelay: ms(1), jitter: 0, budget: false, idempotent: true }));
    expect(await client.call({ service: "test", operation: "outer" }, {})).toBe(7);
    const [first, second] = finished(SpanKind.CLIENT).sort((a, b) => Number(a.attributes[SPAN_ATTRIBUTES.resendCount] ?? 0) - Number(b.attributes[SPAN_ATTRIBUTES.resendCount] ?? 0));
    expect(finished(SpanKind.CLIENT)).toHaveLength(2);
    expect(first!.attributes).toMatchObject({ "error.type": "UNAVAILABLE" });
    expect(first!.attributes["procedure.request.resend_count"]).toBeUndefined();
    expect(second!.attributes["procedure.request.resend_count"]).toBe(1);
    expect(second!.attributes["error.type"]).toBeUndefined();
    expect(second!.status.code).not.toBe(SpanStatusCode.ERROR);
  });
});

describe("the span of a try is active while the transport sends", () => {
  it("is the parent of the spans that the transport makes, before and after each item", async () => {
    const seen: Array<string | undefined> = [];
    const tracer = trace.getTracer("test");
    const client = new Client(transportOf(async function* (message) {
      await Promise.resolve();
      seen.push(trace.getActiveSpan()?.spanContext().spanId);
      tracer.startSpan("in the transport").end();
      yield success(message, 1);
      seen.push(trace.getActiveSpan()?.spanContext().spanId);
    }));
    const app = tracer.startSpan("app");
    await context.with(trace.setSpan(ROOT_CONTEXT, app), () => client.call({ service: "test", operation: "outer" }, {}));
    app.end();
    const call = only(SpanKind.CLIENT);
    expect(seen).toEqual([call.spanContext().spanId, call.spanContext().spanId]);
    const inner = exporter.getFinishedSpans().find((span) => span.name === "in the transport")!;
    expect(inner.parentSpanContext?.spanId).toBe(call.spanContext().spanId);
    expect(call.parentSpanContext?.spanId).toBe(app.spanContext().spanId);
  });

  it("is the parent of a span of a handler in the process, with no interceptor", async () => {
    const tracer = trace.getTracer("test");
    const client = new Client(
      new LocalTransport({
        handlers: {
          "test.outer": async () => {
            tracer.startSpan("handler").end();
            return 7;
          },
        },
      }),
    );
    expect(await client.call({ service: "test", operation: "outer" }, {})).toBe(7);
    const handler = exporter.getFinishedSpans().find((span) => span.name === "handler")!;
    expect(handler.parentSpanContext?.spanId).toBe(only(SpanKind.CLIENT).spanContext().spanId);
  });

  it("stops the source in the context of the span when the consumer stops early", async () => {
    const active = trace.setSpanContext(ROOT_CONTEXT, { traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331", traceFlags: 1 });
    const stops: Array<string | undefined> = [];
    const source = (async function* () {
      try {
        yield 1;
        yield 2;
      } finally {
        stops.push(trace.getSpanContext(context.active())?.spanId);
      }
    })();
    for await (const item of bindIterable(active, source)) {
      expect(item).toBe(1);
      break;
    }
    expect(stops).toEqual(["b7ad6b7169203331"]);
  });
});
