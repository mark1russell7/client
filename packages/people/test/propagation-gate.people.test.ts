/**
 * The propagation gate of rigor-testkit on each transport that serves the procedures of the workspaces and the projects. One context id
 * goes from the caller to the stores of the host, and to the spans, the log records and the metrics. The SDK is the one of otel-ts, as in a service.
 * The gate also sends a call on a broken copy of each transport, and that call must fail.
 *
 * The transports are HTTP, WebSocket, a port, a call in this process and MCP. In CI, the report goes to the summary of the job.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { contextValue, defineContextKeys, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { context, propagation, ROOT_CONTEXT } from "@opentelemetry/api";
import { Client, createRegistry, invokePath, outputValue, pathToMethod, PortTransport, ProcedureServer, tracingInterceptor, type Transport } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import { createPeopleRecordsModule, memoryProjectsStore, memoryWorkspacesStore } from "../src/index.js";
import { MODEL } from "./host.js";

const KEY = "request.id";
const TOKEN = "gate-token";

/** One read and one write of each engine. The host function in the name reaches the gate, so the gate sees the context at the store. */
const CALLS = {
  "workspaces.users": { input: {}, at: "workspaces.read", answer: { person: "bo" } },
  "workspaces.propose": { input: { kind: "make", workspace: "pond", title: "Pond", why: "Fish." }, at: "workspaces.commit", answer: { applied: false } },
  "projects.list": { input: {}, at: "projects.read", answer: { projects: expect.any(Array) } },
  "projects.create": { input: { name: "Beds", workspace: "garden" }, at: "projects.commit", answer: { project: { name: "Beds" } } },
} as const;
type Operation = keyof typeof CALLS;
const OPERATIONS = Object.keys(CALLS) as Operation[];

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress, and the host function that starts it one time. */
let waiting: { readonly at: string; readonly run: () => Promise<void> } | undefined;
async function reached(at: string): Promise<void> {
  if (waiting?.at !== at) return;
  const { run } = waiting;
  waiting = undefined;
  await run();
}

/** This function makes a store that reaches the gate in its read and in its commit. */
function gated<S extends { read(): unknown; commit(write: never): unknown }>(area: string, base: S): S {
  return {
    ...base,
    read: async () => (await reached(`${area}.read`), base.read()),
    commit: async (write: never) => (await reached(`${area}.commit`), base.commit(write)),
  };
}

const people = createPeopleRecordsModule({
  // The gate tests the context of the call, so each caller is one person of the model
  workspaces: { store: gated("workspaces", memoryWorkspacesStore(MODEL)), callerOf: () => ({ person: "bo" }), proveDecision: () => ({ ok: true }) },
  projects: { store: gated("projects", memoryProjectsStore()), kinds: [] },
});
const interceptors = [tracingInterceptor({ onSpan: () => {} })] as NonNullable<ConstructorParameters<typeof ProcedureServer>[0]>["interceptors"] & object;
const registry = createRegistry(people);
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
const app = express();
const http = createServer(app);
const channel = new MessageChannel();
const cleanups: (() => Promise<void> | void)[] = [];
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
  const host = createMcpHost({ modules: [people], faces: { sdk: serverSide }, interceptors });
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
const gate = (name: string, operation: Operation, send: () => Promise<unknown>): PropagationTransport => ({
  name: `${name} people.${operation}`,
  call: async (run) => {
    waiting = { at: CALLS[operation].at, run };
    try {
      expect(await send()).toMatchObject(CALLS[operation].answer);
      if (waiting !== undefined) throw new Error(`the call of people.${operation} did not reach the gate`);
    } finally {
      waiting = undefined;
    }
  },
});

/** This function makes the transport of one call of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): ((operation: Operation) => PropagationTransport) => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return (operation) => gate(name, operation, () => client.call(pathToMethod(["people", ...operation.split(".")]), CALLS[operation].input));
};

/** The transport `mcp`: the trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = (operation: Operation): PropagationTransport =>
  gate("mcp", operation, async () => {
    const _meta: Record<string, string> = {};
    withInternalCall(() => propagation.inject(context.active(), _meta));
    const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: `people.${operation}`, arguments: CALLS[operation].input, _meta }));
    if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
    return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
  });

/** The transport `engine`: a call in this process. */
const viaEngine = (operation: Operation): PropagationTransport =>
  gate("engine", operation, async () => outputValue(await invokePath(["people", ...operation.split(".")], CALLS[operation].input, { registry, interceptors })));

describe("the propagation gate on each transport of the workspaces and the projects", () => {
  it("takes the context id from the caller to the stores, and into each span, log record and metric", async () => {
    const { port } = http.address() as AddressInfo;
    const faces = [
      viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
      viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
      viaClient("port", new PortTransport(channel.port2)),
      viaEngine,
      viaMcp,
    ];
    const transports = [localTransport(withInternalCall), ...faces.flatMap((face) => OPERATIONS.map((operation) => face(operation)))];
    const report = await propagationGate({ key: KEY, transports, capture, withValue: (key, value, fn) => withContext({ [key]: value }, fn), readValue: (key) => contextValue(key) });
    const text = formatPropagationReport(report);
    if (process.env["GITHUB_STEP_SUMMARY"]) appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${text}\n\n`);
    expect(report.lines.map((line) => [line.transport, line.verdict, line.faults])).toEqual(transports.map((transport) => [transport.name, "pass", []]));
    expect(report.lines).toHaveLength(21);
    expect(report.ok).toBe(true);
  });
});
