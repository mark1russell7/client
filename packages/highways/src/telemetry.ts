/**
 * The telemetry of the hand-written procedures `highways.*`: a span and a duration point for each call, and a log record
 * for each failure. The library `@mark1russell7/highways` has no telemetry: its functions stay plain.
 *
 * - The spans, the metrics and the logs go through `@opentelemetry/api`. The host registers the providers, for example
 *   with `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - An attribute holds the key of a strategy, the name of a family or a count. It holds no value of a graph, because an
 *   id is data of the caller.
 */

import { createProcedureTelemetry, type ProcedureTelemetry } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures `highways.*`. */
export const HIGHWAYS_SCOPE = "@procedures/highways";

/** The histogram of the duration of each call of a hand-written procedure `highways.*`, in seconds. */
export const HIGHWAYS_DURATION_METRIC = "highways.call.duration";

/** The name of the event of the log record of a failure. */
export const HIGHWAYS_FAILURE_EVENT = "highways.call.failure";

/** The attributes of the span of a call. */
export const HIGHWAYS_ATTRIBUTES = {
  /** The key of the strategy, for example `router/shared`. A key that the library does not have is not an attribute. */
  strategy: "highways.strategy",
  /** The name of the family of a generated board. */
  family: "highways.family",
  /** The count of the boxes of the graph. */
  boxes: "highways.boxes",
  /** The count of the edges of the graph. */
  edges: "highways.edges",
  /** The count of the routes of the result. */
  routes: "highways.routes",
} as const;

/** The telemetry of the hand-written procedures. */
export const telemetry: ProcedureTelemetry = createProcedureTelemetry({
  scope: HIGHWAYS_SCOPE,
  durationMetric: HIGHWAYS_DURATION_METRIC,
  durationDescription: "The duration of a call of a hand-written procedure highways.*",
  failureEvent: HIGHWAYS_FAILURE_EVENT,
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
});
