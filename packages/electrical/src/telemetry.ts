/**
 * The telemetry of the procedures `electrical.*`: a span and a duration histogram for each call, and a log record for each failure.
 *
 * - The spans, the metrics and the logs go through `@opentelemetry/api`. The host registers the providers, for example
 *   with `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - No attribute holds a value of a room file: an `id`, a name or a length is data of the caller.
 */

import type { Attributes } from "@opentelemetry/api";
import { createProcedureTelemetry } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures `electrical.*`. */
export const ELECTRICAL_SCOPE = "@procedures/electrical";

/** The histogram of the duration of each call of a procedure `electrical.*`, in seconds. */
export const ELECTRICAL_DURATION_METRIC = "electrical.call.duration";

/** The name of the event of the log record of a failure. */
export const ELECTRICAL_FAILURE_EVENT = "electrical.call.failure";

const telemetry = createProcedureTelemetry({
  scope: ELECTRICAL_SCOPE,
  durationMetric: ELECTRICAL_DURATION_METRIC,
  durationDescription: "The duration of a call of a procedure electrical.*",
  failureEvent: ELECTRICAL_FAILURE_EVENT,
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
  errorType: (error) => (error instanceof Error ? error.name : "_OTHER"),
});

/**
 * This function runs the handler of a procedure in an active span, and records its duration. A failure sets the status
 * ERROR on the span and emits one log record. Then the error goes to the caller.
 */
export const observed = <T>(method: string, run: (note: (attributes: Attributes) => void) => T | Promise<T>): Promise<T> => telemetry.observed(method, run);
