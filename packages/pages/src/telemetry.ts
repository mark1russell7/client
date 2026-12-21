/**
 * The telemetry of the procedures of the catalog, the charts and the pages, with the API of OpenTelemetry.
 *
 * - Each call is one span of kind INTERNAL, with the name of the procedure, for example `components.draw`. Its parent
 *   is the active span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.pages.duration`, in seconds. The count of the points gives the
 *   rate. The points with `error.type` give the errors. The values give the durations.
 * - A draw, a validate or a check of a chart with problems is an answer, not an error. Its point has `procedures.pages.outcome` with the
 *   value `problems`.
 * - Each failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - Each read of a source of a page is a child span `pages.source`. A failed read gives a log record too.
 * - Each call of the store of the pages is a child span `pages.store` and a point of the histogram
 *   `procedures.pages.store.duration`. A failed call gives a log record too.
 * - A failed question for the workspaces of a source is a log record in the context of the call.
 * - No span, point or record holds props, rows or the text of a binding. They can hold private data.
 * - With no SDK, the API does nothing.
 */

import { SpanKind, SpanStatusCode, trace, type Attributes, type Span } from "@opentelemetry/api";
import { createProcedureTelemetry, OBSERVED_DURATION_BUCKETS, type CallReport as SharedCallReport } from "@procedures/client/observed";

/** The name of the tracer, the meter and the logger of the procedures of the catalog. */
export const PAGES_SCOPE = "@procedures/pages";

/** The name of the histogram of the durations of the procedures of the catalog. */
export const PAGES_DURATION = "procedures.pages.duration";

/** The name of the histogram of the durations of the calls of the store of the pages. */
export const PAGES_STORE_DURATION = "procedures.pages.store.duration";

/** The event name of the log record of a failed call. */
export const PAGES_FAILURE_EVENT = "procedures.pages.failure";

/** The names of the attributes of the spans and the points. `rpc.method` and `error.type` are names of the semantic conventions. */
export const PAGES_ATTRIBUTES = {
  /** The name of the procedure, for example `components.draw`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `problems` or `error`. */
  outcome: "procedures.pages.outcome",
  /** The kind of a source of a page, for example `procedure`. Only a span has it. */
  sourceKind: "procedures.pages.source.kind",
  /** The state of the cache for a read of a source: `hit`, `miss` or `none`. */
  sourceCache: "procedures.pages.source.cache",
  /** The function of the store: `page`, `versions`, `proposals` or `commit`. */
  storeOperation: "procedures.pages.store.operation",
} as const;

/** The name of the span of one read of a source of a page. */
export const PAGES_SOURCE_SPAN = "pages.source";

/** The name of the span of one call of the store of the pages. */
export const PAGES_STORE_SPAN = "pages.store";

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const PAGES_DURATION_BUCKETS: readonly number[] = OBSERVED_DURATION_BUCKETS;

/** The outcome of a call. */
export type PagesOutcome = "ok" | "problems" | "error";

/** The description of each histogram. The count of its points gives the rate, and the points with `error.type` give the errors. */
const HISTOGRAMS = {
  [PAGES_DURATION]: "The duration of each call of a procedure of the catalog. The count gives the rate, and the points with error.type give the errors.",
  [PAGES_STORE_DURATION]: "The duration of each call of the store of the pages. The count gives the rate, and the points with error.type give the errors.",
} as const;

/** The report of a call: its outcome, and attributes that go only to the span (counts, the id of a component). */
export type CallReport = SharedCallReport<Exclude<PagesOutcome, "error">>;

const telemetry = createProcedureTelemetry<Exclude<PagesOutcome, "error">>({
  scope: PAGES_SCOPE,
  durationMetric: PAGES_DURATION,
  durationDescription: HISTOGRAMS[PAGES_DURATION],
  histograms: HISTOGRAMS,
  buckets: PAGES_DURATION_BUCKETS,
  failureEvent: PAGES_FAILURE_EVENT,
  failureBody: (method, type) => `The procedure ${method} failed: ${type}`,
  outcomeAttribute: PAGES_ATTRIBUTES.outcome,
  // The record of a failed call has the procedure and the class of the error. The outcome is on the span and the point.
  failureAttributes: (point) => ({ [PAGES_ATTRIBUTES.method]: point[PAGES_ATTRIBUTES.method], [PAGES_ATTRIBUTES.errorType]: point[PAGES_ATTRIBUTES.errorType] }),
});

const { errorTypeOf, failureRecord, recordDuration, startedAt } = telemetry;

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `components.list`.
 * @param run - The call.
 * @param report - This function gives the outcome and the span attributes of the result.
 */
export const observed = <T>(method: string, run: () => T | Promise<T>, report?: (value: T) => CallReport): Promise<T> => telemetry.observed(method, run, report);

/**
 * This function observes one read of a source of a page in an active child span. The span has the kind of the source and
 * the state of the cache. It has no name and no argument of the source, because a page gives them. The message of an
 * error can hold private data, so the span and the log record have only its type.
 *
 * @param kind - The kind of the source. The host gives the kinds, so the set is small.
 * @param run - The read. It gets a function that sets the state of the cache.
 */
export function observedSource<T>(kind: string, run: (cache: (state: "hit" | "miss") => void) => Promise<T>): Promise<T> {
  const attributes = { [PAGES_ATTRIBUTES.sourceKind]: kind };
  return observedPart(PAGES_SOURCE_SPAN, attributes, "The read of a source of a page failed", (span) => {
    span.setAttribute(PAGES_ATTRIBUTES.sourceCache, "none");
    return run((state) => span.setAttribute(PAGES_ATTRIBUTES.sourceCache, state));
  });
}

/**
 * This function observes one call of the store of the pages in an active child span, with one point of the store
 * histogram. The span, the point and the log record have the function of the store and no id, no document and no message.
 */
export async function observedStore<T>(operation: string, run: () => Promise<T>): Promise<T> {
  const started = startedAt();
  const attributes = { [PAGES_ATTRIBUTES.storeOperation]: operation };
  let outcome: Attributes = { [PAGES_ATTRIBUTES.outcome]: "ok" };
  try {
    return await observedPart(PAGES_STORE_SPAN, attributes, "A call of the store of the pages failed", run);
  } catch (error) {
    outcome = { [PAGES_ATTRIBUTES.outcome]: "error", [PAGES_ATTRIBUTES.errorType]: errorTypeOf(error) };
    throw error;
  } finally {
    recordDuration(PAGES_STORE_DURATION, started, { ...attributes, ...outcome });
  }
}

/** This function runs one part of a call in an active child span. A failure gives the status ERROR and a log record. */
async function observedPart<T>(name: string, attributes: Attributes, words: string, run: (span: Span) => Promise<T>): Promise<T> {
  return trace.getTracer(PAGES_SCOPE).startActiveSpan(name, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
    try {
      const value = await run(span);
      span.setAttribute(PAGES_ATTRIBUTES.outcome, "ok");
      return value;
    } catch (error) {
      const errorType = errorTypeOf(error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: errorType });
      span.setAttributes({ [PAGES_ATTRIBUTES.errorType]: errorType, [PAGES_ATTRIBUTES.outcome]: "error" });
      failureRecord(`${words}: ${errorType}`, { ...attributes, [PAGES_ATTRIBUTES.errorType]: errorType });
      throw error;
    } finally {
      span.end();
    }
  });
}

/** This function records the failure of the question for the workspaces of a source. The record has no message of the error. */
export function recordQuestionFailure(kind: string, error: unknown): void {
  const errorType = errorTypeOf(error);
  failureRecord(`The question for the workspaces of a source of a page failed: ${errorType}`, { [PAGES_ATTRIBUTES.sourceKind]: kind, [PAGES_ATTRIBUTES.errorType]: errorType });
}

/** This function records the failure of a call of a page whose output is refused. The record has no value of the output. */
export function recordCallFailure(errorType: string, problems: number): void {
  failureRecord(`The output of a call of a page was refused: ${errorType}`, { [PAGES_ATTRIBUTES.errorType]: errorType, "procedures.pages.problems": problems });
}
