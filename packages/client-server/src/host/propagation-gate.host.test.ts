/**
 * The propagation gate of rigor-testkit on the hosts of `createProcedureHost()`, over two services.
 *
 * A caller calls the host `front` on one of its faces. The handler of `front` calls the host `back`,
 * as a service calls the next service. The handler of the gate runs in `back`. Thus a pass tells that
 * each id of the caller is on the records of each service of the call:
 *
 * - on the `SERVER` span of each host and on the `CLIENT` span of the outgoing call,
 * - on the log records of each handler,
 * - on no metric point, because each common context key has high cardinality.
 *
 * The gate runs for each key of `COMMON_CONTEXT_KEYS`. A new common key of otel-ts gets its gate with
 * no change of this file. A host with end users sets `enduser.id` and `request.id` itself, so these two
 * also have a gate with a caller that sends no id.
 *
 * The gate also sends each call with an outgoing call that drops the context. That call must fail.
 * In CI, the report goes to the summary of the job.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appendFileSync } from "node:fs";
import * as z from "zod";
import { context, logs, metrics, propagation, ROOT_CONTEXT, SpanKind } from "@opentelemetry/api";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { COMMON_CONTEXT_KEYS, contextValue, withContext, withInternalCall } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { formatPropagationReport, propagationGate, type PropagationReport, type PropagationTransport } from "@mark1russell7/rigor-testkit/propagation";
import { service, type Lifecycle, type ServiceBuilder } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { Client, HttpTransport, WebSocketTransport, createProcedure, createRegistry, hostPolicy, ms, seconds, type HostPolicy, type ProcedureRegistry, type Transport } from "@procedures/client";
import { mcpFace } from "@procedures/mcp-server";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "./index.js";

const TOKEN = "gate-token-0123456789";
const READS = { reads: [], writes: [] };

/** The common context keys of otel-ts. Each one gets the gate. */
const KEYS = [...COMMON_CONTEXT_KEYS.rules.keys()];

/** The log line that each handler writes */
const LINE = "a handler runs";

/** The counter of each handler. Its call gives each common key as an attribute, as a fault of a program does. */
const COUNTER = "gate.handler.calls";

/** This function writes the records of one handler: its log line and its count. */
function record(scope: string): void {
  logs.getLogger(scope).emit({ body: LINE });
  const ids = Object.fromEntries(KEYS.map((key) => [key, contextValue(key) ?? "none"]));
  metrics.getMeter(scope).createCounter(COUNTER).add(1, { ...ids, scope });
}

/** The capture of rigor-testkit. The SDK of otel-ts exports to it, as in a service. */
const capture = captureTelemetry({ sdk: "external" });

/** The handler of the gate for the call in progress. The procedure `gate.run` of `back` starts it. */
let handler: (() => Promise<void>) | undefined;

/** True while the outgoing call of `front` drops the context: the fault that the gate must find */
let dropsContext = false;

let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
const cleanups: Array<() => Promise<unknown> | unknown> = [];

/** The last service of the call: its procedure runs the handler of the gate. */
const backRegistry = (): ProcedureRegistry =>
  createRegistry({
    name: "gate-back",
    procedures: [
      createProcedure()
        .path(["gate", "run"])
        .input(z.object({}))
        .output(z.number())
        .meta({ description: "The end of one call of the gate", effects: READS })
        .handler(async () => {
          record("gate-back");
          await handler?.();
          return 1;
        })
        .build(),
    ],
  });

/** The first service of the call: its procedure calls `back` with the token of `back`. */
const frontRegistry = (back: Client): ProcedureRegistry =>
  createRegistry({
    name: "gate-front",
    procedures: [
      createProcedure()
        .path(["gate", "forward"])
        .input(z.object({}))
        .output(z.number())
        .meta({ description: "One call of the gate to the next service", effects: READS })
        .handler(async () => {
          record("gate-front");
          const send = (): Promise<number> => back.call({ service: "gate", operation: "run" }, {}) as Promise<number>;
          return dropsContext ? context.with(ROOT_CONTEXT, send) : send();
        })
        .build(),
    ],
  });

/** A service with short stages, as in the other tests of the host */
function serviceOf(name: string): ServiceBuilder {
  return service(name)
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(10))
    .phase("stop intake", ms(200))
    .phase("drain", ms(1000))
    .phase("close transports", ms(200))
    .phase("stop the poller", ms(100))
    .cooperativeWindow(ms(1000))
    .cooperativeFloor("none")
    .onRepeatSignal("ignore");
}

/** This function starts a host with the HTTP, WebSocket and MCP faces. It gives the address of a face. */
async function runHost(name: string, registry: ProcedureRegistry, policy: HostPolicy): Promise<(face: string) => string> {
  const host = createProcedureHost({
    name,
    registry,
    policy,
    faces: { http: true, ws: true, mcp: mcpFace({ serverInfo: { name, version: "0.0.0" } }) },
    listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }],
  });
  const life: Lifecycle = await host.declare(serviceOf(name)).run({ process: fakeProcess() });
  cleanups.push(async () => {
    await life.shutdown("the test ended");
    await life.done;
  });
  return (face) => host.info.endpoints().find((endpoint) => endpoint.type === face)!.address;
}

/** A client on a transport that the end of the tests closes */
function clientOn(transport: Transport): Client {
  cleanups.push(() => (transport as { close?: () => unknown }).close?.());
  return new Client({ transport, throwOnError: true });
}

const bearer = (token: string): { Authorization: string } => ({ Authorization: `Bearer ${token}` });

/** The hosts of the tests: `front` takes calls of a service with a token, and `edge` takes calls of end users. */
let front: (face: string) => string;
let edge: (face: string) => string;
let mcp: McpClient;

beforeAll(async () => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  const back = await runHost("gate-back", backRegistry(), hostPolicy({ token: TOKEN }));
  const registry = frontRegistry(clientOn(new HttpTransport({ baseUrl: back("http"), defaultHeaders: bearer(TOKEN) })));
  front = await runHost("gate-front", registry, hostPolicy({ token: TOKEN }));
  // The bearer of an end user is the id of the user here. A request with no user gets the refusal.
  edge = await runHost("gate-edge", registry, hostPolicy({ principalOf: (given) => (given.bearer === undefined ? undefined : { principal: { id: given.bearer, via: "session" } }) }));
  mcp = new McpClient({ name: "propagation-gate", version: "0" });
  await mcp.connect(new StreamableHTTPClientTransport(new URL(front("mcp")), { requestInit: { headers: bearer(TOKEN) } }) as never);
  cleanups.push(() => mcp.close());
});

afterAll(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup();
  await telemetry?.shutdown();
});

/** The spans of the two hosts and of the call between them, as `<kind> <procedure>`. Each call must record each one. */
const HOPS = [
  [SpanKind.SERVER, "gate.forward"],
  [SpanKind.CLIENT, "gate.run"],
  [SpanKind.SERVER, "gate.run"],
] as const;

/** This function gives the faults of the records of the two hosts: each span and each log line must have `key=value`. */
async function hopFaults(key: string, value: string | undefined): Promise<string[]> {
  const spans = await capture.spans();
  const lines = (await capture.logRecords()).filter((record) => record.body === LINE);
  const faults = HOPS.flatMap(([kind, name]) => {
    const found = spans.filter((span) => span.kind === kind && span.attributes["rpc.method"] === name);
    if (found.length !== 1) return [`${found.length} ${SpanKind[kind]} spans of ${name}, not 1`];
    return found[0]!.attributes[key] === value ? [] : [`the ${SpanKind[kind]} span of ${name} has ${key}=${String(found[0]!.attributes[key])}, not ${String(value)}`];
  });
  if (lines.length !== 2) faults.push(`${lines.length} log lines of the handlers, not 2`);
  for (const line of lines) {
    if (line.attributes[key] !== value) faults.push(`a log line of ${line.instrumentationScope.name} has ${key}=${String(line.attributes[key])}, not ${String(value)}`);
  }
  return faults;
}

/** This function makes a transport of the gate: one call with `send`, and then the check of the records of each hop. */
const twoHops = (name: string, key: string, send: () => Promise<unknown>): PropagationTransport => ({
  name,
  call: async (run) => {
    const value = contextValue(key);
    handler = run;
    try {
      await send();
    } finally {
      handler = undefined;
    }
    const faults = await hopFaults(key, value);
    if (faults.length > 0) throw new Error(faults.join(", "));
  },
});

/** The broken copy of a transport: the outgoing call of `front` drops the context. */
const droppingHop = (transport: PropagationTransport): PropagationTransport => ({
  name: `${transport.name} (the outgoing call drops the context)`,
  call: async (run) => {
    dropsContext = true;
    try {
      await transport.call!(run);
    } finally {
      dropsContext = false;
    }
  },
});

const forward = { service: "gate", operation: "forward" };

/** A tool call with the trace context in its `_meta` only: the HTTP request of the tool call has no context. */
async function callTool(): Promise<void> {
  const _meta: Record<string, string> = {};
  withInternalCall(() => propagation.inject(context.active(), _meta));
  const result = await context.with(ROOT_CONTEXT, () => mcp.callTool({ name: "gate.forward", arguments: {}, _meta }));
  if (result.isError === true) throw new Error(`the tool call of the gate failed: ${JSON.stringify(result.content)}`);
}

/** This function runs the gate of rigor-testkit with the context of otel-ts. */
const runGate = (key: string, transports: readonly PropagationTransport[], flip: ((transport: PropagationTransport) => PropagationTransport) | false): Promise<PropagationReport> =>
  propagationGate({
    key,
    transports,
    capture,
    flip,
    withValue: (name, value, fn) => withContext({ [name]: value }, fn),
    readValue: (name) => contextValue(name),
  });

/** This function writes a report to the summary of the CI job. */
function publish(report: PropagationReport): void {
  if (process.env["GITHUB_STEP_SUMMARY"]) appendFileSync(process.env["GITHUB_STEP_SUMMARY"], `${formatPropagationReport(report)}\n\n`);
}

const verdicts = (report: PropagationReport): unknown[] => report.lines.map((line) => [line.transport, line.verdict, line.faults]);

/** The transports of a service that calls `front` with the token, so its ids come in */
function serviceCalls(key: string): PropagationTransport[] {
  const http = clientOn(new HttpTransport({ baseUrl: front("http"), defaultHeaders: bearer(TOKEN) }));
  const ws = clientOn(new WebSocketTransport({ url: `${front("websocket")}?token=${TOKEN}`, heartbeat: { enabled: false }, reconnect: { enabled: false } }));
  return [twoHops("http", key, () => http.call(forward, {})), twoHops("websocket", key, () => ws.call(forward, {})), twoHops("mcp", key, callTool)];
}

describe("the propagation gate on the hosts of two services", () => {
  it("examines the common context keys of otel-ts", () => {
    expect(KEYS).toEqual(expect.arrayContaining(["enduser.id", "session.id", "request.id"]));
  });

  it.each(KEYS)("takes %s from the caller to each span, log record and outgoing call of the two services", async (key) => {
    const report = await runGate(key, serviceCalls(key), droppingHop);
    publish(report);
    expect(verdicts(report)).toEqual([
      ["http", "pass", []],
      ["websocket", "pass", []],
      ["mcp", "pass", []],
    ]);
  });

  it("fails, and names the hop, when an outgoing call drops the context", async () => {
    const report = await runGate("request.id", serviceCalls("request.id").map(droppingHop), false);
    expect(report.ok).toBe(false);
    for (const line of report.lines) {
      expect(line.verdict).toBe("fail");
      // The records of `front` keep the id. The outgoing call and `back` lose it.
      expect(line.faults.join()).not.toContain("SERVER span of gate.forward");
      expect(line.faults.join()).toContain("the CLIENT span of gate.run has request.id=undefined");
      expect(line.faults.join()).toMatch(/the SERVER span of gate\.run has request\.id=(?!gate-)/);
      expect(line.faults.join()).toContain("a log line of gate-back has request.id=");
    }
  });
});

describe("the ids that a host with end users sets", () => {
  /** A call of an end user. The context of the test sends no baggage, so only the host can set an id. */
  const userCall = (user: string): Promise<unknown> => {
    const client = clientOn(new HttpTransport({ baseUrl: edge("http"), defaultHeaders: bearer(user) }));
    return context.with(propagation.deleteBaggage(context.active()), () => client.call(forward, {}));
  };

  it("takes enduser.id from the check of the request to each record of the two services", async () => {
    const report = await runGate("enduser.id", [twoHops("http, end user", "enduser.id", () => userCall(contextValue("enduser.id") ?? "nobody"))], droppingHop);
    publish(report);
    expect(verdicts(report)).toEqual([["http, end user", "pass", []]]);
  });

  it("gives each call one request.id of its own, the same on each record of the two services", async () => {
    const ids: unknown[] = [];
    for (const user of ["alice", "bob"]) {
      await capture.reset();
      await userCall(user);
      const first = (await capture.spans()).find((span) => span.kind === SpanKind.SERVER && span.attributes["rpc.method"] === "gate.forward");
      const id = first?.attributes["request.id"] as string | undefined;
      expect(id).toMatch(/^[0-9a-f-]{32,36}$/);
      expect(await hopFaults("request.id", id)).toEqual([]);
      expect(await hopFaults("enduser.id", user)).toEqual([]);
      ids.push(id);
    }
    expect(new Set(ids).size).toBe(2);
  });

  it("gives no metric point a common context key", async () => {
    await capture.reset();
    await userCall("alice");
    const points = await capture.metricPoints();
    // The handlers of the two services counted, so the check is not empty
    expect(points.filter((point) => point.name === COUNTER).map((point) => point.attributes["scope"]).sort()).toEqual(["gate-back", "gate-front"]);
    expect(points.filter((point) => KEYS.some((key) => key in point.attributes))).toEqual([]);
  });
});
