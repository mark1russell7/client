/**
 * The metrics of the calls of a procedures host: with the defaults of `createProcedureHost()`, each call that a
 * face serves is a point of `rpc.server.call.duration`. A call that a handler sends to another server is a point
 * of `rpc.client.call.duration`. This test reads the two histograms through the HTTP, WebSocket and MCP faces.
 *
 * The gate of the keys: each point has the procedure and the status of its call, and only keys of a closed list of
 * low cardinality. Thus a user id, a request id or an address of a client on a point fails it.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { service, type Lifecycle } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, HttpTransport, WebSocketTransport, createProcedure, createRegistry, ms, seconds, type Transport } from "@procedures/client";
import { mcpFace } from "@procedures/mcp-server";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "./index.js";

const READS = { reads: [], writes: [] };
const SERVER = "rpc.server.call.duration";
const CLIENT = "rpc.client.call.duration";

/** The keys that a point of the two histograms can have: each has one value for each procedure, status or server */
const POINT_KEYS: ReadonlySet<string> = new Set(["rpc.system.name", "rpc.method", "rpc.status_code", "error.type", "server.address", "server.port", "service.version"]);
/** The keys that each point has */
const REQUIRED_KEYS = ["rpc.system.name", "rpc.method", "rpc.status_code"] as const;

const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
let life: Lifecycle | undefined;
let address: (face: string) => string;
const cleanups: Array<() => unknown> = [];

/** A client of this process on a transport of the host */
const clientOn = (transport: Transport): Client => {
  cleanups.push(() => (transport as { close?: () => unknown }).close?.());
  return new Client({ transport, throwOnError: true });
};

/** `test.forward` sends `test.read` to the same host over HTTP, as a call to another service */
const registry = createRegistry({
  name: "host-call-metrics",
  procedures: [
    createProcedure().path(["test", "read"]).input(z.object({})).output(z.number()).meta({ description: "Gives 7", effects: READS }).handler(async () => 7).build(),
    createProcedure()
      .path(["test", "forward"])
      .input(z.object({}))
      .output(z.number())
      .meta({ description: "Sends test.read to the next service", effects: READS })
      .handler(async (): Promise<number> => next.call({ service: "test", operation: "read" }, {}) as Promise<number>)
      .build(),
    createProcedure()
      .path(["test", "fails"])
      .input(z.object({}))
      .output(z.number())
      .meta({ description: "Always fails", effects: READS })
      .handler(async () => {
        throw new RangeError("no value");
      })
      .build(),
  ],
});

let next: Client;

beforeAll(async () => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  const host = createProcedureHost({
    name: "call-metrics",
    registry,
    faces: { http: true, ws: true, mcp: mcpFace({ serverInfo: { name: "call-metrics", version: "0.0.0" } }) },
    listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }],
  });
  life = await host
    .declare(
      service("call-metrics")
        .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
        .liveness({ type: "window", failAfter: seconds(45) })
        .startup(seconds(10))
        .phase("stop intake", ms(200))
        .phase("drain", ms(1000))
        .phase("close transports", ms(200))
        .phase("stop the poller", ms(100))
        .cooperativeWindow(ms(1000))
        .cooperativeFloor("none")
        .onRepeatSignal("ignore"),
    )
    .run({ process: fakeProcess() });
  address = (face) => host.info.endpoints().find((endpoint) => endpoint.type === face)!.address;
  next = clientOn(new HttpTransport({ baseUrl: address("http") }));
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  await life?.shutdown("the test ended");
  await life?.done;
  await telemetry?.shutdown();
});

/**
 * The points of the two histograms since the last read, each as `<procedure> <status>`, in order. One read gives
 * both: the capture collects with the delta temporality.
 */
const points = async (): Promise<{ served: string[]; sent: string[] }> => {
  const all = await capture.metricPoints();
  const of = (name: string): string[] =>
    all
      .filter((point) => point.name === name)
      .map((point) => `${String(point.attributes["rpc.method"])} ${String(point.attributes["rpc.status_code"])}`)
      .sort();
  return { served: of(SERVER), sent: of(CLIENT) };
};

describe("the metrics of the calls of a host", () => {
  it.each(["http", "websocket"])("records each call of the %s face on the server and on the client", async (face) => {
    const client = clientOn(face === "http" ? new HttpTransport({ baseUrl: address("http") }) : new WebSocketTransport({ url: address("websocket"), heartbeat: { enabled: false }, reconnect: { enabled: false } }));
    expect(await client.call({ service: "test", operation: "read" }, {})).toBe(7);
    await expect(client.call({ service: "test", operation: "fails" }, {})).rejects.toThrow();
    const { served, sent } = await points();
    expect(served.map((point) => point.split(" ")[0])).toEqual(["test.fails", "test.read"]);
    expect(served[0]).not.toContain(" OK");
    expect(served[1]).toBe("test.read OK");
    expect(sent.map((point) => point.split(" ")[0])).toEqual(["test.fails", "test.read"]);
    expect(sent[1]).toBe("test.read OK");
  });

  it("records the call that a handler sends to another server", async () => {
    const client = clientOn(new HttpTransport({ baseUrl: address("http") }));
    expect(await client.call({ service: "test", operation: "forward" }, {})).toBe(7);
    expect(await points()).toEqual({ served: ["test.forward OK", "test.read OK"], sent: ["test.forward OK", "test.read OK"] });
  });

  it("records a tool call of the MCP face on the server", async () => {
    const mcp = new McpClient({ name: "call-metrics", version: "0" });
    await mcp.connect(new StreamableHTTPClientTransport(new URL(address("mcp"))) as never);
    try {
      const result = await mcp.callTool({ name: "test.read", arguments: {} });
      expect(result.isError).not.toBe(true);
    } finally {
      await mcp.close();
    }
    expect(await points()).toEqual({ served: ["test.read OK"], sent: [] });
  });

  it("gives each point the procedure and the status of its call, and only keys of low cardinality, on each face", async () => {
    const http = clientOn(new HttpTransport({ baseUrl: address("http") }));
    const ws = clientOn(new WebSocketTransport({ url: address("websocket"), heartbeat: { enabled: false }, reconnect: { enabled: false } }));
    for (const client of [http, ws]) {
      expect(await client.call({ service: "test", operation: "forward" }, {})).toBe(7);
      await expect(client.call({ service: "test", operation: "fails" }, {})).rejects.toThrow();
    }
    const mcp = new McpClient({ name: "call-metrics", version: "0" });
    await mcp.connect(new StreamableHTTPClientTransport(new URL(address("mcp"))) as never);
    try {
      await mcp.callTool({ name: "test.read", arguments: {} });
      await mcp.callTool({ name: "test.fails", arguments: {} });
    } finally {
      await mcp.close();
    }

    const read = (await capture.metricPoints()).filter((point) => point.name === SERVER || point.name === CLIENT);
    const methods = (name: string): string[] => [...new Set(read.filter((point) => point.name === name).map((point) => String(point.attributes["rpc.method"])))].sort();
    expect(methods(SERVER)).toEqual(["test.fails", "test.forward", "test.read"]);
    expect(methods(CLIENT)).toEqual(["test.fails", "test.forward", "test.read"]);
    const faults = read.flatMap((point) => [
      ...Object.keys(point.attributes)
        .filter((key) => !POINT_KEYS.has(key))
        .map((key) => `${point.name} ${String(point.attributes["rpc.method"])}: the key ${key} is not of low cardinality`),
      ...REQUIRED_KEYS.filter((key) => point.attributes[key] === undefined).map((key) => `${point.name} ${String(point.attributes["rpc.method"])}: no ${key}`),
    ]);
    expect(faults).toEqual([]);
    const statuses = new Set(read.map((point) => `${point.name} ${String(point.attributes["rpc.method"])} ${String(point.attributes["rpc.status_code"])}`));
    expect(statuses).toContain(`${SERVER} test.read OK`);
    expect([...statuses].some((status) => status.startsWith(`${SERVER} test.fails `) && !status.endsWith(" OK"))).toBe(true);
    expect(read.filter((point) => point.name === CLIENT).every((point) => typeof point.attributes["server.address"] === "string")).toBe(true);
  });
});
