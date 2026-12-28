/**
 * The telemetry of the hand-written procedures of `@procedures/netdiag`, with the API of OpenTelemetry.
 *
 * - `netdiag.visitTarget` and `netdiag.tools.availability` start programs and send packets. Each call is one span of kind
 *   INTERNAL with the name of the procedure, and one point of the histogram `procedures.netdiag.duration`.
 * - The runner of the home gives the span `probe <id>` of each probe. This module adds `error.type` to that span. It
 *   starts no second span with that name, so a reader counts each probe one time.
 * - The run of an active probe is a call to a peer. It is a child span `send <id>` of kind CLIENT, because the home gives
 *   its span the kind INTERNAL.
 * - Each run of a probe, and each failure at another stage, is one point of the histogram `procedures.netdiag.probe.duration`.
 *   The count of the points gives the rate, and the points with `error.type` give the errors. They also have the stage.
 * - The visit of the home records the delay and the loss of the facts as the gauges `netdiag.*`.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link. A refusal
 *   and a tool that is not there are answers, and they give no record.
 * - A stop by the caller is not a failure. It gives no record and no `error.type`. The point of the call has the outcome
 *   `aborted`, and the point of the probe has the status `aborted`.
 * - No span, point or record has a host, an address or the text of an error. They can be private.
 * - With no SDK, the API does nothing.
 */

import { PROBE_ATTRIBUTES, type Probe } from "@mark1russell7/netdiag";
import { SpanKind, SpanStatusCode, trace, type Attributes } from "@opentelemetry/api";
import { createProcedureTelemetry, OBSERVED_ATTRIBUTES, OBSERVED_DURATION_BUCKETS, type ProcedureTelemetry } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures of the network diagnosis. */
export const NETDIAG_SCOPE = "@procedures/netdiag";

/** The name of the histogram of the durations of the calls that start programs or send packets. */
export const NETDIAG_DURATION = "procedures.netdiag.duration";

/** The name of the histogram of the durations of the runs of the probes. */
export const NETDIAG_PROBE_DURATION = "procedures.netdiag.probe.duration";

/** The event name of the log record of a failure: of a call or of a probe. */
export const NETDIAG_FAILURE_EVENT = "procedures.netdiag.failure";

/** The name of the attribute of the outcome of a call: `ok`, `error` or `aborted`. */
export const NETDIAG_OUTCOME = "procedures.netdiag.outcome";

/** The start of the name of the span of the packets of an active probe. The id of the probe comes after it. */
export const NETDIAG_SEND_SPAN = "send";

/** The value of `error.type` for a probe that breaks the contract of the home, for example with a fact of a kind that it does not declare. */
export const NETDIAG_CONTRACT_ERROR = "probe_contract";

/** The names of the attributes that only the span of a visit has. */
export const NETDIAG_VISIT_ATTRIBUTES = {
  /** The count of the facts of the visit. */
  facts: "procedures.netdiag.visit.facts",
  /** The count of the problems of the visit. */
  problems: "procedures.netdiag.visit.problems",
} as const;

type Outcome = "ok" | "error" | "aborted";

const telemetry: ProcedureTelemetry<Outcome> = createProcedureTelemetry<Outcome>({
  scope: NETDIAG_SCOPE,
  durationMetric: NETDIAG_DURATION,
  durationDescription: "The duration of each call of a procedure of the network diagnosis that starts programs or sends packets. The count gives the rate, and the points with error.type give the errors.",
  histograms: { [NETDIAG_PROBE_DURATION]: "The duration of each run of a probe, with the parse of its output. The count gives the rate, and the points with error.type give the errors, with their stage." },
  buckets: OBSERVED_DURATION_BUCKETS,
  failureEvent: NETDIAG_FAILURE_EVENT,
  failureBody: (method, type) => `The procedure ${method} failed: ${type}`,
  outcomeAttribute: NETDIAG_OUTCOME,
});

const { errorTypeOf, failureRecord, recordDuration, startedAt } = telemetry;

/** The end of a call that is not a failure: its value, or the error of a stop by the caller. A call can give a value after a stop. */
type Ended<T> = { readonly outcome: "ok" | "aborted"; readonly value: T } | { readonly outcome: "aborted"; readonly error: unknown };

/**
 * This function observes one call of a procedure in an active span. It records the duration, and a log record for a
 * failure. Each end after a stop of `signal` gives the outcome `aborted` and no record: a visit gives the steps that it has.
 * Each error goes to the caller.
 */
export async function observed<T>(method: string, signal: AbortSignal | undefined, run: (note: (attributes: Attributes) => void) => Promise<T>): Promise<T> {
  const ended = await telemetry.observed<Ended<T>>(
    method,
    async (note) => {
      try {
        const value = await run(note);
        return { outcome: signal?.aborted === true ? "aborted" : "ok", value };
      } catch (error) {
        if (signal?.aborted !== true) throw error;
        return { outcome: "aborted", error };
      }
    },
    ({ outcome }) => ({ outcome }),
  );
  if ("error" in ended) throw ended.error;
  return ended.value;
}

/** This function sends the packets of an active probe in a span of kind CLIENT. The error goes to the caller. */
function sent<T>(id: string, attributes: Attributes, signal: AbortSignal, work: () => Promise<T>): Promise<T> {
  return trace.getTracer(NETDIAG_SCOPE).startActiveSpan(`${NETDIAG_SEND_SPAN} ${id}`, { kind: SpanKind.CLIENT, attributes }, async (span) => {
    try {
      return await work();
    } catch (error) {
      if (!signal.aborted) {
        const type = errorTypeOf(error);
        span.setAttribute(OBSERVED_ATTRIBUTES.errorType, type);
        span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      }
      throw error;
    } finally {
      span.end();
    }
  });
}

/**
 * This function gives the probe with its telemetry. The stage of a failure has the names of the home: `probe` for the
 * peers and the check of the tool, `run` and `parse`. Each error goes to the runner of the home, which gives the problem.
 *
 * The runner also refuses peers and facts that break the contract of a probe, and it throws no error for them. So this
 * function examines the same rules, and records such a failure with the class `NETDIAG_CONTRACT_ERROR`.
 *
 * The probe has the start time of one run. So each visit makes its own probes, and it starts them one after the other.
 */
export function observedProbe<I, R>(probe: Probe<I, R>): Probe<I, R> {
  const base: Attributes = { [PROBE_ATTRIBUTES.id]: probe.id, [PROBE_ATTRIBUTES.layer]: probe.layer, [PROBE_ATTRIBUTES.mode]: probe.mode };
  let started = 0;

  /** This function records the failure of a stage: on the active span, which is the span of the probe, as a log record and as a point. */
  const failed = (stage: "probe" | "run" | "parse", type: string): void => {
    const failure: Attributes = { ...base, [PROBE_ATTRIBUTES.stage]: stage, [OBSERVED_ATTRIBUTES.errorType]: type };
    trace.getActiveSpan()?.setAttribute(OBSERVED_ATTRIBUTES.errorType, type);
    failureRecord(`The probe ${probe.id} failed at the stage ${stage}: ${type}`, failure);
    recordDuration(NETDIAG_PROBE_DURATION, started, failure);
  };
  /** This function gives the value of a stage, and tells if the value keeps the contract. The check can throw too, for a fact with a wrong form. */
  const checked = <T>(stage: "probe" | "parse", work: () => T, keepsContract: (value: T) => boolean): { readonly value: T; readonly kept: boolean } => {
    try {
      const value = work();
      const kept = keepsContract(value);
      if (!kept) failed(stage, NETDIAG_CONTRACT_ERROR);
      return { value, kept };
    } catch (error) {
      failed(stage, errorTypeOf(error));
      throw error;
    }
  };

  return {
    ...probe,
    // An active probe has peers, and a passive probe has none
    peers: (input) => {
      started = startedAt();
      return checked(
        "probe",
        () => probe.peers(input),
        (peers) => peers.length > 0 === (probe.mode === "active"),
      ).value;
    },
    available: async (context) => {
      try {
        return await probe.available(context);
      } catch (error) {
        // The runner reads the signal after this answer, and it gives the status `aborted`. An error gives the status `failed`.
        if (context.signal.aborted) return { available: true };
        failed("probe", errorTypeOf(error));
        throw error;
      }
    },
    run: async (input, context) => {
      started = startedAt();
      const run = (): Promise<R> => probe.run(input, context);
      try {
        return await (probe.mode === "active" ? sent(probe.id, base, context.signal, run) : run());
      } catch (error) {
        // The caller stopped the visit. The runner of the home gives the status `aborted`, and that is not a failure.
        if (context.signal.aborted) recordDuration(NETDIAG_PROBE_DURATION, started, { ...base, [PROBE_ATTRIBUTES.status]: "aborted" });
        else failed("run", errorTypeOf(error));
        throw error;
      }
    },
    // Each fact has a kind that the probe declares, and a value that passes the check of the kind
    parse: (raw, input) => {
      const { value, kept } = checked(
        "parse",
        () => probe.parse(raw, input),
        (observations) => observations.every(({ kind, value }) => probe.kinds.some((known) => known.kind === kind.kind) && kind.check(value)),
      );
      if (kept) recordDuration(NETDIAG_PROBE_DURATION, started, base);
      return value;
    },
  };
}
