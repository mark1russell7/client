/**
 * The propagation gate of rigor-testkit on each transport that serves the procedures of the pages. One context id goes
 * from the caller to the store of `pages.read` and `pages.change`, and to a source of `pages.draw`. From there it goes
 * to the spans, the log records and the metrics. The SDK is the one of otel-ts, as in a service. The gate also sends a
 * call on a broken copy of each transport, and that call must fail.
 *
 * The transports are HTTP, WebSocket, a port, a local call with a nested call, and MCP. The gate of the package `mark`
 * has the CLI, because the CLI calls each procedure through one path. In CI, the report goes to the summary of the job.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { context, propagation, ROOT_CONTEXT } from "@opentelemetry/api";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { contextValue, defineContextKeys, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client, createRegistry, defineModule, outputValue, PortTransport, ProcedureServer, tracingInterceptor, type Transport, invokePath } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import { GARDEN, memoryStore, MODEL, PAGE_CATALOG, pageOf, rowProcedures } from "../test/pages.js";
import { createPagesModule } from "./module.js";
import { procedureSource } from "./page-sources.js";

const KEY = "request.id";
const TOKEN = "gate-token";

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The store or the source of the page starts it one time. */
let handler: (() => Promise<void>) | undefined;
async function reached(): Promise<void> {
  const run = handler;
  handler = undefined;
  await run?.();
}

/** The input of each procedure. The base of the change is old, so a call changes nothing. */
const CALLS: Readonly<Record<string, object>> = {
  read: { id: "garden" },
  change: { id: "garden", base: 9, changes: [{ op: "title.set", title: "Beds" }] },
  draw: { id: "garden" },
};

const stored = memoryStore(pageOf("garden", "garden", { ...GARDEN, layout: { block: "own" }, blocks: { own: { view: "table", bind: "own" } }, bindings: { own: GARDEN.bindings["own"]! }, actions: [] }));
/** The operation of the call in progress. A draw reaches the gate in its source, and the others in the store. */
let operationNow = "read";
const pagesModule = createPagesModule({
  catalog: PAGE_CATALOG,
  pages: {
    store: {
      ...stored,
      page: async (id) => {
        if (operationNow !== "draw") await reached();
        return stored.page(id);
      },
    },
    workspaces: MODEL,
    // The gate tests the context of the call, so each caller is one person of the model
    subjectOf: () => ({ user: "ana" }),
    sources: { procedure: procedureSource(() => ["garden"]) },
  },
});
const rowsModule = defineModule("rows", rowProcedures({ count: 1, calls: { push: () => 0 } as unknown as string[] }));

/** The interceptor that starts the gate in the nested call of `rows.read`, for a draw. */
const interceptors = [
  tracingInterceptor({ onSpan: () => {} }),
  async (invocation: { path: readonly string[] }, next: () => Promise<unknown>) => {
    if (invocation.path.join(".") === "rows.read") await reached();
    return next();
  },
] as NonNullable<ConstructorParameters<typeof ProcedureServer>[0]>["interceptors"] & object;

const registry = createRegistry(pagesModule, rowsModule);
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
const app = express();
const http = createServer(app);
const channel = new MessageChannel();
const cleanups: Array<() => Promise<void> | void> = [];
let mcp: McpClient;

beforeAll(async () => {
  defineContextKeys({ [KEY]: { cardinality: "high", propagate: "internal" } });
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  // A caller with the token of the server is trusted, so its baggage comes in
  const server = new ProcedureServer({ registry, token: TOKEN, interceptors });
  server.registerFromRegistry();
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  const ws = new WebSocketServerTransport(server, { server: http, path: "/ws" });
  server.addTransport(ws);
  await server.start();
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  const worker = new PortTransport(channel.port1, { serve: server });
  cleanups.push(() => worker.close());
  cleanups.push(async () => {
    await ws.stop();
    await server.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });

  // An SDK face in this process is local, so its baggage comes in
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const host = createMcpHost({ modules: [pagesModule, rowsModule], faces: { sdk: serverSide }, interceptors });
  await host.start();
  mcp = new McpClient({ name: "propagation-gate", version: "0" });
  await mcp.connect(clientSide);
  cleanups.push(async () => {
    await mcp.close();
    await host.stop();
  });
});

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  channel.port1.close();
  channel.port2.close();
  await telemetry?.shutdown();
});

/** This function makes a transport of the gate: one call of the operation through `send`. The call must reach the gate. */
const gate = (name: string, operation: string, send: () => Promise<unknown>): PropagationTransport => ({
  name: `${name} pages.${operation}`,
  call: async (run) => {
    handler = run;
    operationNow = operation;
    try {
      const answer = (await send()) as { ok?: unknown; code?: unknown };
      expect(answer).toMatchObject(operation === "change" ? { ok: false, code: "CONFLICT" } : { ok: true });
      if (handler !== undefined) throw new Error(`the call of pages.${operation} did not reach the gate`);
    } finally {
      handler = undefined;
    }
  },
});

/** This function makes the transport of one call of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): ((operation: string) => PropagationTransport) => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return (operation) => gate(name, operation, () => client.call({ service: "pages", operation }, CALLS[operation]));
};

/** The transport `mcp`: the trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = (operation: string): PropagationTransport =>
  gate("mcp", operation, async () => {
    const _meta: Record<string, string> = {};
    withInternalCall(() => propagation.inject(context.active(), _meta));
    const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: `pages.${operation}`, arguments: CALLS[operation] as Record<string, unknown>, _meta }));
    if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
    return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
  });

/** The transport `engine`: a call in this process. The source of a draw is a nested call. */
const viaEngine = (operation: string): PropagationTransport =>
  gate("engine", operation, async () => outputValue(await invokePath(["pages", operation], CALLS[operation], { registry, interceptors })));

describe("the propagation gate on each transport of the pages", () => {
  it("takes the context id from the caller to the store and to the source, and into each span, log record and metric", async () => {
    const { port } = http.address() as AddressInfo;
    const faces = [
      viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
      viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
      viaClient("port", new PortTransport(channel.port2)),
      viaEngine,
      viaMcp,
    ];
    const transports = [localTransport(withInternalCall), ...faces.flatMap((face) => Object.keys(CALLS).map((operation) => face(operation)))];
    const report = await propagationGate({
      key: KEY,
      transports,
      capture,
      withValue: (key, value, fn) => withContext({ [key]: value }, fn),
      readValue: (key) => contextValue(key),
    });
    const text = formatPropagationReport(report);
    if (process.env["GITHUB_STEP_SUMMARY"]) appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${text}\n\n`);
    expect(report.lines.map((line) => [line.transport, line.verdict, line.faults])).toEqual(transports.map((transport) => [transport.name, "pass", []]));
    expect(report.lines).toHaveLength(16);
    expect(report.ok).toBe(true);
  });
});
