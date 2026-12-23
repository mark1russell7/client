// The propagation gate of rigor-testkit on the copilot: one context id goes from the caller of `copilot.say` to the work of the host for
// the question, and to the model. The gate also sends each call on a broken copy of each transport, and that call must fail.
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { contextValue, withContext } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, propagationGate, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { Client, createRegistry, defineModule, HttpTransport, pathToMethod } from "@procedures/client";
import { procedureHandler } from "@procedures/client/node";
import { ProcedureServer } from "@procedures/client/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PAT, workshopInterceptor } from "../test/sample-app.js";
import { all, sampleHost } from "../test/sample-host.js";

const KEY = "request.id";
const TOKEN = "gate-token";
const capture = captureTelemetry({ sdk: "external" });

/** The work of the gate for the call in progress, at one of the two places. */
let work: { readonly place: "host" | "model"; readonly run: () => Promise<void> } | undefined;
const at = async (place: "host" | "model"): Promise<void> => (work?.place === place ? work.run() : undefined);

const host = sampleHost({
  blocks: async () => {
    await at("host");
    return [];
  },
  answer: async function* () {
    await at("model");
    yield { type: "text", text: "Hello." };
  },
});
const cleanups: (() => Promise<void> | void)[] = [];
let baseUrl = "";

beforeAll(async () => {
  const telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  // A caller with the token of the server is trusted, so its baggage goes to the handler.
  const server = new ProcedureServer({ registry: createRegistry(defineModule("workshop", host.procedures)), interceptors: [workshopInterceptor(host.shop)], token: TOKEN });
  server.registerFromRegistry();
  await server.start();
  const handler = procedureHandler(server);
  const http = createServer((request, response) => void handler(request, response));
  await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
  baseUrl = `http://127.0.0.1:${String((http.address() as AddressInfo).port)}/api`;
  cleanups.push(
    async () => {
      await telemetry.shutdown();
    },
    async () => {
      await host.copilot.stop();
      await server.stop();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  );
});
beforeEach(() => capture.reset());
afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
});

/** This function makes a transport of the gate: one question whose work runs at `place`. */
const asking = (name: string, place: "host" | "model", ask: () => Promise<AsyncIterable<unknown>>): PropagationTransport => ({
  name: `${name}, ${place}`,
  call: async (run) => {
    work = { place, run };
    try {
      await all(await ask());
    } finally {
      work = undefined;
    }
  },
});

describe("the context of a question", () => {
  it("goes from the caller to the work of the host and to the model, in process and over HTTP", async () => {
    const local = (): Promise<AsyncIterable<unknown>> => host.say({ text: "Hello" }, PAT);
    const overHttp = async (): Promise<AsyncIterable<unknown>> => new Client(new HttpTransport({ baseUrl, defaultHeaders: { Authorization: `Bearer ${TOKEN}` } })).stream(pathToMethod(["copilot", "say"]), { text: "Hello" });
    const places = ["host", "model"] as const;
    const transports = [...places.map((place) => asking("local", place, local)), ...places.map((place) => asking("http", place, overHttp))];
    const report = await propagationGate({
      key: KEY, transports, capture,
      withValue: (key, value, run) => withContext({ [key]: value }, run),
      readValue: (key) => contextValue(key),
    });
    expect(report.lines, formatPropagationReport(report)).toEqual(transports.map(({ name }) => ({ transport: name, verdict: "pass", faults: [] })));
    expect(report.ok).toBe(true);
  });
});
