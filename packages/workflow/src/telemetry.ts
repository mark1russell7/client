/**
 * The telemetry of the procedures `workflow.*` and `workflows.*`, with the API of OpenTelemetry. The host registers the providers, for
 * example with `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each call is one span of kind INTERNAL, with the name of the procedure, for example `workflow.addJob`. Its parent
 *   is the active span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.workflow.duration`, in seconds. The count of the points gives
 *   the rate. The points with `error.type` give the errors. The values give the durations.
 * - A refusal of an operation is an answer, not an error. Its outcome is `refused`. A check that finds an error in a
 *   document has the outcome `problems`.
 * - A run that a call starts has one more span, `workflows.run.toEnd`, from its start to its end. Its
 *   attribute `procedures.workflow.run.status` has the status of the end. The histogram has no point for it, because a
 *   run can take hours. The runner gives the spans of the jobs and the steps.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - No span, point or record holds a value of a document or the text of an error, because they can hold private data.
 */

import { createProcedureTelemetry, OBSERVED_DURATION_BUCKETS, type CallReport as SharedCallReport } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures `workflow.*`. */
export const WORKFLOW_SCOPE = "@procedures/workflow";

/** The name of the histogram of the durations of the procedures `workflow.*`. */
export const WORKFLOW_DURATION = "procedures.workflow.duration";

/** The event name of the log record of a failed call. */
export const WORKFLOW_FAILURE_EVENT = "procedures.workflow.failure";

/** The names of the attributes. `rpc.method` and `error.type` are names of the semantic conventions. */
export const WORKFLOW_ATTRIBUTES = {
  /** The name of the procedure, for example `workflow.addJob`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `refused`, `problems` or `error`. */
  outcome: "procedures.workflow.outcome",
  /** The count of the issues that `workflow.check` gives. Only the span has it. */
  issues: "procedures.workflow.issues",
  /** The count of the choices that `workflow.outputChoices` gives. Only the span has it. */
  choices: "procedures.workflow.choices",
  /** The status of a run at its end, for example `succeeded` or `failed`. Only the span `workflows.run.toEnd` has it. */
  runStatus: "procedures.workflow.run.status",
} as const;

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const WORKFLOW_DURATION_BUCKETS: readonly number[] = OBSERVED_DURATION_BUCKETS;

/** The outcome of a call. */
export type WorkflowOutcome = "ok" | "refused" | "problems" | "error";

/** The report of a call: its outcome, and attributes that go only to the span. */
export type CallReport = SharedCallReport<Exclude<WorkflowOutcome, "error">>;

const telemetry = createProcedureTelemetry<Exclude<WorkflowOutcome, "error">>({
  scope: WORKFLOW_SCOPE,
  durationMetric: WORKFLOW_DURATION,
  durationDescription: "The duration of each call of a procedure workflow.*. The count gives the rate, and the points with error.type give the errors.",
  buckets: WORKFLOW_DURATION_BUCKETS,
  failureEvent: WORKFLOW_FAILURE_EVENT,
  failureBody: (method, type) => `The procedure ${method} failed: ${type}`,
  outcomeAttribute: WORKFLOW_ATTRIBUTES.outcome,
});

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `workflow.addJob`.
 * @param run - The call.
 * @param report - This function gives the outcome and the span attributes of the result.
 */
export const observed = <T>(method: string, run: () => T | Promise<T>, report: (value: T) => CallReport): Promise<T> => telemetry.observed(method, run, report);

/** The name of the span of a run that a call started, from its start to its end. */
export const RUN_TO_END = "workflows.run.toEnd";

/**
 * This function observes a run from its start to its end in an active span. No caller waits for a run in the background,
 * so the span and the log record of a failure tell its fate.
 */
export const observedRun = <T extends { readonly status: string }>(run: () => Promise<T>): Promise<T> =>
  telemetry.observedPart({ name: RUN_TO_END, words: "A run that a call started failed" }, async (span) => {
    const result = await run();
    span.setAttribute(WORKFLOW_ATTRIBUTES.runStatus, result.status);
    return result;
  });
