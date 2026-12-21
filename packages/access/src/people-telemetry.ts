/**
 * The telemetry of a change of people, members and grants, with the API of OpenTelemetry. The host registers the providers,
 * for example with `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each change is one span `access.people.change` of kind INTERNAL. Its parent is the active span, for example the span of the
 *   procedure call of the host. The read and the write of the store are its children.
 * - Each change is one point of the counter `procedures.access.changes` and of the histogram `procedures.access.change.duration`.
 *   Each point has the kind and the outcome: `applied`, `unchanged`, `refused`, `stale` or `error`.
 * - A refused or stale change is a log record of severity WARN, and a failure is a log record of severity ERROR. Each record is in
 *   the context of the span, so it has the trace link.
 * - No span, point or record holds a person, a workspace or a model. The event of the change holds the actor: it is audit data.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Counter, type Histogram, type MeterProvider, type Span } from "@opentelemetry/api";
import { ServerError } from "@procedures/client/browser";
import type { ChangeKind, RefusalCode } from "./workspaces/changes.js";

/** The name of the tracer, the meter and the logger of the package. */
export const ACCESS_SCOPE = "@procedures/access";

/** The name of the span of one change. */
export const CHANGE_SPAN = "access.people.change";

/** The name of the counter of the changes. */
export const CHANGE_COUNT = "procedures.access.changes";

/** The name of the histogram of the durations of the changes. */
export const CHANGE_DURATION = "procedures.access.change.duration";

/** The event name of the log record of a refused or stale change. */
export const CHANGE_REFUSED_EVENT = "procedures.access.change.refused";

/** The event name of the log record of a failed change. */
export const CHANGE_FAILURE_EVENT = "procedures.access.change.failure";

/** The names of the attributes. `error.type` is a name of the semantic conventions. */
export const ACCESS_ATTRIBUTES = {
  /** The kind of the change, for example `member.set`. */
  kind: "procedures.access.change.kind",
  /** The outcome of the change: `applied`, `unchanged`, `refused`, `stale` or `error`. */
  outcome: "procedures.access.change.outcome",
  /** The class of the failure: a refusal code, `stale`, or the name of the error. */
  errorType: "error.type",
} as const;

/** The outcome of a change that did not throw. */
export type ChangeOutcome = "applied" | "unchanged";

/** The code of a change that the guard refused, or `stale` for a change against an old version of the model. */
export type ChangeErrorCode = RefusalCode | "stale";

/** The wire code of each refusal: a missing step-up asks the caller to confirm again. */
const WIRE_CODES: Readonly<Record<ChangeErrorCode, string>> = {
  model: "FORBIDDEN",
  actor: "FORBIDDEN",
  "self-raise": "FORBIDDEN",
  right: "FORBIDDEN",
  "step-up": "UNAUTHORIZED",
  stale: "VERSION_CONFLICT",
};

/** The error of a refused or stale change. `refusal` is the code of the guard. The caller can send a stale change again. */
export class PeopleChangeError extends ServerError {
  readonly refusal: ChangeErrorCode;
  readonly problems: readonly string[];

  constructor(refusal: ChangeErrorCode, why: string, problems: readonly string[] = []) {
    super(problems.length > 0 ? `${why} ${problems.join(" ")}` : why, WIRE_CODES[refusal], refusal === "stale");
    this.name = "PeopleChangeError";
    this.refusal = refusal;
    this.problems = problems;
  }
}

interface Instruments {
  readonly count: Counter;
  readonly duration: Histogram;
}

/** The instruments of each meter provider. A new global provider gets new instruments. */
const instruments = new WeakMap<MeterProvider, Instruments>();

/** This function gives the instruments, on the meter of the global provider. */
function instrumentsOf(): Instruments {
  const provider = metrics.getMeterProvider();
  let found = instruments.get(provider);
  if (found === undefined) {
    const meter = provider.getMeter(ACCESS_SCOPE);
    found = {
      count: meter.createCounter(CHANGE_COUNT, { unit: "{change}", description: "The changes of people, members and grants, by kind and outcome." }),
      duration: meter.createHistogram(CHANGE_DURATION, { unit: "s", description: "The duration of one change of people, members and grants." }),
    };
    instruments.set(provider, found);
  }
  return found;
}

/** This function gives the W3C `traceparent` of a span, or undefined when the span has no valid context (no SDK). */
export function traceparentOf(span: Span): string | undefined {
  const { traceId, spanId, traceFlags } = span.spanContext();
  if (!trace.isSpanContextValid(span.spanContext())) return undefined;
  return `00-${traceId}-${spanId}-${traceFlags.toString(16).padStart(2, "0")}`;
}

/** This function gives the class of a thrown value, with no text of the error. */
function errorType(error: unknown): string {
  if (error instanceof PeopleChangeError) return error.refusal;
  return error instanceof Error ? error.name : typeof error;
}

/** This function starts one change in its span, and records its count, its duration, its outcome and its log record. */
export async function observeChange<T extends { readonly outcome: ChangeOutcome }>(kind: ChangeKind, run: (span: Span) => Promise<T>): Promise<T> {
  const started = performance.now();
  return trace.getTracer(ACCESS_SCOPE).startActiveSpan(CHANGE_SPAN, { kind: SpanKind.INTERNAL, attributes: { [ACCESS_ATTRIBUTES.kind]: kind } }, async (span) => {
    const record = (outcome: string, type?: string): void => {
      const attributes = { [ACCESS_ATTRIBUTES.kind]: kind, [ACCESS_ATTRIBUTES.outcome]: outcome, ...(type !== undefined ? { [ACCESS_ATTRIBUTES.errorType]: type } : {}) };
      span.setAttributes(attributes);
      const { count, duration } = instrumentsOf();
      count.add(1, attributes);
      duration.record((performance.now() - started) / 1000, attributes);
    };
    try {
      const result = await run(span);
      record(result.outcome);
      return result;
    } catch (error) {
      const type = errorType(error);
      const refused = error instanceof PeopleChangeError;
      const outcome = !refused ? "error" : error.refusal === "stale" ? "stale" : "refused";
      record(outcome, type);
      span.setStatus({ code: SpanStatusCode.ERROR, message: refused ? error.refusal : type });
      logs.getLogger(ACCESS_SCOPE).emit({
        eventName: refused ? CHANGE_REFUSED_EVENT : CHANGE_FAILURE_EVENT,
        severityNumber: refused ? SeverityNumber.WARN : SeverityNumber.ERROR,
        severityText: refused ? "WARN" : "ERROR",
        body: refused ? `A change ${kind} was ${outcome}: ${error.refusal}.` : `A change ${kind} failed: ${type}.`,
        attributes: { [ACCESS_ATTRIBUTES.kind]: kind, [ACCESS_ATTRIBUTES.outcome]: outcome, [ACCESS_ATTRIBUTES.errorType]: type },
        context: context.active(),
      });
      throw error;
    } finally {
      span.end();
    }
  });
}
