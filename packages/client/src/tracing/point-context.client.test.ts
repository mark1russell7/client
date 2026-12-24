/**
 * The context of each point of the call metrics. An SDK with exemplars reads the trace and the span of a point from
 * its context. Thus the id of one call goes to an exemplar, and no attribute of the point has it.
 * The gate reads the context that each instrument gets, because the SDK of today keeps no exemplar.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { metrics, SpanKind, trace } from "@opentelemetry/api";
import type { Attributes, Context, Meter, MeterProvider } from "@opentelemetry/api";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client } from "../client/client.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { IDEMPOTENCY_KEY_METADATA } from "../procedures/idempotency.js";
import { LocalTransport } from "../adapters/local/client/transport.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { pathToMethod } from "../server/method.js";
import { CALL_DEPTH, CALL_DURATION, CLIENT_CALL_DURATION, HANDLER_DURATION, IDEMPOTENCY_HITS } from "./call-metrics.js";

const READS = { effects: { reads: [], writes: [] } };

const registry = createRegistry({
  name: "point-context",
  procedures: [
    createProcedure().path(["point", "read"]).input(z.object({})).output(z.number()).meta(READS).handler(async () => 1).build(),
    createProcedure()
      .path(["point", "fails"])
      .input(z.object({}))
      .output(z.number())
      .meta(READS)
      .handler(async () => {
        throw Object.assign(new Error("the handler failed"), { code: "CONFLICT" });
      })
      .build(),
    createProcedure()
      .path(["point", "write"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: ["point"] } })
      .handler(async () => 1)
      .build(),
  ],
});

interface Point {
  readonly name: string;
  readonly attributes: Attributes;
  /** The id of the span in the context of the point, or undefined */
  readonly spanId: string | undefined;
}

const points: Point[] = [];
const keep = (name: string) => (_value: number, attributes: Attributes = {}, from?: Context): void => {
  points.push({ name, attributes, spanId: from && trace.getSpanContext(from)?.spanId });
};
/** A meter provider that keeps each point with the span of its context */
const provider: MeterProvider = {
  getMeter: () => ({ createHistogram: (name: string) => ({ record: keep(name) }), createCounter: (name: string) => ({ add: keep(name) }) }) as unknown as Meter,
};

const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;

beforeAll(() => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
  metrics.disable();
  metrics.setGlobalMeterProvider(provider);
});

afterEach(async () => {
  points.length = 0;
  await capture.reset();
});

afterAll(async () => {
  metrics.disable();
  await telemetry?.shutdown();
});

/** The span ids of the points of the metric `name` */
const idsOf = (name: string): Array<string | undefined> => points.filter((point) => point.name === name).map((point) => point.spanId);
/** The ids of the spans of the kind `kind` */
const spansOf = async (kind: SpanKind): Promise<string[]> => (await capture.spans()).filter((span) => span.kind === kind).map((span) => span.spanContext().spanId);

const clientOf = (): Client => new Client(new LocalTransport({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));

describe("the context of a point of a call", () => {
  it.each(["read", "fails"])("has the span of the call on each side, for the operation %s", async (operation) => {
    await clientOf()
      .call({ service: "point", operation }, {})
      .catch(() => undefined);
    const server = await spansOf(SpanKind.SERVER);
    const client = await spansOf(SpanKind.CLIENT);
    expect(server).toHaveLength(1);
    expect(client).toHaveLength(1);
    expect(idsOf(CLIENT_CALL_DURATION)).toEqual(client);
    expect(idsOf(HANDLER_DURATION)).toEqual(server);
    expect(idsOf(CALL_DURATION)).toEqual(server);
    expect(idsOf(CALL_DEPTH)).toEqual(server);
    // The ids are in the context only
    const values = points.flatMap((point) => Object.values(point.attributes));
    for (const id of [...server, ...client]) expect(values).not.toContain(id);
  });

  it("has the own span of a repeat of a keyed call", async () => {
    const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
    server.registerFromRegistry();
    await server.start();
    try {
      for (const id of ["1", "2"]) {
        await server.handle({ id, method: pathToMethod(["point", "write"]), payload: {}, metadata: { [IDEMPOTENCY_KEY_METADATA]: "k-1" } });
      }
    } finally {
      await server.stop();
    }
    const spans = await spansOf(SpanKind.SERVER);
    expect(spans).toHaveLength(2);
    expect(idsOf(IDEMPOTENCY_HITS)).toHaveLength(1);
    expect([...idsOf(CALL_DURATION)].sort()).toEqual([...spans].sort());
  });
});
