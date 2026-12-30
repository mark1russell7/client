/**
 * One call of a client makes one trace, also in a browser with an instrumentation of `fetch`. The
 * span of the call is active while the transport sends. So the instrumentation starts its span in the
 * trace of the call. The `traceparent` header and the metadata of the request carry one trace id.
 * The capture of rigor-testkit records the spans.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as z from "zod";
import { context, propagation, ROOT_CONTEXT, SpanKind, trace, type Context, type ContextManager } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client } from "../client/client.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { invokeProcedure } from "../procedures/invoke.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import type { HttpTransportOptions } from "../adapters/http/client/types.js";
import { decodeMetadataHeader } from "../adapters/http/shared/index.js";
import { HttpServerTransport } from "../adapters/http/server/transport.js";
import { bindIterable } from "./otel.js";

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

/**
 * This context manager has no async context, as the stack context manager of a browser. A context is
 * active only during the synchronous function of `with`.
 */
class SyncContextManager implements ContextManager {
  private current: Context = ROOT_CONTEXT;
  active(): Context {
    return this.current;
  }
  with<A extends unknown[], F extends (...args: A) => ReturnType<F>>(from: Context, fn: F, thisArg?: ThisParameterType<F>, ...args: A): ReturnType<F> {
    const before = this.current;
    this.current = from;
    try {
      return fn.call(thisArg, ...args);
    } finally {
      this.current = before;
    }
  }
  bind<T>(_from: Context, target: T): T {
    return target;
  }
  enable(): this {
    return this;
  }
  disable(): this {
    this.current = ROOT_CONTEXT;
    return this;
  }
}

const managers: Array<[string, () => ContextManager]> = [
  ["async context (Node)", () => new AsyncLocalStorageContextManager().enable()],
  ["sync context (browser)", () => new SyncContextManager()],
];

beforeEach(() => {
  unregister = capture.register();
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
});

afterEach(async () => {
  unregister();
  propagation.disable();
  context.disable();
  await capture.reset();
});

/**
 * This fetch acts as an instrumentation of `fetch`. It starts its span in the active context and
 * writes the context of that span over the `traceparent` header. It records the headers of each request.
 */
const instrumentedFetch = (sent: Array<Record<string, string>>): typeof fetch =>
  (async (url: string | URL | Request, init?: RequestInit) => {
    const parent = context.active();
    const span = trace.getTracer("fetch").startSpan(`HTTP ${init?.method ?? "GET"}`, { kind: SpanKind.CLIENT }, parent);
    const headers = { ...(init?.headers as Record<string, string>) };
    new W3CTraceContextPropagator().inject(trace.setSpan(parent, span), headers, {
      set: (carrier, key, value) => {
        (carrier as Record<string, string>)[key] = value;
      },
    });
    sent.push(headers);
    try {
      return await fetch(url, { ...init, headers });
    } finally {
      span.end();
    }
  }) as typeof fetch;

/** This function gives the trace id of a `traceparent` value. */
const traceOf = (traceparent: unknown): string | undefined => (typeof traceparent === "string" ? traceparent.split("-")[1] : undefined);

/** This function gives the trace id in the metadata header of a request. */
const metadataTraceOf = (headers: Record<string, string>): string | undefined => traceOf(decodeMetadataHeader(headers["X-Metadata"])?.["traceparent"]);

/** This function starts a server on the loopback with the procedure `test.echo`, and a client with `transport`. */
const started = async (transport: Pick<HttpTransportOptions, "fetch" | "batch">) => {
  const registry = createRegistry({
    name: "one-trace",
    procedures: [
      createProcedure()
        .path(["test", "echo"])
        .input(z.object({}))
        .output(z.number())
        .meta({ effects: { reads: [], writes: [] } })
        .handler(async () => 7)
        .build(),
    ],
  });
  const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: () => {} })] });
  server.registerFromRegistry();
  const app = express();
  const http = createServer(app);
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  await server.start();
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`, ...transport }));
  const stop = async (): Promise<void> => {
    await server.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  };
  return { client, stop };
};

describe("one trace for each call, in the HTTP header and in the metadata", () => {
  it.each(managers)("starts the request in the span of the call, with an %s", async (_name, manager) => {
    context.setGlobalContextManager(manager());
    const sent: Array<Record<string, string>> = [];
    const { client, stop } = await started({ fetch: instrumentedFetch(sent) });
    try {
      expect(await client.call({ service: "test", operation: "echo" }, {})).toBe(7);
      const spans = await capture.spans();
      const call = spans.find((span) => span.name === "test.echo" && span.kind === SpanKind.CLIENT)!;
      const request = spans.find((span) => span.name === "HTTP POST")!;
      const traceId = call.spanContext().traceId;
      // The span of the request is a child of the span of the call. So the call makes one trace.
      expect(request.parentSpanContext?.spanId).toBe(call.spanContext().spanId);
      expect(new Set(spans.map((span) => span.spanContext().traceId))).toEqual(new Set([traceId]));
      // The HTTP header and the metadata carry the same trace.
      expect(sent).toHaveLength(1);
      expect(traceOf(sent[0]!["traceparent"])).toBe(traceId);
      expect(metadataTraceOf(sent[0]!)).toBe(traceId);
    } finally {
      await stop();
    }
  });

  it.each(managers)("starts a batched request in the span of its first call, with an %s", async (_name, manager) => {
    context.setGlobalContextManager(manager());
    const sent: Array<Record<string, string>> = [];
    const { client, stop } = await started({ fetch: instrumentedFetch(sent), batch: true });
    try {
      // The client sends one call alone, then two calls in one request.
      expect(await client.call({ service: "test", operation: "echo" }, {})).toBe(7);
      const pair = await Promise.all([client.call({ service: "test", operation: "echo" }, {}), client.call({ service: "test", operation: "echo" }, {})]);
      expect(pair).toEqual([7, 7]);
      const spans = await capture.spans();
      const calls = spans.filter((span) => span.name === "test.echo" && span.kind === SpanKind.CLIENT);
      const requests = spans.filter((span) => span.name === "HTTP POST");
      expect(calls).toHaveLength(3);
      expect(requests).toHaveLength(2);
      // Each request is in the trace of a call. So no request makes a trace of its own.
      expect(new Set(spans.map((span) => span.spanContext().traceId))).toEqual(new Set(calls.map((span) => span.spanContext().traceId)));
      const callIds = new Set(calls.map((span) => span.spanContext().spanId));
      expect(requests.every((span) => callIds.has(span.parentSpanContext?.spanId ?? ""))).toBe(true);
      // The call alone carries one trace in the HTTP header and in the metadata.
      const alone = calls.find((span) => span.spanContext().spanId === requests[0]!.parentSpanContext?.spanId)!;
      expect(traceOf(sent[0]!["traceparent"])).toBe(alone.spanContext().traceId);
      expect(metadataTraceOf(sent[0]!)).toBe(alone.spanContext().traceId);
    } finally {
      await stop();
    }
  });
});

/**
 * This transport starts its request in `send` itself, and not at the first step of the iterator. The contract of `Transport` permits it:
 * `send` is a common function that gives an iterable.
 */
const eagerTransport = (request: typeof fetch): Transport => ({
  name: "eager",
  send<TReq, TRes>(message: Message<TReq>): AsyncIterable<ResponseItem<TRes>> {
    const answer = request("http://127.0.0.1/api", { method: "POST" });
    return (async function* () {
      const payload = (await (await answer).json()) as TRes;
      yield { id: message.id, status: { type: "success", code: 200 }, payload, metadata: {} };
    })();
  },
  close: async () => undefined,
});

describe("a transport that starts its request in send", () => {
  it.each(managers)("starts the request in the span of the call, with an %s", async (_name, manager) => {
    context.setGlobalContextManager(manager());
    const requestSpans: Array<string | undefined> = [];
    const request = (async () => {
      requestSpans.push(trace.getSpanContext(context.active())?.spanId);
      return Response.json(7);
    }) as typeof fetch;
    const client = new Client(eagerTransport(request));
    expect(await client.call({ service: "test", operation: "echo" }, {})).toBe(7);
    const call = (await capture.spans()).find((span) => span.name === "test.echo" && span.kind === SpanKind.CLIENT)!;
    expect(requestSpans).toEqual([call.spanContext().spanId]);
  });
});

describe("bindIterable with the context manager of a browser", () => {
  it("starts the iterator and each step in the context, and the reader outside it", async () => {
    context.setGlobalContextManager(new SyncContextManager());
    const key = Symbol("step");
    const from = ROOT_CONTEXT.setValue(key, "in");
    const seen: string[] = [];
    const mark = (step: string): void => {
      seen.push(`${step} ${String(context.active().getValue(key))}`);
    };
    let count = 0;
    const source: AsyncIterable<number> = {
      [Symbol.asyncIterator]: () => {
        mark("open");
        return {
          next: async () => {
            mark("next");
            count += 1;
            return { done: false, value: count };
          },
          return: async () => {
            mark("return");
            return { done: true, value: undefined };
          },
        };
      },
    };
    const items: number[] = [];
    for await (const item of bindIterable(from, source)) {
      items.push(item);
      mark("reader");
      if (item === 2) break;
    }
    expect(items).toEqual([1, 2]);
    // An early stop of the reader closes the iterator in the context.
    expect(seen).toEqual(["open in", "next in", "reader undefined", "next in", "reader undefined", "return in"]);
  });
});

describe.each(managers)("a handler that gives a stream, with %s", (_name, manager) => {
  it("runs each step in the context of its call, and the reader outside it", async () => {
    context.setGlobalContextManager(manager());
    const key = Symbol("call");
    const seen: unknown[] = [];
    const count = createProcedure()
      .path(["test", "count"])
      .input(z.object({}))
      .output(z.number())
      .handler(async function* () {
        for (const item of [1, 2]) {
          seen.push(context.active().getValue(key));
          yield item;
        }
      })
      .build();
    const output = await context.with(ROOT_CONTEXT.setValue(key, "in"), () => invokeProcedure(count, {}));
    if (output.kind !== "stream") throw new Error("The handler gave no stream");
    for await (const _item of output.items) seen.push(context.active().getValue(key));
    expect(seen).toEqual(["in", undefined, "in", undefined]);
  });
});
