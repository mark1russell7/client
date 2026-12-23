/**
 * The telemetry of the engine, with the API of OpenTelemetry. The host registers the providers, for example with `@mark1russell7/otel-ts`.
 * With no provider, the API does nothing.
 *
 * - Each operation is one span `people.operation` of kind INTERNAL. Its parent is the active span, for example the span of the procedure call.
 *   Each call of the host is a child span `people.host`.
 * - Each operation is one point of the counter `procedures.people.operations` and of the histogram `procedures.people.operation.duration`.
 *   Each call of the host is one point of the histogram `procedures.people.host.duration`.
 *   Each new attempt after a stale commit is one point of the counter `procedures.people.retries`.
 * - A refusal is a log record of severity WARN. A failure is an error record of severity ERROR. Each record has the trace link.
 * - No span, point or refusal record holds a person, a workspace, a project, a record or a name. The error record has the redacted text of the first error of the host.
 */

import { diagnostics } from "@mark1russell7/otel-ts/log";
import { metrics, SpanKind, SpanStatusCode, trace, type Counter, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { PeopleHostError, PeopleRefusedError, type HostOperation } from "./errors.js";

/** The name of the tracer, the meter and the logger of the package. */
export const PEOPLE_SCOPE = "@procedures/people";

/** The name of the span of one operation. */
export const OPERATION_SPAN = "people.operation";

/** The name of the span of one call of the host. */
export const HOST_SPAN = "people.host";

/** The names of the metrics. */
export const PEOPLE_METRICS = {
  operations: "procedures.people.operations",
  operationDuration: "procedures.people.operation.duration",
  hostDuration: "procedures.people.host.duration",
  retries: "procedures.people.retries",
} as const;

/** The names of the attributes. `error.type` is a name of the semantic conventions. */
export const PEOPLE_ATTRIBUTES = {
  /** The operation, for example `projects.merge`. */
  operation: "procedures.people.operation.name",
  /** The outcome of the operation: `done`, `unchanged`, `refused`, `stale` or `error`. */
  outcome: "procedures.people.operation.outcome",
  /** The function of the host, for example `projects.commit`. */
  host: "procedures.people.host.name",
  /** The count of the stored values that a read left out. */
  dropped: "procedures.people.dropped",
  /** The class of the failure: a refusal, or the name of the error. */
  errorType: "error.type",
} as const;

/** The result of an operation that did not throw. `changed` is false for a write with no effect. A read has no such field. */
export interface Outcome<T> {
  readonly value: T;
  readonly changed?: boolean | undefined;
}

interface Instruments {
  readonly operations: Counter;
  readonly duration: Histogram;
  readonly host: Histogram;
  readonly retries: Counter;
}

/** The instruments of each meter provider. A new global provider gets new instruments. */
const instruments = new WeakMap<MeterProvider, Instruments>();

/** This function gives the instruments, on the meter of the global provider. */
function instrumentsOf(): Instruments {
  const provider = metrics.getMeterProvider();
  let found = instruments.get(provider);
  if (found === undefined) {
    const meter = provider.getMeter(PEOPLE_SCOPE);
    found = {
      operations: meter.createCounter(PEOPLE_METRICS.operations, { unit: "{operation}", description: "The operations on the workspaces and the projects, by name and outcome." }),
      duration: meter.createHistogram(PEOPLE_METRICS.operationDuration, { unit: "s", description: "The duration of one operation on the workspaces and the projects." }),
      host: meter.createHistogram(PEOPLE_METRICS.hostDuration, { unit: "s", description: "The duration of one call of a function of the host, for example its store." }),
      retries: meter.createCounter(PEOPLE_METRICS.retries, { unit: "{retry}", description: "The new attempts of an operation after another write came first." }),
    };
    instruments.set(provider, found);
  }
  return found;
}

/** This function gives the class of a thrown value, with no text of the error. */
function errorType(error: unknown): string {
  if (error instanceof PeopleRefusedError) return error.refusal;
  if (error instanceof PeopleHostError) return error.code;
  return error instanceof Error ? error.name : typeof error;
}

/** This function gives the W3C `traceparent` of the active span, or undefined when no span has a valid context. */
export function activeTraceparent(): string | undefined {
  const span = trace.getActiveSpan()?.spanContext();
  if (span === undefined || !trace.isSpanContextValid(span)) return undefined;
  return `00-${span.traceId}-${span.spanId}-${span.traceFlags.toString(16).padStart(2, "0")}`;
}

/** This function records the count of the stored values that a read cannot use. Their text stays out of the record. */
export function reportDropped(operation: HostOperation, count: number): void {
  if (count > 0) diagnostics(PEOPLE_SCOPE).warn(`A read ${operation} left out ${count} stored values that do not have the form of a record.`, { [PEOPLE_ATTRIBUTES.host]: operation, [PEOPLE_ATTRIBUTES.dropped]: count });
}

/** This function counts one new attempt of an operation. */
export function countRetry(operation: string): void {
  instrumentsOf().retries.add(1, { [PEOPLE_ATTRIBUTES.operation]: operation });
}

/** This function does one operation in its span, and records its count, its duration, its outcome and its log record. */
export async function observeOperation<T>(operation: string, run: () => Promise<Outcome<T>>): Promise<T> {
  const started = performance.now();
  return trace.getTracer(PEOPLE_SCOPE).startActiveSpan(OPERATION_SPAN, { kind: SpanKind.INTERNAL, attributes: { [PEOPLE_ATTRIBUTES.operation]: operation } }, async (span) => {
    const record = (outcome: string, type?: string): Readonly<Record<string, string>> => {
      const attributes = { [PEOPLE_ATTRIBUTES.operation]: operation, [PEOPLE_ATTRIBUTES.outcome]: outcome, ...(type === undefined ? {} : { [PEOPLE_ATTRIBUTES.errorType]: type }) };
      span.setAttributes(attributes);
      const { operations, duration } = instrumentsOf();
      operations.add(1, attributes);
      duration.record((performance.now() - started) / 1000, attributes);
      return attributes;
    };
    try {
      const { value, changed } = await run();
      record(changed === false ? "unchanged" : "done");
      return value;
    } catch (error) {
      const type = errorType(error);
      const refused = error instanceof PeopleRefusedError;
      const outcome = !refused ? "error" : error.refusal === "stale" ? "stale" : "refused";
      const attributes = record(outcome, type);
      span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      // The logger comes from the global provider at each record, so a provider that a host registers later gets the records
      const log = diagnostics(PEOPLE_SCOPE);
      if (refused) log.warn(`An operation ${operation} was ${outcome}: ${type}.`, attributes);
      else log.error(`An operation ${operation} failed: ${type}.`, error instanceof PeopleHostError ? (error.cause ?? error) : error, attributes);
      throw error;
    } finally {
      span.end();
    }
  });
}

/** This function does one call of a function of the host in its span. An error of the host becomes a `PeopleHostError`. A refusal of the host stays as it is. */
export async function callHost<T>(operation: HostOperation, run: () => T | Promise<T>): Promise<T> {
  const started = performance.now();
  return trace.getTracer(PEOPLE_SCOPE).startActiveSpan(HOST_SPAN, { kind: SpanKind.INTERNAL, attributes: { [PEOPLE_ATTRIBUTES.host]: operation } }, async (span) => {
    let type: string | undefined;
    try {
      return await run();
    } catch (error) {
      type = errorType(error);
      span.setAttribute(PEOPLE_ATTRIBUTES.errorType, type);
      span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      if (error instanceof PeopleRefusedError || error instanceof PeopleHostError) throw error;
      throw new PeopleHostError(operation, "STORE_FAILED", error);
    } finally {
      instrumentsOf().host.record((performance.now() - started) / 1000, { [PEOPLE_ATTRIBUTES.host]: operation, ...(type === undefined ? {} : { [PEOPLE_ATTRIBUTES.errorType]: type }) });
      span.end();
    }
  });
}
