/** The capture of the telemetry of the package, for one test file. The logger keeps the first provider of the process, so a file calls it one time. */
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry, type OwnSdkTelemetryCapture } from "@mark1russell7/rigor-testkit/otel";
import { afterAll, beforeAll, beforeEach } from "vitest";

/** One point of a metric with its value. A histogram has its count as the value. */
export interface Point {
  readonly name: string;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly value: number;
}

export interface CopilotCapture extends OwnSdkTelemetryCapture {
  /** This function collects the points since the last collection, with their values. */
  readonly points: () => Promise<Point[]>;
}

/** This function registers the capture for the tests of a file, and drops its records before each test. */
export function useTelemetry(): CopilotCapture {
  const capture = captureTelemetry();
  let unregister = (): void => undefined;
  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    unregister = capture.register();
  });
  beforeEach(() => capture.reset());
  afterAll(async () => {
    unregister();
    await capture.shutdown();
    context.disable();
  });
  const points = async (): Promise<Point[]> => {
    const { resourceMetrics } = await capture.metricReader.collect();
    return resourceMetrics.scopeMetrics.flatMap(({ metrics }) =>
      metrics.flatMap(({ descriptor, dataPoints }) => dataPoints.map(({ attributes, value }) => ({ name: descriptor.name, attributes, value: typeof value === "number" ? value : (value as { count: number }).count }))));
  };
  return Object.assign(capture, { points });
}
