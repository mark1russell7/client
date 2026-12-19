/**
 * A program that registers a meter provider and no SDK of the traces records `rpc.client.call.duration` too.
 */

import { afterAll, beforeAll, expect, it } from "vitest";
import { metrics } from "@opentelemetry/api";
import { AggregationTemporality, InMemoryMetricExporter, MeterProvider, PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { Client } from "../client/client.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { CLIENT_CALL_DURATION } from "./call-metrics.js";

const exporter = new InMemoryMetricExporter(AggregationTemporality.CUMULATIVE);
const provider = new MeterProvider({ readers: [new PeriodicExportingMetricReader({ exporter, exportIntervalMillis: 3_600_000 })] });

beforeAll(() => {
  metrics.setGlobalMeterProvider(provider);
});

afterAll(async () => {
  metrics.disable();
  await provider.shutdown();
});

it("records a point for a try with no span", async () => {
  const sent: Array<Message<unknown>> = [];
  const transport: Transport = {
    name: "test",
    send: async function* <TRes>(message: Message<unknown>): AsyncIterable<ResponseItem<TRes>> {
      sent.push(message);
      yield { id: message.id, status: { type: "success", code: 200 }, payload: 1 as TRes, metadata: {} };
    } as Transport["send"],
    close: async () => undefined,
  };
  expect(await new Client(transport).call({ service: "test", operation: "read" }, {})).toBe(1);
  // No SDK of the traces: the try has no span, so the client wrote no trace context
  expect(sent.map((message) => message.metadata["traceparent"])).toEqual([undefined]);

  await provider.forceFlush();
  const points = exporter
    .getMetrics()
    .flatMap((resource) => resource.scopeMetrics.flatMap((scope) => scope.metrics))
    .filter((metric) => metric.descriptor.name === CLIENT_CALL_DURATION)
    .flatMap((metric) => metric.dataPoints.map((point) => point.attributes));
  expect(points).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.read", "rpc.status_code": "OK" }]);
});
