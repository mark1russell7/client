/**
 * The propagation gate of rigor-testkit on each transport that serves `highways.route`. One context id goes from the
 * caller to the run of the strategy. From there it goes to the spans, the log records and the metrics. The SDK is the
 * one of otel-ts, as in a service. The gate also sends a call on a broken copy of each transport, and that call must fail.
 *
 * The transports are HTTP, WebSocket, a port, a call in this process, and MCP. In CI, the report goes to the summary of the job.
 */

import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { contextValue, defineContextKeys, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { context, propagation, ROOT_CONTEXT } from "@opentelemetry/api";
import { Client, createRegistry, invokePath, outputValue, PortTransport, ProcedureServer, tracingInterceptor, type Transport } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import express from "express";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { highwaysModule } from "./module.js";

const KEY = "request.id";
const TOKEN = "gate-token";
const PATH = ["highways", "route"];
const INPUT = {
  graph: {
    nodes: [
      { id: "a", box: { x: 0, y: 0, w: 80, h: 40 } },
      { id: "b", box: { x: 240, y: 120, w: 80, h: 40 } },
    ],
    edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
  },
};

/** The handler of the gate for the call in progress, and its promise after the start. */
const gated = vi.hoisted(() => ({ handler: undefined as (() => Promise<void>) | undefined, reached: undefined as Promise<void> | undefined }));

// The library looks up the strategy in the span of the route. There the handler of the gate starts, one time for each call
vi.mock("@mark1russell7/highways", async (original) => {
  const library = await original<typeof import("@mark1russell7/highways")>();
  return {
    ...library,
    strategyOfKey: (key: string) => {
      const run = gated.handler;
      gated.handler = undefined;
      if (run !== undefined) gated.reached = run();
      return library.strategyOfKey(key);
    },
  };
});

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

const interceptors = [tracingInterceptor({ onSpan: () => {} })];
const registry = createRegistry(highwaysModule);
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
  const host = createMcpHost({ modules: [highwaysModule], faces: { sdk: serverSide }, interceptors });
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

/** This function makes a transport of the gate: one route through `send`. The call must reach the gate. */
const gate = (name: string, send: () => Promise<unknown>): PropagationTransport => ({
  name: `${name} highways.route`,
  call: async (run) => {
    Object.assign(gated, { handler: run, reached: undefined });
    try {
      expect(await send()).toMatchObject({ routes: [{ edge: "ab" }] });
      if (gated.reached === undefined) throw new Error("the call of highways.route did not reach the gate");
      await gated.reached;
    } finally {
      gated.handler = undefined;
    }
  },
});

/** This function makes the transport of one call of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): PropagationTransport => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return gate(name, () => client.call({ service: "highways", operation: "route" }, INPUT));
};

/** This function calls the tool. The trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = async (): Promise<unknown> => {
  const _meta: Record<string, string> = {};
  withInternalCall(() => propagation.inject(context.active(), _meta));
  const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: PATH.join("."), arguments: INPUT, _meta }));
  if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
  return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
};

describe("the propagation gate on each transport of highways.route", () => {
  it("takes the context id from the caller to the run of the strategy, and into each span, log record and metric", async () => {
    const { port } = http.address() as AddressInfo;
    const transports = [
      localTransport(withInternalCall),
      viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
      viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
      viaClient("port", new PortTransport(channel.port2)),
      gate("engine", async () => outputValue(await invokePath(PATH, INPUT, { registry, interceptors }), PATH)),
      gate("mcp", viaMcp),
    ];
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
    expect(report.lines).toHaveLength(6);
    expect(report.ok).toBe(true);
  });
});
