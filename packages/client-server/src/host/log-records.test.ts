/**
 * The gate of the log records of a host: each line of a call has the trace id and the span id of its
 * SERVER span, and the context keys `request.id` and `enduser.id` of otel-ts. The real SDK start of
 * otel-ts makes the records, so the test goes through the log bridge and its processors.
 */

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SpanKind } from "@opentelemetry/api";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createProcedure, createRegistry, LOCAL_CREDENTIALS, pathToMethod, type LogFields, type Logger, type LogLevel } from "@procedures/client";
import * as z from "zod";
import { createProcedureHost, type ProcedureHost, type ProcedureHostOptions } from "./index.js";
import { HOST_LOG_SCOPE, recordLogger } from "./log-records.js";

const EFFECTS = { reads: [], writes: [] };

const registry = createRegistry({
  name: "log-records",
  procedures: [
    createProcedure()
      .path(["notes", "crash"])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects: EFFECTS })
      .handler(async () => {
        throw new TypeError("x is undefined");
      })
      .build(),
    createProcedure()
      .path(["notes", "watch"])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects: EFFECTS })
      .handler((async () =>
        (async function* () {
          yield "one";
          throw new TypeError("the feed broke");
        })()) as never)
      .build(),
  ],
});

const TRACE = "4bf92f3577b34da6a3ce929d0e0e4736";
const TRACEPARENT = `00-${TRACE}-00f067aa0ba902b7-01`;

describe("the log records of a host", () => {
  const capture = captureTelemetry({ sdk: "external" });
  let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
  let hosts: ProcedureHost[] = [];
  let consoleError: ReturnType<typeof vi.spyOn>;
  let consoleLog: ReturnType<typeof vi.spyOn>;

  beforeAll(() => {
    telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  });

  beforeEach(() => {
    consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    consoleLog = vi.spyOn(console, "log").mockImplementation(() => undefined);
  });

  afterEach(async () => {
    for (const host of hosts) for (const part of [...host.parts].reverse()) await part.impl.close();
    hosts = [];
    vi.restoreAllMocks();
    await capture.reset();
  });

  afterAll(async () => {
    await telemetry?.shutdown();
  });

  const hostOf = (options: ProcedureHostOptions = {}): ProcedureHost => {
    const host = createProcedureHost({ registry, ...options });
    hosts.push(host);
    return host;
  };

  /** One call with the trace of its caller. The principal is `alice`. */
  const call = (host: ProcedureHost, operation: string, credentials = LOCAL_CREDENTIALS) =>
    host.server.handle({ id: "caller-chosen", method: pathToMethod(["notes", operation]), payload: {}, metadata: { traceparent: TRACEPARENT }, credentials });

  const asAlice: ProcedureHostOptions = { serverOptions: { authenticate: async () => ({ id: "alice", via: "cookie" }) } };

  const records = async () => (await capture.logRecords()).filter((record) => record.instrumentationScope.name === HOST_LOG_SCOPE);

  it("gives the record of a failed call the ids of its SERVER span and the keys of the call", async () => {
    await call(hostOf(asAlice), "crash");
    const span = (await capture.spans()).find((found) => found.kind === SpanKind.SERVER && found.name === "notes.crash");
    expect(span?.spanContext().traceId).toBe(TRACE);
    const [record, ...others] = await records();
    expect(others).toEqual([]);
    expect(record?.body).toBe("A handler failed");
    expect(record?.severityText).toBe("ERROR");
    expect(record?.spanContext).toMatchObject({ traceId: TRACE, spanId: span!.spanContext().spanId });
    expect(record?.attributes).toMatchObject({ "enduser.id": "alice", "rpc.method": "notes.crash", "exception.type": "TypeError", "exception.message": "x is undefined" });
    expect(record?.attributes["request.id"]).toBe(span?.attributes["request.id"]);
    expect(record?.attributes["request.id"]).toBeTypeOf("string");
    // The caller sees the failure, so the console gets no line, as before
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("gives the record of a stream that breaks the ids of its span", async () => {
    const response = await call(hostOf(asAlice), "watch");
    await expect((async () => {
      for await (const _item of response.stream!);
    })()).rejects.toThrow("the feed broke");
    const span = (await capture.spans()).find((found) => found.kind === SpanKind.SERVER && found.name === "notes.watch");
    const [record] = await records();
    expect(record?.spanContext).toMatchObject({ traceId: TRACE, spanId: span!.spanContext().spanId });
    expect(record?.attributes["request.id"]).toBe(span?.attributes["request.id"]);
  });

  it("keeps the console line of a hidden error, and makes one record of it", async () => {
    await call(hostOf({ serverOptions: { errors: { expose: "coded" } } }), "crash");
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect((await records()).map((record) => [record.body, record.spanContext?.traceId])).toEqual([["The error policy hid an error", TRACE]]);
  });

  it("makes a record of the line of a face, and the console keeps the line", async () => {
    hostOf({ faces: { ws: true } });
    expect(consoleLog.mock.calls).toEqual([["[websocket] WebSocket server listening on /ws"]]);
    expect((await records()).map((record) => [record.body, record.severityText, record.attributes])).toEqual([
      ["WebSocket server listening", "INFO", { "procedure.log.transport": "websocket", "procedure.log.path": "/ws" }],
    ]);
  });

  it("makes no record with a logger of the app or with `false`, and one record with `recordLogger(logger)`", async () => {
    const lines: Array<[LogLevel, string, LogFields]> = [];
    const app: Logger = { log: (...line) => lines.push(line) };
    await call(hostOf({ logger: app }), "crash");
    await call(hostOf({ logger: false }), "crash");
    expect(await records()).toEqual([]);
    expect(lines.map(([, message]) => message)).toEqual(["A handler failed"]);
    await call(hostOf({ logger: recordLogger(app) }), "crash");
    expect((await records()).map((record) => record.body)).toEqual(["A handler failed"]);
    expect(lines).toHaveLength(2);
  });
});
