/**
 * The propagation gate of rigor-testkit on each transport that serves the procedures of the network diagnosis. One
 * context id goes from the caller of `netdiag.visitTarget` to the run of a probe, and of `netdiag.tools.availability` to
 * the start of a tool. From there it goes to the spans, the log records and the metrics. The SDK is the one of otel-ts, as
 * in a service. The gate also sends a call on a broken copy of each transport, and that call must fail.
 *
 * The transports are HTTP, WebSocket, a port, a call in this process, and MCP. The gate of the package `mark` has the
 * CLI, because the CLI calls each procedure through one path. In CI, the report goes to the summary of the job.
 */

import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { defineContextKeys, contextValue, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { linkProbe, PROBE_TRACER } from "@mark1russell7/netdiag";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, GATE_NAMES, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { context, propagation, ROOT_CONTEXT, trace } from "@opentelemetry/api";
import { Client, createRegistry, invokePath, outputValue, PortTransport, ProcedureServer, tracingInterceptor, type Transport } from "@procedures/client";
import { HttpTransport, WebSocketTransport } from "@procedures/client/client";
import { HttpServerTransport, WebSocketServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fakeTools, GRANTS } from "../test/network.js";
import { createNetdiagModule } from "./module.js";

const KEY = "request.id";
const TOKEN = "gate-token";

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The probe or the tool of the call starts it one time. */
let handler: (() => Promise<void>) | undefined;
async function reached(): Promise<void> {
  const run = handler;
  handler = undefined;
  await run?.();
}

/** The input of each procedure. The target is out of the grants, so the visit reads the link and sends no packet. */
const CALLS: Readonly<Record<string, object>> = {
  visitTarget: { target: { host: "192.0.2.7" }, grants: GRANTS, pingCount: 0, wifi: false },
  "tools.availability": { tools: ["ping"] },
};

const { host: tools } = fakeTools();
const link = linkProbe();
const netdiag = createNetdiagModule({
  tools: { ...tools, run: async (...start) => (await reached(), tools.run(...start)) },
  probes: { link: { ...link, run: async (...given) => (await reached(), link.run(...given)) } },
});
const interceptors = [tracingInterceptor({ onSpan: () => {} })];
const registry = createRegistry(netdiag);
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
  const host = createMcpHost({ modules: [netdiag], faces: { sdk: serverSide }, interceptors });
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
  name: `${name} netdiag.${operation}`,
  call: async (run) => {
    handler = run;
    try {
      expect(await send()).toMatchObject(operation === "visitTarget" ? { steps: [{ kind: "fact" }, { kind: "problem" }] } : { tools: [{ tool: "ping", available: true }] });
      if (handler !== undefined) throw new Error(`the call of netdiag.${operation} did not reach the gate`);
    } finally {
      handler = undefined;
    }
  },
});

/** This function makes the transports of the calls of a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): ((operation: string) => PropagationTransport) => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return (operation) => {
    const path = ["netdiag", ...operation.split(".")];
    return gate(name, operation, () => client.call({ service: path.slice(0, -1).join("."), operation: path.at(-1)! }, CALLS[operation]));
  };
};

/** The transport `mcp`: the trace context goes only in the `_meta` of the tool call, because the call runs in the root context. */
const viaMcp = (operation: string): PropagationTransport =>
  gate("mcp", operation, async () => {
    const _meta: Record<string, string> = {};
    withInternalCall(() => propagation.inject(context.active(), _meta));
    const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: `netdiag.${operation}`, arguments: CALLS[operation] as Record<string, unknown>, _meta }));
    if (result.isError === true) throw new Error(`the tool call failed: ${JSON.stringify(result.content)}`);
    return result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text);
  });

/** The transport `engine`: a call in this process. */
const viaEngine = (operation: string): PropagationTransport =>
  gate("engine", operation, async () => outputValue(await invokePath(["netdiag", ...operation.split(".")], CALLS[operation], { registry, interceptors })));

/** This function gives each face that serves the procedures. */
const faces = (): ((operation: string) => PropagationTransport)[] => {
  const { port } = http.address() as AddressInfo;
  return [
    viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
    viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
    viaClient("port", new PortTransport(channel.port2)),
    viaEngine,
    viaMcp,
  ];
};

describe("the propagation gate on each transport of the network diagnosis", () => {
  let all: ((operation: string) => PropagationTransport)[];
  beforeAll(() => {
    all = faces();
  });

  it("takes the context id from the caller to the probe and to the tool, and into each span, log record and metric", async () => {
    const transports = [localTransport(withInternalCall), ...all.flatMap((face) => Object.keys(CALLS).map((operation) => face(operation)))];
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
    expect(report.lines).toHaveLength(11);
    expect(report.ok).toBe(true);
  });

  it("puts the span of each probe in the trace of the caller, on each transport", async () => {
    for (const face of all) {
      const transport = face("visitTarget");
      await capture.reset();
      const caller = await trace.getTracer(GATE_NAMES.tracer).startActiveSpan("caller", async (span) => {
        await transport.call!(async () => undefined);
        span.end();
        return span.spanContext().traceId;
      });
      const probes = (await capture.spans()).filter((span) => span.instrumentationScope.name === PROBE_TRACER);
      expect(probes.map((span) => [span.name, span.spanContext().traceId]), transport.name).toEqual([
        ["probe link.state", caller],
        ["probe http.request", caller],
      ]);
    }
  });
});
