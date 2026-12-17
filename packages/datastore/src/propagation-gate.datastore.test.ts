/**
 * The propagation gate of rigor-testkit on each transport that serves `datastore.capabilities`. One context id goes from
 * the caller to the host function that gives the store, and to the spans, the log records and the metrics. The SDK is
 * the one of otel-ts, as in a service. The gate also sends a call on a broken copy of each transport, and that call
 * must fail.
 *
 * The transports are HTTP, WebSocket, a port, a local call and MCP. The gate of the package `mark` has the CLI, because
 * the CLI calls each procedure through one path. In CI, the report goes to the summary of the job.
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
import { Client, createRegistry, invokePath, outputValue, PortTransport, ProcedureServer, tracingInterceptor, type Transport } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import { schemaAlgebra, type SchemaChange } from "./catalog/index.js";
import { openDatastore } from "./contract/index.js";
import { memoryAdapter } from "./memory/index.js";
import { createDatastoreModule } from "./module.js";
import { CONTRACT_CATALOG } from "./testing/fixtures.js";

const KEY = "request.id";
const TOKEN = "gate-token";
const METHOD = "datastore.capabilities";
const INPUT = { store: "garden" };

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The host function starts it one time. */
let handler: (() => Promise<void>) | undefined;

const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter(), changes: schemaAlgebra("contract") });
/** A change that fits each time: the next name of a column. */
let renames = 0;
const rename = (): SchemaChange => ({ op: "rename-column", column: "col-peopage000", name: `age ${(renames += 1)}` });
const datastore = createDatastoreModule({
  storeOf: async (id) => {
    const run = handler;
    handler = undefined;
    await run?.();
    // The gate tests the operations of an open store too: a read, a write and a change of the catalog reach the adapter in the context of the call
    await store.collection("people").set("p1", { id: "p1", values: { s_name: "Ada" } });
    await store.query({ format: "query/1", from: { table: "people" } });
    expect(await store.change([rename()])).toMatchObject({ ok: true });
    expect(await outputValue(await invokePath(["datastore", "catalog", "change"], { catalog: store.catalog, changes: [rename()] }, { registry }))).toMatchObject({ ok: true });
    return id === INPUT.store ? store : undefined;
  },
});

const interceptors = [tracingInterceptor({ onSpan: () => {} })] as NonNullable<ConstructorParameters<typeof ProcedureServer>[0]>["interceptors"] & object;
const registry = createRegistry(datastore);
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
  const host = createMcpHost({ modules: [datastore], faces: { sdk: serverSide }, interceptors });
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

/** This function makes a transport of the gate: one call through `send`. The call must reach the gate. */
const gate = (name: string, send: () => Promise<unknown>): PropagationTransport => ({
  name,
  call: async (run) => {
    handler = run;
    try {
      expect(await send()).toMatchObject({ ok: true, system: "memory" });
      if (handler !== undefined) throw new Error(`the call of ${METHOD} did not reach the gate`);
    } finally {
      handler = undefined;
    }
  },
});

/** This function makes the transport of one call of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): PropagationTransport => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return gate(name, () => client.call({ service: "datastore", operation: "capabilities" }, INPUT));
};

/** The transport `mcp`: the trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = gate("mcp", async () => {
  const _meta: Record<string, string> = {};
  withInternalCall(() => propagation.inject(context.active(), _meta));
  const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: METHOD, arguments: INPUT, _meta }));
  if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
  return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
});

describe("the propagation gate on each transport of the datastore", () => {
  it("takes the context id from the caller to the host and the store, and into each span, log record and metric", async () => {
    const { port } = http.address() as AddressInfo;
    const transports = [
      localTransport(withInternalCall),
      viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
      viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
      viaClient("port", new PortTransport(channel.port2)),
      gate("engine", async () => outputValue(await invokePath(METHOD.split("."), INPUT, { registry, interceptors }))),
      viaMcp,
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
    expect(report.ok).toBe(true);
  });
});
