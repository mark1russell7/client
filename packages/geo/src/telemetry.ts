/**
 * The telemetry of the procedures of this package that use the network.
 *
 * - Each call gives one INTERNAL span with the name of the procedure and one point of `GEO_DURATION_METRIC`. The count of the points gives
 *   the rate, and the points with `error.type` give the errors. A failure gives one log record with the trace link and no message.
 * - Each request gives one point of `GEO_REQUEST_METRIC`, with the host and the status, and one point of `GEO_WAIT_METRIC`: the time in the
 *   queue and in the rest of the host. The CLIENT span of a request comes from `polite-crawler`.
 * - No attribute holds a query, an address, a point or a text of a server.
 */

import { createProcedureTelemetry, errorTypeOf, type ProcedureTelemetry } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of this package. */
export const GEO_SCOPE = "@procedures/geo";

/** The histogram of the duration of each call of a procedure that uses the network, in seconds. */
export const GEO_DURATION_METRIC = "geo.call.duration";

/** The histogram of the duration of each request to a server, in seconds, with no time of the queue. */
export const GEO_REQUEST_METRIC = "geo.request.duration";

/** The histogram of the time that each request waits for its host, in seconds. A host that the pace stops shows here and in the errors. */
export const GEO_WAIT_METRIC = "geo.request.wait.duration";

/** The name of the event of the log record of a failed call. */
export const GEO_FAILURE_EVENT = "geo.call.failure";

/** This function gives the `error.type` of an error: the kind of a failure of a feed, else the code or the class of the error. */
function geoErrorType(error: unknown): string {
  const { kind } = (error ?? {}) as { readonly kind?: unknown };
  return error instanceof Error && error.name === "HazardFeedError" && typeof kind === "string" ? kind : errorTypeOf(error);
}

export const geoTelemetry: ProcedureTelemetry = createProcedureTelemetry({
  scope: GEO_SCOPE,
  durationMetric: GEO_DURATION_METRIC,
  durationDescription: "The duration of a call of a procedure geo.* that uses the network",
  histograms: {
    [GEO_REQUEST_METRIC]: "The duration of a request to a map server, with no time of the queue",
    [GEO_WAIT_METRIC]: "The time that a request waits for the pace of its host",
  },
  buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30, 60, 120, 300, 600],
  failureEvent: GEO_FAILURE_EVENT,
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
  errorType: geoErrorType,
});
