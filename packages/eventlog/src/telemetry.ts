/**
 * The telemetry of the follow, with the API of OpenTelemetry. The host registers the providers, for example with
 * `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each step of a follow is one span `eventlog.follow` of kind INTERNAL. Its parent is the active span, for example
 *   the span of the procedure of the host. The SQLite statements of the read are its children.
 * - Each step is one point of the histogram `procedures.eventlog.follow.duration`, in seconds, with the outcome:
 *   `events`, `reset` or `error`. The count of the points with `reset` gives the resets.
 * - A failed step is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - Each call of the follow client of a page is one span `eventlog.follow.client` and one point of the counter
 *   `procedures.eventlog.follow.client.calls`. Each ring of the doorbell of a host is one point of a counter too.
 * - No span, point or record holds a subject, an actor, a workspace, a cursor or the data of an event.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Context, type Counter, type Histogram, type Link, type MeterProvider, type Span } from "@opentelemetry/api";

/** The parts of a step of a follow that the telemetry reads. */
type ObservedStep = { readonly kind: "events"; readonly events: readonly unknown[]; readonly caughtUp: boolean } | { readonly kind: "reset" };

/** The name of the tracer, the meter and the logger of the package. */
export const EVENTLOG_SCOPE = "@procedures/eventlog";

/** The name of the span of one step of a follow. */
export const FOLLOW_SPAN = "eventlog.follow";

/** The name of the histogram of the durations of the steps of a follow. */
export const FOLLOW_DURATION = "procedures.eventlog.follow.duration";

/** The event name of the log record of a failed step. */
export const FOLLOW_FAILURE_EVENT = "procedures.eventlog.follow.failure";

/** The names of the attributes. `error.type` is a name of the semantic conventions. */
export const EVENTLOG_ATTRIBUTES = {
  /** The outcome of a step: `events`, `reset` or `error`. */
  outcome: "procedures.eventlog.outcome",
  /** The count of the events of a step. Only the span has it. */
  events: "procedures.eventlog.events",
  /** It is true when the step read each event up to the head. Only the span has it. */
  caughtUp: "procedures.eventlog.caught_up",
  /** The class of the failure. */
  errorType: "error.type",
} as const;

/** The histogram of each meter provider. A new global provider gets a new histogram. */
const histograms = new WeakMap<MeterProvider, Histogram>();

/** This function gives the histogram of the durations, on the meter of the global provider. */
function durationHistogram(): Histogram {
  const provider = metrics.getMeterProvider();
  let histogram = histograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(EVENTLOG_SCOPE).createHistogram(FOLLOW_DURATION, { unit: "s", description: "The duration of one step of a follow of the event log." });
    histograms.set(provider, histogram);
  }
  return histogram;
}

/** This function gives the class of a thrown value, with no text of the error. */
function errorType(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** This function records the outcome and the duration of a step that ended. */
function endFollow(span: Span, started: number, step: ObservedStep): void {
  span.setAttribute(EVENTLOG_ATTRIBUTES.outcome, step.kind);
  if (step.kind === "events") {
    span.setAttribute(EVENTLOG_ATTRIBUTES.events, step.events.length);
    span.setAttribute(EVENTLOG_ATTRIBUTES.caughtUp, step.caughtUp);
  }
  durationHistogram().record((performance.now() - started) / 1000, { [EVENTLOG_ATTRIBUTES.outcome]: step.kind });
}

/** This function records a step that failed: its status, its duration and a log record. */
function failFollow(span: Span, started: number, error: unknown): void {
  const type = errorType(error);
  span.setAttributes({ [EVENTLOG_ATTRIBUTES.outcome]: "error", [EVENTLOG_ATTRIBUTES.errorType]: type });
  span.setStatus({ code: SpanStatusCode.ERROR });
  durationHistogram().record((performance.now() - started) / 1000, { [EVENTLOG_ATTRIBUTES.outcome]: "error", [EVENTLOG_ATTRIBUTES.errorType]: type });
  logs.getLogger(EVENTLOG_SCOPE).emit({
    eventName: FOLLOW_FAILURE_EVENT,
    severityNumber: SeverityNumber.ERROR,
    severityText: "ERROR",
    body: "A step of a follow of the event log failed.",
    attributes: { [EVENTLOG_ATTRIBUTES.errorType]: type },
    context: trace.setSpan(context.active(), span),
  });
}

/** This function starts one step of a follow in its span, and records its duration and its outcome. */
export function observeFollow<T extends ObservedStep>(step: () => T): T {
  const started = performance.now();
  return trace.getTracer(EVENTLOG_SCOPE).startActiveSpan(FOLLOW_SPAN, { kind: SpanKind.INTERNAL }, (span) => {
    try {
      const result = step();
      endFollow(span, started, result);
      return result;
    } catch (error) {
      failFollow(span, started, error);
      throw error;
    } finally {
      span.end();
    }
  });
}

/** This function is `observeFollow` for a step that awaits. */
export function observeFollowAsync<T extends ObservedStep>(step: () => Promise<T>): Promise<T> {
  const started = performance.now();
  return trace.getTracer(EVENTLOG_SCOPE).startActiveSpan(FOLLOW_SPAN, { kind: SpanKind.INTERNAL }, async (span) => {
    try {
      const result = await step();
      endFollow(span, started, result);
      return result;
    } catch (error) {
      failFollow(span, started, error);
      throw error;
    } finally {
      span.end();
    }
  });
}

/** The name of the histogram of the durations of the other operations of the log. */
export const OPERATION_DURATION = "procedures.eventlog.operation.duration";

/** The event name of the log record of a failed operation. */
export const OPERATION_FAILURE_EVENT = "procedures.eventlog.operation.failure";

/** The name of the attribute of an operation. */
export const OPERATION_ATTRIBUTE = "procedures.eventlog.operation";

/** The histogram of the operations of each meter provider. */
const operationHistograms = new WeakMap<MeterProvider, Histogram>();

/** This function records the end of one operation: its duration, and on a failure its status and a log record. */
function endOperation(span: Span, operation: string, started: number, failure?: { readonly error: unknown }): void {
  const provider = metrics.getMeterProvider();
  let histogram = operationHistograms.get(provider);
  if (histogram === undefined) {
    histogram = provider.getMeter(EVENTLOG_SCOPE).createHistogram(OPERATION_DURATION, { unit: "s", description: "The duration of one operation of the event log." });
    operationHistograms.set(provider, histogram);
  }
  const type = failure === undefined ? undefined : errorType(failure.error);
  histogram.record((performance.now() - started) / 1000, {
    [OPERATION_ATTRIBUTE]: operation,
    [EVENTLOG_ATTRIBUTES.outcome]: type === undefined ? "ok" : "error",
    ...(type === undefined ? {} : { [EVENTLOG_ATTRIBUTES.errorType]: type }),
  });
  if (type !== undefined) {
    span.setAttribute(EVENTLOG_ATTRIBUTES.errorType, type);
    span.setStatus({ code: SpanStatusCode.ERROR });
    logs.getLogger(EVENTLOG_SCOPE).emit({
      eventName: OPERATION_FAILURE_EVENT,
      severityNumber: SeverityNumber.ERROR,
      severityText: "ERROR",
      body: "An operation of the event log failed.",
      attributes: { [OPERATION_ATTRIBUTE]: operation, [EVENTLOG_ATTRIBUTES.errorType]: type },
      context: trace.setSpan(context.active(), span),
    });
  }
  span.end();
}

/** This function does one operation in the span `eventlog.<operation>`. No signal holds a subject, an actor or data. */
export function observeOperation<T>(operation: string, run: () => T): T {
  const started = performance.now();
  return trace.getTracer(EVENTLOG_SCOPE).startActiveSpan(`eventlog.${operation}`, { kind: SpanKind.INTERNAL }, (span) => {
    try {
      const result = run();
      endOperation(span, operation, started);
      return result;
    } catch (error) {
      endOperation(span, operation, started, { error });
      throw error;
    }
  });
}

/** The name of the histogram of the calls of a broker. It is a name of the semantic conventions. */
export const BROKER_DURATION = "messaging.client.operation.duration";

/** The names of the attributes of a call of a broker, from the semantic conventions of messaging. */
export const BROKER_ATTRIBUTES = {
  /** The name of the system, for example `nats`. */
  system: "messaging.system",
  /** The call: `publish`, `last`, `read`, `remove`, `head` or `ring`. On Kafka, `tidy` removes old records, and `listen` waits for the next one. */
  operation: "messaging.operation.name",
  /** The topic of the log: `events`, `consumers`, `letters` or `state`. */
  topic: "messaging.destination.name",
} as const;

/** The histogram of the calls of a broker of each meter provider. */
const brokerHistograms = new WeakMap<MeterProvider, Histogram>();

/** One call of a broker, for its signals. */
export interface BrokerCall {
  readonly system: string;
  readonly topic: string;
  readonly operation: string;
}

/** This function gives the attributes of a call of a broker. */
function brokerAttributes({ system, topic, operation }: BrokerCall): Readonly<Record<string, string>> {
  return { [BROKER_ATTRIBUTES.system]: system, [BROKER_ATTRIBUTES.operation]: operation, [BROKER_ATTRIBUTES.topic]: topic };
}

/** This function writes the log record of a failed call of a broker, with severity WARN. */
export function logBrokerFailure(call: BrokerCall, error: unknown): void {
  logs.getLogger(EVENTLOG_SCOPE).emit({
    eventName: OPERATION_FAILURE_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: "A call of the broker of the event log failed.",
    attributes: { ...brokerAttributes(call), [EVENTLOG_ATTRIBUTES.errorType]: errorType(error) },
    context: context.active(),
  });
}

/**
 * This function does one call of a broker in the span `<operation> <topic>`, and records its duration. A failed call is a
 * log record of severity WARN, because the caller can call again. No signal holds a key, a body or an address.
 */
export function observeBroker<T>(call: BrokerCall, run: () => Promise<T>): Promise<T> {
  const started = performance.now();
  const attributes = brokerAttributes(call);
  const kind = call.operation === "publish" ? SpanKind.PRODUCER : SpanKind.CLIENT;
  return trace.getTracer(EVENTLOG_SCOPE).startActiveSpan(`${call.operation} ${call.topic}`, { kind, attributes }, async (span) => {
    let failure: { readonly [EVENTLOG_ATTRIBUTES.errorType]?: string } = {};
    try {
      return await run();
    } catch (error) {
      failure = { [EVENTLOG_ATTRIBUTES.errorType]: errorType(error) };
      span.setAttributes(failure).setStatus({ code: SpanStatusCode.ERROR });
      logBrokerFailure(call, error);
      throw error;
    } finally {
      const provider = metrics.getMeterProvider();
      let histogram = brokerHistograms.get(provider);
      if (histogram === undefined) {
        histogram = provider.getMeter(EVENTLOG_SCOPE).createHistogram(BROKER_DURATION, { unit: "s", description: "The duration of one call of the broker of the event log." });
        brokerHistograms.set(provider, histogram);
      }
      histogram.record((performance.now() - started) / 1000, { ...attributes, ...failure });
      span.end();
    }
  });
}

/** This function is `observeOperation` for work that awaits. */
export function observeAsync<T>(operation: string, run: () => Promise<T>, links: Link[] = []): Promise<T> {
  const started = performance.now();
  return trace.getTracer(EVENTLOG_SCOPE).startActiveSpan(`eventlog.${operation}`, { kind: SpanKind.INTERNAL, links }, async (span) => {
    try {
      const result = await run();
      endOperation(span, operation, started);
      return result;
    } catch (error) {
      endOperation(span, operation, started, { error });
      throw error;
    }
  });
}

/** The name of the span of one call of `eventlog.follow` by the follow client of a page. */
export const FOLLOW_CLIENT_SPAN = "eventlog.follow.client";

/** The name of the counter of the calls of the follow client, by their outcome. */
export const FOLLOW_CLIENT_CALLS = "procedures.eventlog.follow.client.calls";

/** The event name of the log record of a call that a retry can repair. */
export const FOLLOW_CLIENT_RETRY_EVENT = "procedures.eventlog.follow.client.retry";

/** The event name of the log record of a failure that ends the follow client. */
export const FOLLOW_CLIENT_FAILURE_EVENT = "procedures.eventlog.follow.client.failure";

/** The name of the attribute of the number of a call of the follow client, from 1. Only the span has it. */
export const FOLLOW_CLIENT_ATTEMPT_ATTRIBUTE = "procedures.eventlog.attempt";

/**
 * The outcome of one call of the follow client.
 *
 * - `ended`: the page stopped the follow.
 * - `retry`: a retry can repair the failure. The client calls again from its cursor.
 * - `reset`: the log does not know the cursor.
 * - `error`: the failure ends the follow.
 */
export type FollowClientOutcome = "ended" | "retry" | "reset" | "error";

/** The counter of each meter provider. A new global provider gets a new counter. */
const callCounters = new WeakMap<MeterProvider, Counter>();

/** One call of the follow client: its span, and the function that ends it. */
export interface FollowClientCall {
  /** The context of the span. Each read of the stream of the call occurs in it, so the call carries the trace. */
  readonly context: Context;
  /** This function adds the count of the events of an item to the span. */
  received(events: number): void;
  /** This function ends the call with its outcome. The follow client ends each call one time. */
  end(outcome: FollowClientOutcome, errorType?: string): void;
}

/**
 * This function starts the span of one call of the follow client.
 *
 * - At its end, the call is one point of the counter `procedures.eventlog.follow.client.calls`, with its outcome.
 * - A `retry` is a log record of severity WARN, and an `error` is a log record of severity ERROR. Each record has the
 *   trace link of the span.
 * - No signal holds a cursor, a workspace, a subject or the data of an event.
 */
export function startFollowClientCall(attempt: number): FollowClientCall {
  const span = trace.getTracer(EVENTLOG_SCOPE).startSpan(FOLLOW_CLIENT_SPAN, { kind: SpanKind.INTERNAL, attributes: { [FOLLOW_CLIENT_ATTEMPT_ATTRIBUTE]: attempt } });
  const spanContext = trace.setSpan(context.active(), span);
  let events = 0;
  return {
    context: spanContext,
    received(count) {
      events += count;
    },
    end(outcome, type) {
      const typed = type === undefined ? {} : { [EVENTLOG_ATTRIBUTES.errorType]: type };
      span.setAttributes({ [EVENTLOG_ATTRIBUTES.outcome]: outcome, [EVENTLOG_ATTRIBUTES.events]: events, ...typed });
      if (outcome === "error") span.setStatus({ code: SpanStatusCode.ERROR });
      const provider = metrics.getMeterProvider();
      let counter = callCounters.get(provider);
      if (counter === undefined) {
        counter = provider.getMeter(EVENTLOG_SCOPE).createCounter(FOLLOW_CLIENT_CALLS, { unit: "{call}", description: "The calls of eventlog.follow by the follow client of a page, by their outcome." });
        callCounters.set(provider, counter);
      }
      counter.add(1, { [EVENTLOG_ATTRIBUTES.outcome]: outcome, ...typed });
      if (outcome === "retry" || outcome === "error") {
        const retry = outcome === "retry";
        logs.getLogger(EVENTLOG_SCOPE).emit({
          eventName: retry ? FOLLOW_CLIENT_RETRY_EVENT : FOLLOW_CLIENT_FAILURE_EVENT,
          severityNumber: retry ? SeverityNumber.WARN : SeverityNumber.ERROR,
          severityText: retry ? "WARN" : "ERROR",
          body: retry ? "A call of the follow client failed. The client calls again from its cursor." : "A failure ended the follow client.",
          attributes: typed,
          context: spanContext,
        });
      }
      span.end();
    },
  };
}

/** The name of the counter of the rings of the doorbell of a host. */
export const DOORBELL_RINGS = "procedures.eventlog.doorbell.rings";

/** The counter of the rings of each meter provider. */
const ringCounters = new WeakMap<MeterProvider, Counter>();

/** This function counts one ring of the doorbell of a host. The point has no attribute. */
export function countRing(): void {
  const provider = metrics.getMeterProvider();
  let counter = ringCounters.get(provider);
  if (counter === undefined) {
    counter = provider.getMeter(EVENTLOG_SCOPE).createCounter(DOORBELL_RINGS, { unit: "{ring}", description: "The rings of the doorbell of a host of the event log: one for each append that added an event." });
    ringCounters.set(provider, counter);
  }
  counter.add(1);
}

/** What a subscription did with an event. */
export type DeliveryOutcome =
  /** The work ended. */
  | "done"
  /** The work of the event ended before, so nothing occurred. */
  | "duplicate"
  /** The work failed, and the event comes again. */
  | "retried"
  | "dead-letter"
  /** The event stops the consumer. */
  | "stopped"
  /** The work of an event with one delivery failed. */
  | "skipped"
  | "expired"
  /** The consumer was above its limit. */
  | "dropped"
  /** The log removed the event before its work. */
  | "gone";

/** The name of the counter of the events of the subscriptions, by their outcome. */
export const DELIVERIES = "procedures.eventlog.deliveries";

/** The counter of the deliveries of each meter provider. */
const deliveryCounters = new WeakMap<MeterProvider, Counter>();

/** This function counts the events of one step of a subscription. A point has only the outcome. */
export function countDeliveries(counts: Readonly<Record<DeliveryOutcome, number>>): void {
  const provider = metrics.getMeterProvider();
  let counter = deliveryCounters.get(provider);
  if (counter === undefined) {
    counter = provider.getMeter(EVENTLOG_SCOPE).createCounter(DELIVERIES, { unit: "{event}", description: "The events of the subscriptions, by what the subscription did with them." });
    deliveryCounters.set(provider, counter);
  }
  for (const [outcome, count] of Object.entries(counts)) {
    if (count > 0) counter.add(count, { [EVENTLOG_ATTRIBUTES.outcome]: outcome });
  }
}
