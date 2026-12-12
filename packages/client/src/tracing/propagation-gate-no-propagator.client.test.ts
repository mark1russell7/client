/**
 * The propagation gate of rigor-testkit on HTTP and WebSocket, in a process with an SDK and no
 * registered propagator. The SDK is the one of otel-ts with the exporters of the capture, as in a
 * service, and the test then removes its propagator. Thus `propagation.inject` and
 * `propagation.extract` do nothing, and only the W3C fallback of this package (`w3c-fallback.ts`)
 * takes the trace context and the baggage across each call.
 *
 * In CI, the report goes to the summary of the job.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as z from "zod";
import { propagation } from "@opentelemetry/api";
import { contextValue, defineContextKeys, withContext } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client } from "../client/client.js";
import type { Transport } from "../client/types.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import { HttpServerTransport } from "../adapters/http/server/transport.js";
import { WebSocketTransport } from "../adapters/websocket/client/node.js";
import { WebSocketServerTransport } from "../adapters/websocket/server/transport.js";

const KEY = "request.id";
const TOKEN = "gate-token";

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The procedure `gate.run` starts it. */
let handler: (() => Promise<void>) | undefined;

const registry = createRegistry({
  name: "gate",
  procedures: [
    createProcedure()
      .path(["gate", "run"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: [] } })
      .handler(async () => {
        if (handler === undefined) throw new Error("no call of the gate is in progress");
        await handler();
        return 1;
      })
      .build(),
  ],
});

let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
let server: ProcedureServer;
const app = express();
const http = createServer(app);
const cleanups: Array<() => Promise<void> | void> = [];

beforeAll(async () => {
  defineContextKeys({ [KEY]: { cardinality: "high", propagate: "internal" } });
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  // The SDK stays, and its propagator goes: the setup of a process with an SDK and no propagator
  propagation.disable();
  // A caller with the token of the server is trusted, so its baggage comes in (C10)
  server = new ProcedureServer({ registry, token: TOKEN, interceptors: [tracingInterceptor({ onSpan: () => {} })] });
  server.registerFromRegistry();
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  const ws = new WebSocketServerTransport(server, { server: http, path: "/ws" });
  server.addTransport(ws);
  await server.start();
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  cleanups.push(async () => {
    await ws.stop();
    await server.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });
});

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  await telemetry?.shutdown();
});

/** This function makes a transport of the gate: one call of `gate.run` with a `Client` on `transport`. */
const viaClient = (name: string, transport: Transport): PropagationTransport => {
  const client = new Client(transport);
  cleanups.push(() => (transport as { close?: () => unknown }).close?.() as Promise<void> | void);
  return {
    name,
    call: async (run) => {
      handler = run;
      try {
        expect(await client.call({ service: "gate", operation: "run" }, {})).toBe(1);
      } finally {
        handler = undefined;
      }
    },
  };
};

describe("the propagation gate with an SDK and no registered propagator", () => {
  it("takes the context id and the trace from the client to the handler on HTTP and WebSocket, with the W3C fallback", async () => {
    // The setup has an SDK and no propagator: the registered propagator is the no-op propagator of the API
    expect(propagation.fields()).toEqual([]);
    const { port } = http.address() as AddressInfo;
    const report = await propagationGate({
      key: KEY,
      transports: [
        viaClient("http", new HttpTransport({ baseUrl: `http://127.0.0.1:${port}/api`, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })),
        viaClient("websocket", new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws?token=${TOKEN}`, heartbeat: { enabled: false } })),
      ],
      capture,
      withValue: (key, value, fn) => withContext({ [key]: value }, fn),
      readValue: (key) => contextValue(key),
    });
    const text = formatPropagationReport(report);
    if (process.env["GITHUB_STEP_SUMMARY"]) appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${text}\n\n`);
    expect(text).not.toMatch(/\| fail \|/);
    expect(report.lines.map((line) => [line.transport, line.verdict, line.faults])).toEqual([
      ["http", "pass", []],
      ["websocket", "pass", []],
    ]);
    expect(report.ok).toBe(true);
  });
});
