/**
 * The context of each served call: `request.id` and `enduser.id`, the common context keys of
 * otel-ts. The handler runs in a context that has them, so the SERVER span, the nested spans and
 * the log records of the call carry them. A metric gets neither. A caller that is not trusted
 * cannot set them (C10).
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as z from "zod";
import { context, logs, metrics, propagation, ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { COMMON_CONTEXT_KEYS, contextValue, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client } from "../client/client.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { ProcedureServer, type ProcedureServerOptions } from "../server/procedure-server.js";
import type { Credentials } from "../server/types.js";
import { LOCAL_CREDENTIALS } from "../server/request-auth.js";
import { pathToMethod } from "../server/method.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import { HttpServerTransport } from "../adapters/http/server/transport.js";
import { CALL_CONTEXT_KEYS, MAX_CONTEXT_VALUE_LENGTH, servedCallContext } from "./otel.js";

const REQUEST = "request.id";
const ENDUSER = "enduser.id";

/** What a handler saw: the value of each key, by the path of its procedure */
type Seen = { path: string; request: string | undefined; enduser: string | undefined };
const seen: Seen[] = [];
const look = (path: string): void => {
  seen.push({ path, request: contextValue(REQUEST), enduser: contextValue(ENDUSER) });
};

const registry = createRegistry({
  name: "call-context",
  procedures: [
    createProcedure()
      .path(["test", "outer"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: [] }, calls: ["test.inner"] })
      .handler(async (_input, ctx) => {
        look("test.outer");
        // A log record and a metric of the handler
        logs.getLogger("test").emit({ body: "outer runs" });
        metrics.getMeter("test").createCounter("outer.calls").add(1, { route: "outer" });
        return ctx.client.call(["test", "inner"], {}) as Promise<number>;
      })
      .build(),
    createProcedure()
      .path(["test", "inner"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: [] } })
      .handler(async () => {
        look("test.inner");
        return 7;
      })
      .build(),
    createProcedure()
      .path(["test", "items"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: [] }, calls: ["test.inner"] })
      .handler(async function* (_input, ctx) {
        try {
          look("test.items start");
          logs.getLogger("test").emit({ body: "items runs" });
          yield (await ctx.client.call(["test", "inner"], {})) as number;
          look("test.items next");
          yield 8;
        } finally {
          look("test.items end");
        }
      })
      .build(),
  ],
});

/** A started server with `outer` and `inner`, and a tracing interceptor */
const serve = async (options: ProcedureServerOptions = {}): Promise<ProcedureServer> => {
  const server = new ProcedureServer({ ...options, registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
  server.registerFromRegistry();
  await server.start();
  return server;
};

/** One request to the engine of a server, with `baggage` in its metadata */
const call = async (options: ProcedureServerOptions, credentials: Credentials, baggage?: string): Promise<Seen[]> => {
  const server = await serve(options);
  try {
    const metadata = baggage === undefined ? {} : { baggage };
    const response = await server.handle({ id: "caller-chosen", method: pathToMethod(["test", "outer"]), payload: {}, metadata, credentials });
    expect(response.status.type).toBe("success");
    return seen.splice(0);
  } finally {
    await server.stop();
  }
};

const principalOf = () => ({ principal: { id: "alice", via: "cookie" } });

describe("the context of a served call, with the SDK of otel-ts", () => {
  const capture = captureTelemetry({ sdk: "external" });
  let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;

  beforeAll(() => {
    telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  });

  afterEach(async () => {
    seen.length = 0;
    await capture.reset();
  });

  afterAll(async () => {
    await telemetry?.shutdown();
  });

  it("gives the SERVER span, the nested span and a log record of the handler the same request.id", async () => {
    const [outer, inner] = await call({}, LOCAL_CREDENTIALS);
    const id = outer!.request;
    expect(id).toMatch(/^[0-9a-f-]{32,36}$/);
    // A nested call in the process keeps the request.id of the outer call
    expect(inner!.request).toBe(id);
    const spans = await capture.spans();
    const host = spans.find((span) => span.kind === SpanKind.SERVER && span.name === "test.outer");
    const nested = spans.find((span) => span.kind === SpanKind.INTERNAL && span.name === "test.inner");
    expect(host?.attributes[REQUEST]).toBe(id);
    expect(nested?.attributes[REQUEST]).toBe(id);
    const records = (await capture.logRecords()).filter((record) => record.body === "outer runs");
    expect(records.map((record) => record.attributes[REQUEST])).toEqual([id]);
  });

  // The reader takes the items of a stream after the call of the handler returned, so the context of that call was gone
  it.each([
    ["to its end", 2],
    ["to an early stop of the reader", 1],
  ])("gives the body of a streaming handler the keys and the span of its call, %s", async (_name, count) => {
    const server = await serve({ principalOf });
    try {
      const response = await server.handle({ id: "caller-chosen", method: pathToMethod(["test", "items"]), payload: {}, metadata: {}, credentials: { bearer: "x" } });
      const items: unknown[] = [];
      for await (const item of response.stream!) {
        items.push(item);
        if (items.length === count && count === 1) break;
      }
      expect(items).toEqual([7, 8].slice(0, count));
      const steps = seen.splice(0);
      expect(steps.map((one) => one.path)).toEqual(["test.items start", "test.inner", ...(count === 2 ? ["test.items next"] : []), "test.items end"]);
      const id = steps[0]!.request;
      expect(id).toMatch(/^[0-9a-f-]{32,36}$/);
      expect(steps.map((one) => [one.request, one.enduser])).toEqual(steps.map(() => [id, "alice"]));
      const host = (await capture.spans()).find((span) => span.kind === SpanKind.SERVER && span.name === "test.items");
      const record = (await capture.logRecords()).find((one) => one.body === "items runs");
      expect(record?.attributes).toMatchObject({ [REQUEST]: id, [ENDUSER]: "alice" });
      expect(record?.spanContext?.spanId).toBe(host?.spanContext().spanId);
    } finally {
      await server.stop();
    }
  });

  it("gives each served call a request.id of its own", async () => {
    const [first] = await call({}, LOCAL_CREDENTIALS);
    const [second] = await call({}, LOCAL_CREDENTIALS);
    expect(first!.request).not.toBe(second!.request);
  });

  it("gives enduser.id from the principal of the request", async () => {
    const [outer, inner] = await call({ principalOf }, { bearer: "x" });
    expect([outer!.enduser, inner!.enduser]).toEqual(["alice", "alice"]);
    const host = (await capture.spans()).find((span) => span.kind === SpanKind.SERVER);
    expect(host?.attributes[ENDUSER]).toBe("alice");
    const records = await capture.logRecords();
    expect(records.find((record) => record.body === "outer runs")?.attributes[ENDUSER]).toBe("alice");
  });

  it("gives no enduser.id without a principal, and none for the token of the server", async () => {
    expect((await call({}, LOCAL_CREDENTIALS))[0]!.enduser).toBeUndefined();
    expect((await call({ token: "secret" }, { bearer: "secret" }))[0]!.enduser).toBeUndefined();
    const host = (await capture.spans()).find((span) => span.kind === SpanKind.SERVER);
    expect(host?.attributes[ENDUSER]).toBeUndefined();
  });

  it("does not let the baggage of a caller that is not trusted set request.id or enduser.id", async () => {
    const [outer] = await call({ principalOf }, { bearer: "x" }, "request.id=spoof,enduser.id=mallory");
    expect(outer!.request).not.toBe("spoof");
    expect(outer!.enduser).toBe("alice");
    const [anonymous] = await call({}, { bearer: "x" }, "request.id=spoof,enduser.id=mallory");
    expect(anonymous!.request).not.toBe("spoof");
    expect(anonymous!.enduser).toBeUndefined();
    const hosts = (await capture.spans()).filter((span) => span.kind === SpanKind.SERVER);
    expect(hosts.map((span) => span.attributes[REQUEST])).not.toContain("spoof");
    expect(hosts.map((span) => span.attributes[ENDUSER])).toEqual(["alice", undefined]);
  });

  it("does not let an untrusted caller on HTTP set the keys with the baggage of its context", async () => {
    const server = new ProcedureServer({ registry, principalOf, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
    server.registerFromRegistry();
    const app = express();
    const http = createServer(app);
    server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
    await server.start();
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
    try {
      const client = new Client(
        new HttpTransport({ baseUrl: `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`, defaultHeaders: { Authorization: "Bearer x" } }),
      );
      await withContext({ [REQUEST]: "spoof", [ENDUSER]: "mallory" }, () => withInternalCall(() => client.call({ service: "test", operation: "outer" }, {})));
      const [outer] = seen.splice(0);
      expect(outer!.request).not.toBe("spoof");
      expect(outer!.enduser).toBe("alice");
    } finally {
      await server.stop();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    }
  });

  it("keeps the request.id and the enduser.id of a trusted caller", async () => {
    const [outer, inner] = await call({ token: "secret", principalOf }, { bearer: "secret" }, "request.id=req-1,enduser.id=bob");
    expect([outer, inner].map((one) => [one!.request, one!.enduser])).toEqual([
      ["req-1", "bob"],
      ["req-1", "bob"],
    ]);
  });

  it("gives a metric of the handler neither request.id nor enduser.id", async () => {
    await call({ principalOf }, { bearer: "x" });
    const points = (await capture.metricPoints()).filter((point) => point.name === "outer.calls");
    expect(points).toHaveLength(1);
    expect(points[0]!.attributes).toEqual({ route: "outer" });
  });
});

describe("the keys of a served call", () => {
  it("are common context keys of otel-ts, in the baggage, with the same longest value", () => {
    for (const key of Object.values(CALL_CONTEXT_KEYS)) {
      expect(COMMON_CONTEXT_KEYS.rules.get(key as never)).toMatchObject({ cardinality: "high", propagate: "internal", maxLength: MAX_CONTEXT_VALUE_LENGTH });
    }
  });

  it("replaces a request.id that is too long, and does not use an enduser.id that is too long", () => {
    const long = "x".repeat(MAX_CONTEXT_VALUE_LENGTH + 1);
    const from = propagation.setBaggage(ROOT_CONTEXT, propagation.createBaggage({ [REQUEST]: { value: long } }));
    const made = propagation.getBaggage(servedCallContext(from, long, () => "fresh"));
    expect(made?.getEntry(REQUEST)?.value).toBe("fresh");
    expect(made?.getEntry(ENDUSER)).toBeUndefined();
  });
});

describe("the context of a served call, with no SDK", () => {
  it("serves the call, and the handler sees no key, because the API keeps no context", async () => {
    const [outer] = await call({ principalOf }, { bearer: "x" });
    expect(outer).toEqual({ path: "test.outer", request: undefined, enduser: undefined });
    // The function itself still gives the keys, for a context that a caller keeps
    expect(propagation.getBaggage(servedCallContext(context.active(), "alice", () => "id-1"))?.getAllEntries()).toEqual([
      [REQUEST, { value: "id-1" }],
      [ENDUSER, { value: "alice" }],
    ]);
  });
});
