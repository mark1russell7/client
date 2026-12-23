/** The capture of the signals of a test file, with one context manager. The file gets each signal of its own calls. */

import { afterAll, afterEach, beforeAll } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { APPS_SCOPE } from "../src/telemetry.js";

/** This function starts a capture for the test file that calls it. The capture is empty before each test. */
export function captureOfFile(): { readonly capture: ReturnType<typeof captureTelemetry>; readonly appSpans: () => Promise<Awaited<ReturnType<ReturnType<typeof captureTelemetry>["spans"]>>> } {
  const capture = captureTelemetry();
  let unregister: () => void = () => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  afterEach(async () => {
    await capture.reset();
  });
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });
  return { capture, appSpans: async () => (await capture.spans()).filter((span) => span.instrumentationScope.name === APPS_SCOPE) };
}

/** This function gives the text of each signal: the spans, the log records and the points of the metrics. A collection takes the points. */
export async function textOfSignals(capture: ReturnType<typeof captureTelemetry>): Promise<string> {
  const spans = (await capture.spans()).map((span) => [span.name, span.attributes, span.events, span.status]);
  const records = (await capture.logRecords()).map((record) => [record.body, record.attributes]);
  const { resourceMetrics } = await capture.metricReader.collect();
  const points = resourceMetrics.scopeMetrics.flatMap(({ metrics }) => metrics.map((metric) => [metric.descriptor.name, metric.dataPoints.map((point) => point.attributes)]));
  return JSON.stringify([spans, records, points]);
}
