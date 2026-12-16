/**
 * The tests of the app of a call in the telemetry. The SDK is the one of otel-ts, as in a service. The propagation gate
 * of `rigor-testkit` sends the name of an app over each transport, and examines the span, the log record and the metric of
 * the handler. The gate also sends each call on a broken copy of the transport, and that call must fail.
 */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MessageChannel } from "node:worker_threads";
import { SpanKind } from "@opentelemetry/api";
import { withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, localTransport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client, createProcedure, createRegistry, HttpTransport, pathToMethod, PortTransport, PURE_EFFECTS, type Transport } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import { ProcedureServer } from "@procedures/client/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { APP_NAME_KEY, appOfContext, asApp } from "./app-context.js";
import { AppsError } from "./errors.js";
import { appsModule } from "./module.js";
import { APPS_SCOPE } from "./telemetry.js";

const TOKEN = "gate-token";
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The procedure `gate.run` starts it. */
let handler: (() => Promise<void>) | undefined;

const gateRun = createProcedure()
  .path(["gate", "run"])
  .input(z.object({}))
  .output(z.string().nullable())
  .meta({ effects: PURE_EFFECTS })
  .handler(async () => {
    await handler?.();
    return appOfContext() ?? null;
  })
  .build();

const registry = createRegistry(appsModule, { name: "gate", procedures: [gateRun] });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
const cleanups: (() => Promise<void> | void)[] = [];
let baseUrl = "";
const channel = new MessageChannel();

beforeAll(async () => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  // A caller with the token of the server is trusted. A caller that `authenticate` accepts is not.
  const server = new ProcedureServer({ registry, token: TOKEN });
  server.registerFromRegistry();
  await server.start();
  const http = createServer((request, response) => void procedureHandler(server)(request, response));
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
  const worker = new PortTransport(channel.port1, { serve: server });
  cleanups.push(async () => {
    await worker.close();
    await server.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));
  });
});

beforeEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  channel.port1.close();
  channel.port2.close();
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
        await client.call(pathToMethod(["gate", "run"]), {});
      } finally {
        handler = undefined;
      }
    },
  };
};

const httpTransport = (): HttpTransport => new HttpTransport({ baseUrl, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } });

describe("the app of a call", () => {
  it("goes from the caller to the span and the log record of the handler on each transport, and to no metric", async () => {
    const report = await propagationGate({
      key: APP_NAME_KEY,
      transports: [localTransport(withInternalCall), viaClient("http", httpTransport()), viaClient("port", new PortTransport(channel.port2))],
      capture,
      withValue: (_key, app, run) => asApp(app, run),
      readValue: () => appOfContext(),
    });
    expect(report.lines, formatPropagationReport(report)).toEqual(["local", "http", "port"].map((transport) => ({ transport, verdict: "pass", faults: [] })));
    expect(report.ok).toBe(true);
  });

  it("is an attribute of each span of a call of the procedures apps.* over HTTP, and of no metric point", async () => {
    const client = new Client(httpTransport());
    await asApp("notes", () => client.call(pathToMethod(["apps", "rightsOfCall"]), { needs: { rights: ["tables.read"] }, callerRights: ["tables.read"] }));
    const spans = await capture.spans();
    expect(spans.some((span) => span.kind === SpanKind.CLIENT)).toBe(true);
    expect(spans.some((span) => span.instrumentationScope.name === APPS_SCOPE)).toBe(true);
    for (const span of spans) expect(span.attributes[APP_NAME_KEY], span.name).toBe("notes");
    for (const point of await capture.metricPoints()) expect(point.attributes).not.toHaveProperty([APP_NAME_KEY]);
  });

  it("is on no span of a call with no app", async () => {
    await new Client(httpTransport()).call(pathToMethod(["apps", "rightsOfCall"]), { needs: {}, callerRights: [] });
    const spans = await capture.spans();
    expect(spans.length).toBeGreaterThan(0);
    for (const span of spans) expect(span.attributes).not.toHaveProperty([APP_NAME_KEY]);
  });

  it("does not come from a caller that the server does not trust", async () => {
    /** This function sends one request with the name of an app in its baggage, and gives the app that the handler sees. */
    const appSeen = async (options: { readonly trustBaggage?: () => boolean }): Promise<unknown> => {
      const server = new ProcedureServer({ registry, ...options });
      server.registerFromRegistry();
      const response = await server.handle({ id: "1", method: pathToMethod(["gate", "run"]), payload: {}, metadata: { baggage: `${APP_NAME_KEY}=notes` } });
      expect(response).toMatchObject({ status: { type: "success" } });
      return response.payload;
    };
    expect(await appSeen({})).toBeNull();
    // The same request gives the name on a host that trusts the caller: thus the trust is the cause.
    expect(await appSeen({ trustBaggage: () => true })).toBe("notes");
  });

  it("is the inner app in a call of an app in an app, and then the outer app again", async () => {
    await asApp("notes", async () => {
      await asApp("tags", async () => {
        await Promise.resolve();
        expect(appOfContext()).toBe("tags");
      });
      expect(appOfContext()).toBe("notes");
    });
    expect(appOfContext()).toBeUndefined();
  });

  it.each(["", "Notes", "notes app", "a".repeat(65), "notes\n"])("refuses the bad name %j, does not run the call, and does not repeat the name", (name) => {
    let ran = false;
    const run = (): unknown => asApp(name, () => (ran = true));
    expect(run).toThrow(AppsError);
    expect(run).toThrow(expect.objectContaining({ code: "INVALID_APP_NAME" }));
    expect(ran).toBe(false);
  });
});
