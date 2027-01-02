/**
 * The one home of the telemetry wrapper of a package of procedures. The wrapper gives a span, a duration point and a
 * log record for each call of a procedure. The packages `apps`, `pages` and `workflow` each had a copy of it.
 *
 * - This module uses `@opentelemetry/api` only. The host registers the providers, for example with
 *   `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - Each call is one span of kind INTERNAL with the name of the procedure. Its parent is the active span, for example
 *   the server span of the host.
 * - Each call is one point of a histogram in seconds. The count of the points gives the rate. The points with
 *   `error.type` give the errors.
 * - Each failure sets the status ERROR and `error.type` on the span, and gives one log record of severity ERROR in the
 *   context of the span, so the record has the trace link.
 * - The exception event, the status and the log record have the type of the error and no message, because the text of
 *   an error can hold private data.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Histogram, type MeterProvider, type Span } from "@opentelemetry/api";

/** The value of `error.type` for an error with no code and no class name. */
export const OTHER_ERROR_TYPE = "_OTHER";

/** The names of the semantic conventions that the wrapper sets. */
export const OBSERVED_ATTRIBUTES = {
  /** The name of the procedure, for example `apps.check`. */
  method: "rpc.method",
  /** The class of a failure: the code or the class of the error. */
  errorType: "error.type",
} as const;

/** The bucket boundaries of a histogram of procedures, in seconds: from 0.1 millisecond to 10 seconds. */
export const OBSERVED_DURATION_BUCKETS: readonly number[] = [0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/** This function gives the time in milliseconds from the clock of the host. The package has no types of Node or of the DOM. */
const now = (): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

/** This function gives the `error.type` of an error: its text code, else the name of its class, else `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string" && code !== "") return code;
  return error instanceof Error && error.name !== "" ? error.name : OTHER_ERROR_TYPE;
}

/** The options of `createDurationHistograms`. */
export interface DurationHistogramOptions {
  /** The name of the meter, for example `@procedures/apps`. */
  readonly scope: string;
  /** The description of each histogram, by name. */
  readonly descriptions?: Readonly<Record<string, string>>;
  /** The bucket boundaries of each histogram, in seconds. With none, the provider chooses them. */
  readonly buckets?: readonly number[] | undefined;
}

/**
 * This function gives a reader of the duration histograms of one scope, by name. Each histogram is in seconds. There is one
 * histogram for each global meter provider, because a test or a host can replace the provider.
 */
export function createDurationHistograms({ scope, descriptions = {}, buckets }: DurationHistogramOptions): (name: string) => Histogram {
  const histograms = new WeakMap<MeterProvider, Map<string, Histogram>>();
  return (name) => {
    const provider = metrics.getMeterProvider();
    let known = histograms.get(provider);
    if (known === undefined) histograms.set(provider, (known = new Map()));
    let histogram = known.get(name);
    if (histogram === undefined) {
      histogram = provider.getMeter(scope).createHistogram(name, {
        unit: "s",
        description: descriptions[name] ?? "The duration of each call. The count gives the rate, and the points with error.type give the errors.",
        ...(buckets === undefined ? {} : { advice: { explicitBucketBoundaries: [...buckets] } }),
      });
      known.set(name, histogram);
    }
    return histogram;
  };
}

/** The report of a call: its outcome, and attributes that go only to the span (counts, the id of a component). */
export interface CallReport<Outcome extends string = string> {
  readonly outcome: Outcome;
  readonly spanAttributes?: Attributes | undefined;
}

/** The options of the telemetry of one package of procedures. */
export interface ProcedureTelemetryOptions {
  /** The name of the tracer, the meter and the logger, for example `@procedures/apps`. */
  readonly scope: string;
  /** The name of the histogram of the duration of each call, in seconds. */
  readonly durationMetric: string;
  /** The description of that histogram. */
  readonly durationDescription: string;
  /** The descriptions of other histograms of the package, by name. `recordDuration` writes to them. */
  readonly histograms?: Readonly<Record<string, string>>;
  /** The bucket boundaries of each histogram, in seconds. With none, the provider chooses them. */
  readonly buckets?: readonly number[];
  /** The event name of the log record of a failed call. */
  readonly failureEvent: string;
  /** This function gives the body of the log record of a failed call. It must not name the message of the error. */
  readonly failureBody: (method: string, errorType: string) => string;
  /** The name of the attribute of the outcome. With none, the wrapper sets no outcome. */
  readonly outcomeAttribute?: string;
  /** The attributes of each span and each point, for example `rpc.system.name`. */
  readonly attributes?: Attributes;
  /** This function gives the `error.type` of an error. The default is `errorTypeOf`. */
  readonly errorType?: (error: unknown) => string;
  /** This function gives the attributes of the log record of a failed call from the attributes of its point. The default gives the point. */
  readonly failureAttributes?: (point: Attributes) => Attributes;
}

/** One part of a call that has its own span, for example one call of the store of a host. */
export interface ObservedPart {
  /** The name of the span, for example `apps.store`. */
  readonly name: string;
  /** The attributes of the span, the point and the log record. They hold no id and no private value. */
  readonly attributes?: Attributes;
  /** The start of the body of the log record of a failure. The type of the error comes after it. */
  readonly words: string;
  /** The histogram that gets one point for each part. With none, the part has no point. */
  readonly histogram?: string;
}

/** The telemetry of one package of procedures. */
export interface ProcedureTelemetry<Outcome extends string = string> {
  /**
   * This function runs the handler of a procedure in an active span, and records its duration. A failure sets the status
   * ERROR and `error.type` on the span and the point, adds an exception event with no message, and emits one log record.
   * Then the error goes to the caller.
   *
   * @param method - The name of the procedure, for example `apps.check`.
   * @param run - The handler. It can add attributes to the span with `note`.
   * @param report - This function gives the outcome and the span attributes of the result. The default outcome is `ok`.
   */
  readonly observed: <T>(method: string, run: (note: (attributes: Attributes) => void) => T | Promise<T>, report?: (value: T) => CallReport<Outcome>) => Promise<T>;
  /**
   * This function runs one part of a call in an active child span. A failure sets the status ERROR and `error.type`, and
   * emits one log record with the type of the error and no message. Then the error goes to the caller.
   *
   * @param part - The span, its attributes and its histogram.
   * @param run - The work. It gets the span, so it can add attributes to it.
   */
  readonly observedPart: <T>(part: ObservedPart, run: (span: Span) => T | Promise<T>) => Promise<T>;
  /** This function gives the `error.type` of an error, with the function of the options. */
  readonly errorTypeOf: (error: unknown) => string;
  /** This function gives a log record of severity ERROR in the active context, so the record has the trace link. */
  readonly failureRecord: (body: string, attributes: Attributes) => void;
  /** This function records the time from `started` (the value of `startedAt`) in a histogram of the package. */
  readonly recordDuration: (name: string, started: number, attributes: Attributes) => void;
  /** This function gives the time for `recordDuration`. */
  readonly startedAt: () => number;
}

/**
 * This function makes the telemetry of one package of procedures. Call it one time for each package, at the top of its
 * `telemetry` module, and export the names of the package from the options.
 */
export function createProcedureTelemetry<Outcome extends string = string>(options: ProcedureTelemetryOptions): ProcedureTelemetry<Outcome> {
  const { scope, durationMetric, buckets, failureEvent, failureBody, outcomeAttribute, attributes: common = {} } = options;
  const typeOf = options.errorType ?? errorTypeOf;
  const failureAttributes = options.failureAttributes ?? ((point: Attributes) => point);
  const descriptions: Readonly<Record<string, string>> = { ...options.histograms, [durationMetric]: options.durationDescription };
  const histogramOf = createDurationHistograms({ scope, descriptions, buckets });

  const recordDuration = (name: string, started: number, attributes: Attributes): void => histogramOf(name).record((now() - started) / 1000, attributes);

  const failureRecord = (body: string, attributes: Attributes): void =>
    logs.getLogger(scope).emit({ eventName: failureEvent, severityNumber: SeverityNumber.ERROR, severityText: "ERROR", body, attributes, context: context.active() });

  const observed: ProcedureTelemetry<Outcome>["observed"] = async (method, run, report) => {
    const started = now();
    const base: Attributes = { ...common, [OBSERVED_ATTRIBUTES.method]: method };
    return trace.getTracer(scope).startActiveSpan(method, { kind: SpanKind.INTERNAL, attributes: base }, async (span) => {
      let point: Attributes = base;
      try {
        const value = await run((attributes) => span.setAttributes(attributes));
        if (outcomeAttribute !== undefined) {
          const { outcome, spanAttributes } = report?.(value) ?? { outcome: "ok", spanAttributes: undefined };
          point = { ...base, [outcomeAttribute]: outcome };
          span.setAttributes({ ...point, ...spanAttributes });
        }
        return value;
      } catch (error) {
        const type = typeOf(error);
        point = { ...base, [OBSERVED_ATTRIBUTES.errorType]: type, ...(outcomeAttribute === undefined ? {} : { [outcomeAttribute]: "error" }) };
        span.setAttributes(point);
        // The event and the status have no message: the text of a failure can hold a private value.
        span.addEvent("exception", { "exception.type": type });
        span.setStatus({ code: SpanStatusCode.ERROR, message: type });
        failureRecord(failureBody(method, type), failureAttributes(point));
        throw error;
      } finally {
        span.end();
        recordDuration(durationMetric, started, point);
      }
    });
  };

  const observedPart: ProcedureTelemetry<Outcome>["observedPart"] = async ({ name, attributes = {}, words, histogram }, run) => {
    const started = now();
    const outcomeOf = (outcome: string): Attributes => (outcomeAttribute === undefined ? {} : { [outcomeAttribute]: outcome });
    return trace.getTracer(scope).startActiveSpan(name, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
      let result = outcomeOf("ok");
      try {
        return await run(span);
      } catch (error) {
        const type = typeOf(error);
        result = { ...outcomeOf("error"), [OBSERVED_ATTRIBUTES.errorType]: type };
        span.setStatus({ code: SpanStatusCode.ERROR, message: type });
        failureRecord(`${words}: ${type}`, { ...attributes, [OBSERVED_ATTRIBUTES.errorType]: type });
        throw error;
      } finally {
        span.setAttributes(result);
        span.end();
        if (histogram !== undefined) recordDuration(histogram, started, { ...attributes, ...result });
      }
    });
  };

  return { observed, observedPart, errorTypeOf: typeOf, failureRecord, recordDuration, startedAt: now };
}

/**
 * The timer of a time budget. The clocks of `@mark1russell7/algebra/clock` have this form, so a test can give a fake
 * clock. The function `after` starts `run` after `ms` milliseconds, and gives the function that stops it.
 */
export interface BudgetClock {
  after(ms: number, run: () => void): () => void;
}

/** The timer of the platform: `setTimeout` and `clearTimeout`. */
const PLATFORM_TIMER: BudgetClock = {
  after: (ms, run) => {
    const timer = setTimeout(run, ms);
    return () => clearTimeout(timer);
  },
};

/**
 * This function gives the result of `run` when it ends within `budgetMs` milliseconds. After that time it gives the error
 * of `late`, and a later result is lost.
 *
 * `run` gets a signal that aborts with the same error after that time. A `run` that does not read the signal goes on.
 * The parameter `outer` is the signal of the caller: its abort also aborts the signal of `run`.
 */
export function withinBudget<T>(run: (signal: AbortSignal) => T | Promise<T>, budgetMs: number, late: () => Error, clock: BudgetClock = PLATFORM_TIMER, outer?: AbortSignal): Promise<T> {
  const budget = new AbortController();
  const signal = outer === undefined ? budget.signal : AbortSignal.any([outer, budget.signal]);
  return new Promise<T>((resolve, reject) => {
    const stop = clock.after(budgetMs, () => {
      const error = late();
      budget.abort(error);
      reject(error);
    });
    Promise.resolve()
      .then(() => run(signal))
      .then(
        (value) => {
          stop();
          resolve(value);
        },
        (error: unknown) => {
          stop();
          reject(error);
        },
      );
  });
}
