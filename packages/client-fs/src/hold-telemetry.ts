/**
 * The telemetry of the waits for a root, with the API of OpenTelemetry.
 *
 * - Each wait is one point of the histogram `procedure.root_hold.wait.duration`, in seconds. The attribute
 *   `procedure.root_hold.outcome` has the end of the wait: `held`, `timeout` or `aborted`.
 * - A wait for another call is one span. A root that is free gives no span.
 * - Nothing has the path of the root.
 * - With no SDK, the API does nothing.
 */

import { context, metrics, SpanKind, SpanStatusCode, trace, type Histogram, type MeterProvider } from "@opentelemetry/api";
import type { RootHoldMode } from "./root-hold.js";

/** The name of the tracer and the meter of the waits for a root. */
export const ROOT_HOLD_SCOPE = "@procedures/fs/root-hold";

/** The name of the histogram of the waits for a root. */
export const ROOT_HOLD_WAIT = "procedure.root_hold.wait.duration";

/** The names of the attributes of the span and the point. */
export const ROOT_HOLD_ATTRIBUTES = {
  /** The end of the wait. */
  outcome: "procedure.root_hold.outcome",
  /** The mode of the hold: `shared` or `exclusive`. */
  mode: "procedure.root_hold.mode",
} as const;

/** The end of a wait: the call has its hold, the time limit ended the wait, or an abort ended it. */
export type HoldWaitEnd = "held" | "timeout" | "aborted";

/** The bucket boundaries of the histogram, in seconds: from 1 millisecond to 10 minutes. */
const WAIT_BUCKETS: readonly number[] = [0.001, 0.005, 0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600];

/** The histogram of each meter provider. A test or a host can replace the global provider. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the active meter provider. */
function waitHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(ROOT_HOLD_SCOPE).createHistogram(ROOT_HOLD_WAIT, {
      unit: "s",
      description: "The duration of each wait for a root, by the end of the wait.",
      advice: { explicitBucketBoundaries: [...WAIT_BUCKETS] },
    });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function starts the telemetry of one wait in the active context. The result ends it. `waited` makes the wait a span. */
export function startHoldWait(mode: RootHoldMode): (end: HoldWaitEnd, waited: boolean) => void {
  const parent = context.active();
  const startTime = Date.now();
  const start = performance.now();
  return (end, waited) => {
    const attributes = { [ROOT_HOLD_ATTRIBUTES.outcome]: end, [ROOT_HOLD_ATTRIBUTES.mode]: mode };
    if (waited) {
      const span = trace.getTracer(ROOT_HOLD_SCOPE).startSpan("root_hold.wait", { kind: SpanKind.INTERNAL, startTime, attributes }, parent);
      if (end === "timeout") span.setStatus({ code: SpanStatusCode.ERROR });
      span.end();
    }
    waitHistogram().record((performance.now() - start) / 1000, attributes, parent);
  };
}
