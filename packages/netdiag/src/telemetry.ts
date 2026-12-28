/**
 * The telemetry of the hand-written procedures of `@procedures/netdiag`, with the API of OpenTelemetry.
 *
 * - `netdiag.visitTarget` and `netdiag.tools.availability` start programs and send packets. Each call is one span of kind
 *   INTERNAL with the name of the procedure, and one point of the histogram `procedures.netdiag.duration`.
 * - The runner of the home gives the span `probe <id>` of each probe. This module adds `error.type` to that span. It
 *   starts no second span, so a reader counts each probe one time.
 * - Each run of a probe is one point of the histogram `procedures.netdiag.probe.duration`. The count of the points gives
 *   the rate, and the points with `error.type` give the errors.
 * - The visit of the home records the delay and the loss of the facts as the gauges `netdiag.*`.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link. A stop by
 *   the caller, a refusal and a tool that is not there are answers, and they give no record.
 * - No span, point or record has a host, an address or the text of an error. They can be private.
 * - With no SDK, the API does nothing.
 */

import { PROBE_ATTRIBUTES, type Probe } from "@mark1russell7/netdiag";
import { trace, type Attributes } from "@opentelemetry/api";
import { createProcedureTelemetry, OBSERVED_ATTRIBUTES, OBSERVED_DURATION_BUCKETS, type ProcedureTelemetry } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures of the network diagnosis. */
export const NETDIAG_SCOPE = "@procedures/netdiag";

/** The name of the histogram of the durations of the calls that start programs or send packets. */
export const NETDIAG_DURATION = "procedures.netdiag.duration";

/** The name of the histogram of the durations of the runs of the probes. */
export const NETDIAG_PROBE_DURATION = "procedures.netdiag.probe.duration";

/** The event name of the log record of a failure: of a call or of a probe. */
export const NETDIAG_FAILURE_EVENT = "procedures.netdiag.failure";

/** The names of the attributes that only the span of a visit has. */
export const NETDIAG_VISIT_ATTRIBUTES = {
  /** The count of the facts of the visit. */
  facts: "procedures.netdiag.visit.facts",
  /** The count of the problems of the visit. */
  problems: "procedures.netdiag.visit.problems",
} as const;

const telemetry: ProcedureTelemetry = createProcedureTelemetry({
  scope: NETDIAG_SCOPE,
  durationMetric: NETDIAG_DURATION,
  durationDescription: "The duration of each call of a procedure of the network diagnosis that starts programs or sends packets. The count gives the rate, and the points with error.type give the errors.",
  histograms: { [NETDIAG_PROBE_DURATION]: "The duration of each run of a probe. The count gives the rate, and the points with error.type give the errors." },
  buckets: OBSERVED_DURATION_BUCKETS,
  failureEvent: NETDIAG_FAILURE_EVENT,
  failureBody: (method, type) => `The procedure ${method} failed: ${type}`,
});

const { errorTypeOf, failureRecord, recordDuration, startedAt } = telemetry;

/**
 * This function observes one call of a procedure in an active span. It records the duration, and a log record for a
 * failure. The error goes to the caller.
 */
export const observed: ProcedureTelemetry["observed"] = telemetry.observed;

/**
 * This function gives the probe with its telemetry. The stage of a failure has the names of the home: `probe` for the
 * peers and the check of the tool, `run` and `parse`. Each error goes to the runner of the home, which gives the problem.
 */
export function observedProbe<I, R>(probe: Probe<I, R>): Probe<I, R> {
  const base: Attributes = { [PROBE_ATTRIBUTES.id]: probe.id, [PROBE_ATTRIBUTES.layer]: probe.layer, [PROBE_ATTRIBUTES.mode]: probe.mode };

  /** This function records the failure of a stage, and gives the class of the error. The active span is the span of the probe. */
  const failed = (stage: "probe" | "run" | "parse", error: unknown): string => {
    const type = errorTypeOf(error);
    trace.getActiveSpan()?.setAttribute(OBSERVED_ATTRIBUTES.errorType, type);
    failureRecord(`The probe ${probe.id} failed at the stage ${stage}: ${type}`, { ...base, [PROBE_ATTRIBUTES.stage]: stage, [OBSERVED_ATTRIBUTES.errorType]: type });
    return type;
  };
  const recorded = <T>(stage: "probe" | "parse", work: () => T): T => {
    try {
      return work();
    } catch (error) {
      failed(stage, error);
      throw error;
    }
  };

  return {
    ...probe,
    peers: (input) => recorded("probe", () => probe.peers(input)),
    parse: (raw, input) => recorded("parse", () => probe.parse(raw, input)),
    available: async (context) => {
      try {
        return await probe.available(context);
      } catch (error) {
        if (!context.signal.aborted) failed("probe", error);
        throw error;
      }
    },
    run: async (input, context) => {
      const started = startedAt();
      let point = base;
      try {
        return await probe.run(input, context);
      } catch (error) {
        // The caller stopped the visit. The runner of the home gives the status `aborted`, and that is not a failure.
        if (!context.signal.aborted) point = { ...base, [OBSERVED_ATTRIBUTES.errorType]: failed("run", error) };
        throw error;
      } finally {
        recordDuration(NETDIAG_PROBE_DURATION, started, point);
      }
    },
  };
}
