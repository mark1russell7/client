/**
 * The propagation gate of rigor-testkit on each transport that serves the procedures of the engine. One context id goes
 * from the caller to the store of a read, a save and a proposal. From there it goes to the spans, the log records and the
 * metrics. The SDK is the one of otel-ts, as in a service. The gate also sends a call on a broken copy of each transport,
 * and that call must fail.
 *
 * The transports are HTTP, WebSocket, a port, a local call and MCP. The gate of the package `mark`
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
import { Client, createRegistry, invokePath, outputValue, PortTransport, tracingInterceptor, type Transport } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { ProcedureServer } from "@procedures/client/server";
import { createMcpHost } from "@procedures/mcp-server";
import { savedRecord } from "../test/app-store-contract.js";
import { STOCK, titled } from "../test/apps.js";
import { memoryAppStore, MODEL } from "../test/engine.js";
import { createAppsModule } from "./engine/index.js";

const KEY = "request.id";
const TOKEN = "gate-token";

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The store starts it one time. */
let handler: (() => Promise<void>) | undefined;
async function reached(): Promise<void> {
  const run = handler;
  handler = undefined;
  await run?.();
}

/** The input of each procedure. The numbers of the writes are old, so a call changes nothing. */
const CALLS: Readonly<Record<string, object>> = {
  read: { workspace: "garden", name: "stock" },
  save: { workspace: "garden", manifest: titled("Parts"), rev: 9 },
  propose: { workspace: "garden", name: "stock", base: 9, manifest: titled("Parts") },
};

const stored = memoryAppStore(savedRecord("garden", "stock", { manifest: STOCK }));
const appsModule = createAppsModule({
  store: { ...stored, app: async (...place) => (await reached(), stored.app(...place)) },
  workspaces: MODEL,
  // The gate tests the context of the call, so each caller is one person of the model
  subjectOf: () => ({ user: "ana" }),
});
const interceptors = [tracingInterceptor({ onSpan: () => {} })];

const registry = createRegistry(appsModule);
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
  const host = createMcpHost({ modules: [appsModule], faces: { sdk: serverSide }, interceptors });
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
  name: `${name} apps.${operation}`,
  call: async (run) => {
    handler = run;
    try {
      expect(await send()).toMatchObject(operation === "read" ? { ok: true } : { ok: false, code: "CONFLICT" });
      if (handler !== undefined) throw new Error(`the call of apps.${operation} did not reach the gate`);
    } finally {
      handler = undefined;
    }
  },
});

/** This function makes the transport of one call of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): ((operation: string) => PropagationTransport) => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return (operation) => gate(name, operation, () => client.call({ service: "apps", operation }, CALLS[operation]));
};

/** The transport `mcp`: the trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = (operation: string): PropagationTransport =>
  gate("mcp", operation, async () => {
    const _meta: Record<string, string> = {};
    withInternalCall(() => propagation.inject(context.active(), _meta));
    const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: `apps.${operation}`, arguments: CALLS[operation] as Record<string, unknown>, _meta }));
    if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
    return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
  });

/** The transport `engine`: a call in this process. */
const viaEngine = (operation: string): PropagationTransport =>
  gate("engine", operation, async () => outputValue(await invokePath(["apps", operation], CALLS[operation], { registry, interceptors })));

describe("the propagation gate on each transport of the engine", () => {
  it("takes the context id from the caller to the store, and into each span, log record and metric", async () => {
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
