/**
 * The trace shape of each call of a client (`call-shape.ts`, `call-edge.ts`), on each transport: the
 * trace ids, the parents and the links of the `CLIENT` span and the `SERVER` span.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import * as z from "zod";
import { context, propagation, SpanKind, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { W3CTraceContextPropagator } from "@opentelemetry/core";
import { AlwaysOnSampler, InMemorySpanExporter, RandomIdGenerator, SimpleSpanProcessor, TracerProvider, type IdGenerator, type ReadableSpan, type Sampler } from "@opentelemetry/sdk-trace";
import { Client } from "../client/client.js";
import type { ClientOptions, Transport } from "../client/types.js";
import { createProcedure } from "../procedures/define.js";
import { IDEMPOTENCY_KEY_METADATA } from "../procedures/idempotency.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import { HttpServerTransport } from "../adapters/http/server/transport.js";
import { LocalTransport } from "../adapters/local/client/transport.js";
import { PortTransport } from "../adapters/port/transport.js";
import { WebSocketTransport } from "../adapters/websocket/client/node.js";
import { WebSocketServerTransport } from "../adapters/websocket/server/transport.js";
import { placeOf, TRACE_EDGE_METADATA_KEY } from "./call-edge.js";
import type { CallEdge } from "./call-shape.js";

const TOKEN = "edge-token";
const PLAN_SLOT = Symbol.for("@mark1russell7/otel-ts/spans planned ids");
const GENERATOR_SLOT = Symbol.for("@mark1russell7/otel-ts/spans id generator");
const UNTRUSTED_PLAN = Symbol.for("@mark1russell7/otel-ts/spans untrusted plan");
const slots = globalThis as unknown as Record<symbol, unknown>;

const interceptors = [tracingInterceptor({ onSpan: () => {} })];
const echo = (name: string) => createProcedure().path(["edge", name]).input(z.object({})).output(z.number()).meta({ effects: { reads: [], writes: [] } });
/** The metadata that the handler of `edge.run` got */
let seen: Record<string, unknown> = {};
/** The number of runs of `edge.save` */
let saves = 0;
const registry = createRegistry({
  name: "edge",
  procedures: [
    echo("run").handler(async (_input, ctx) => {
      seen = { ...ctx.metadata };
      trace.getTracer("test").startSpan("work").end();
      return 1;
    }).build(),
    createProcedure().path(["edge", "save"]).input(z.object({})).output(z.number()).meta({ effects: { reads: [], writes: ["edge"] } }).handler(async () => ++saves).build(),
    // The metadata of the outer call goes to a client of the handler, as a gateway does it
    echo("onward").handler(async (_input, ctx) => new Client(new LocalTransport({ registry, interceptors })).call({ service: "edge", operation: "run" }, {}, { metadata: { ...ctx.metadata } }) as Promise<number>).build(),
    ...Array.from({ length: 32 }, (_, index) => echo(`leaf${index}`).handler(async () => 1).build()),
  ],
});

/** The id generator of the registration of otel-ts: it is in the global slot */
const registered: IdGenerator = new RandomIdGenerator();
/** An id generator that reads the planned ids, as `plannedIdGenerator()` of otel-ts */
const reads = (): IdGenerator => {
  const take = (key: "traceId" | "spanId", other: () => string): string => {
    const plan = slots[PLAN_SLOT] as Record<string, string | undefined> | undefined;
    const planned = plan?.[key];
    if (plan) plan[key] = undefined;
    return planned ?? other();
  };
  const base = new RandomIdGenerator();
  return { generateTraceId: () => take("traceId", () => base.generateTraceId()), generateSpanId: () => take("spanId", () => base.generateSpanId()) };
};

const exporter = new InMemorySpanExporter();
/** The planned trace ids of callers that are not trusted, as the sampler of each root got them */
const untrusted: unknown[] = [];
const sampler: Sampler = {
  shouldSample: (from) => {
    if (from.getValue(UNTRUSTED_PLAN) !== undefined) untrusted.push(from.getValue(UNTRUSTED_PLAN));
    return new AlwaysOnSampler().shouldSample();
  },
  toString: () => "test",
};
const register = (idGenerator: IdGenerator): void => {
  trace.disable();
  trace.setGlobalTracerProvider(new TracerProvider({ idGenerator, sampler, spanProcessors: [new SimpleSpanProcessor({ exporter })] }));
};

let server: ProcedureServer;
const app = express();
const http = createServer(app);
const channel = new MessageChannel();
const transports = new Map<string, Transport>();
const closers: Array<() => Promise<void> | void> = [];

beforeAll(async () => {
  server = new ProcedureServer({ registry, token: TOKEN, interceptors });
  server.registerFromRegistry();
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  const ws = new WebSocketServerTransport(server, { server: http, path: "/ws" });
  server.addTransport(ws);
  await server.start();
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  const { port } = http.address() as AddressInfo;
  const worker = new PortTransport(channel.port1, { serve: server });
  transports.set("in process", new LocalTransport({ registry, interceptors }));
  transports.set("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } }));
  transports.set("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } }));
  transports.set("port", new PortTransport(channel.port2));
  closers.push(
    async () => { for (const transport of transports.values()) await transport.close(); },
    () => worker.close(),
    () => ws.stop(),
    () => server.stop(),
    () => { http.closeAllConnections(); },
    () => new Promise<void>((resolve) => http.close(() => resolve())),
  );
});

afterAll(async () => {
  for (const close of closers) await close();
  channel.port1.close();
  channel.port2.close();
});

beforeEach(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  propagation.setGlobalPropagator(new W3CTraceContextPropagator());
  slots[GENERATOR_SLOT] = registered;
  register(registered);
  exporter.reset();
  untrusted.length = 0;
  seen = {};
});

afterEach(() => {
  delete slots[GENERATOR_SLOT];
  trace.disable();
  propagation.disable();
  context.disable();
});

/** This function calls `edge.<operation>` in the span `page`, and gives the spans of the call by name. */
async function call(name: string, options: Omit<ClientOptions, "transport"> = {}, callEdge?: CallEdge, operation = "run") {
  const client = new Client({ transport: transports.get(name)!, ...options });
  const page = trace.getTracer("test").startSpan("page");
  await context.with(trace.setSpan(context.active(), page), () => client.call({ service: "edge", operation }, {}, callEdge ? { callEdge } : undefined));
  page.end();
  const spans = exporter.getFinishedSpans();
  const find = (kind: SpanKind): ReadableSpan => spans.find((span) => span.kind === kind && span.name === `edge.${operation}`)!;
  return { page: page.spanContext(), client: find(SpanKind.CLIENT), host: find(SpanKind.SERVER), work: spans.find((span) => span.name === "work")!, spans };
}

const NAMES = ["in process", "http", "websocket", "port"];

describe("the trace shape of a call, on each transport", () => {
  it.each(NAMES)("a usual call on %s is a child, and sends no edge", async (name) => {
    const { page, client, host } = await call(name);
    expect(client.parentSpanContext?.spanId).toBe(page.spanId);
    expect(host.parentSpanContext?.spanId).toBe(client.spanContext().spanId);
    expect(host.spanContext().traceId).toBe(page.traceId);
    expect([client.links, host.links]).toEqual([[], []]);
    expect(seen).not.toHaveProperty(TRACE_EDGE_METADATA_KEY);
  });

  it.each(NAMES)("detached work on %s is a new trace with a link to its call", async (name) => {
    const { page, client, host, work } = await call(name, { callEdge: { callerWaits: false } });
    expect(client.spanContext().traceId).toBe(page.traceId);
    expect(host.spanContext().traceId).not.toBe(page.traceId);
    expect(host.parentSpanContext).toBeUndefined();
    expect(host.links.map((link) => link.context.spanId)).toEqual([client.spanContext().spanId]);
    expect(host.links[0]?.context.traceId).toBe(page.traceId);
    expect(client.links).toEqual([]);
    expect(work.spanContext().traceId).toBe(host.spanContext().traceId);
  });

  it.each(NAMES)("a call on %s across workspaces is a junction, with links both ways", async (name) => {
    const { page, client, host, work } = await call(name, { callEdge: { crossesWorkspace: true } });
    expect(client.parentSpanContext?.spanId).toBe(page.spanId);
    expect(client.attributes["junction.role"]).toBe("stub");
    expect(host.attributes["junction.role"]).toBe("root");
    expect(host.parentSpanContext).toBeUndefined();
    // The root has the ids that the caller planned, so the link of the stub leads to it
    expect(client.links.map(({ context: { traceId, spanId }, attributes }) => ({ traceId, spanId, attributes }))).toEqual([
      { traceId: host.spanContext().traceId, spanId: host.spanContext().spanId, attributes: { "junction.link": "forward" } },
    ]);
    expect(host.links.map(({ context: { traceId, spanId }, attributes }) => ({ traceId, spanId, attributes }))).toEqual([
      { traceId: page.traceId, spanId: client.spanContext().spanId, attributes: { "junction.link": "back" } },
    ]);
    expect(host.spanContext().traceId).not.toBe(page.traceId);
    // Only the root takes the planned ids: the next spans have ids of their own
    expect(work.spanContext().traceId).toBe(host.spanContext().traceId);
    expect(work.spanContext().spanId).not.toBe(host.spanContext().spanId);
    expect(untrusted).toEqual([]);
  });
});

describe("the facts and the policy of a call", () => {
  it("the facts of a call replace the facts of its client", async () => {
    const { page, host } = await call("in process", { callEdge: { crossesWorkspace: true } }, { crossesWorkspace: false });
    expect(host.spanContext().traceId).toBe(page.traceId);
  });

  it("a policy of the client picks the shape, by the place of the host", async () => {
    const callShapePolicy = [{ id: "near", when: { place: ["computer" as const] }, shape: "link" as const }];
    const far = await call("http", { callShapePolicy });
    expect(far.host.spanContext().traceId).not.toBe(far.page.traceId);
    exporter.reset();
    const local = await call("in process", { callShapePolicy });
    expect(local.host.spanContext().traceId).toBe(local.page.traceId);
  });

  it("a child client keeps the facts of its parent", async () => {
    await new Client({ transport: transports.get("in process")!, callEdge: { crossesWorkspace: true } }).withContext({}).call({ service: "edge", operation: "run" }, {});
    expect(exporter.getFinishedSpans().find((span) => span.kind === SpanKind.SERVER)?.attributes["junction.role"]).toBe("root");
  });

  it.each([[31, "child"], [32, "junction"]])("a batch of %i calls gives each call the shape %s", async (count, shape) => {
    const remote = createRegistry({ name: "remote", procedures: Array.from({ length: count }, (_, index) => createProcedure().path(["edge", `leaf${index}`]).input(z.object({})).output(z.number()).build()) });
    const client = new Client({ transport: transports.get("in process")! }).useRegistry(remote);
    await client.route({ route: { edge: Object.fromEntries(Array.from({ length: count }, (_, index) => [`leaf${index}`, {}])) } });
    const hosts = exporter.getFinishedSpans().filter((span) => span.kind === SpanKind.SERVER);
    expect(hosts).toHaveLength(count);
    expect(new Set(hosts.map((span) => (span.attributes["junction.role"] === "root" ? "junction" : "child")))).toEqual(new Set([shape]));
  });

  it("the edge of an outer call does not go to the next call of its handler", async () => {
    const { host, spans } = await call("in process", { callEdge: { crossesWorkspace: true } }, undefined, "onward");
    const inner = spans.find((span) => span.kind === SpanKind.SERVER && span.name === "edge.run")!;
    expect(inner.spanContext().traceId).toBe(host.spanContext().traceId);
    expect(inner.links).toEqual([]);
    expect(seen).not.toHaveProperty(TRACE_EDGE_METADATA_KEY);
  });

  it("a repeat of a keyed call that is a junction is the root of a new trace of its own", async () => {
    const client = new Client({ transport: transports.get("http")!, callEdge: { crossesWorkspace: true } });
    for (let repeat = 0; repeat < 2; repeat++) await client.call({ service: "edge", operation: "save" }, {}, { metadata: { [IDEMPOTENCY_KEY_METADATA]: "one" } });
    const spans = exporter.getFinishedSpans();
    const stubs = spans.filter((span) => span.kind === SpanKind.CLIENT);
    const roots = spans.filter((span) => span.kind === SpanKind.SERVER);
    expect(roots.map((span) => span.attributes["junction.role"])).toEqual(["root", "root"]);
    expect(stubs.map((span) => span.links[0]?.context.spanId)).toEqual(roots.map((span) => span.spanContext().spanId));
    expect(saves).toBe(1);
  });

  it.each([
    ["http", undefined, "remote"],
    ["websocket", undefined, "remote"],
    ["port", undefined, "process"],
    ["http", { address: "127.0.0.1", port: 80 }, "computer"],
    ["http", { address: "::1" }, "computer"],
    ["http", { address: "127.0.0.1.example.com" }, "remote"],
  ] as const)("the host of a transport %s at %o has the place %s", (name, address, place) => {
    expect(placeOf(name, address)).toBe(place);
  });
});

describe("the ids and the trust of a junction", () => {
  it("an id generator that reads the planned ids of otel-ts gives them to the root", async () => {
    delete slots[GENERATOR_SLOT];
    register(reads());
    const { client, host } = await call("in process", { callEdge: { crossesWorkspace: true } });
    expect(client.links[0]?.context.spanId).toBe(host.spanContext().spanId);
    expect(slots[PLAN_SLOT]).toBeUndefined();
  });

  it("with a different id generator, the root gets new ids, and its back link stays", async () => {
    register(new RandomIdGenerator());
    const { client, host } = await call("in process", { callEdge: { crossesWorkspace: true } });
    expect(client.links[0]?.context.traceId).not.toBe(host.spanContext().traceId);
    expect(host.links[0]?.context.spanId).toBe(client.spanContext().spanId);
  });

  it("the generator of the registration is as before after the start of the root", async () => {
    await call("in process", { callEdge: { crossesWorkspace: true } });
    expect(slots[GENERATOR_SLOT]).toBe(registered);
    expect(registered.generateTraceId()).not.toBe(registered.generateTraceId());
  });

  it("the sampler gets the planned trace id of a caller that the host does not trust", async () => {
    const open = new ProcedureServer({ registry, interceptors });
    open.registerFromRegistry();
    const stub = `00-${"a".repeat(32)}-${"b".repeat(16)}-01`;
    const root = `00-${"c".repeat(32)}-${"d".repeat(16)}-00`;
    const send = (edge: unknown) => open.handle({ id: "1", method: { service: "edge", operation: "run" }, payload: {}, metadata: { traceparent: stub, [TRACE_EDGE_METADATA_KEY]: edge } });
    await send({ stub, root });
    expect(untrusted[0]).toBe("c".repeat(32));
    // An edge that is not valid changes nothing: the host continues the trace of the caller
    for (const edge of [null, 7, "x", {}, { stub: 1, root }, { stub: "00-0-0-00", root }]) {
      exporter.reset();
      await send(edge);
      expect(exporter.getFinishedSpans().find((span) => span.kind === SpanKind.SERVER)?.spanContext().traceId).toBe("a".repeat(32));
    }
  });
});
