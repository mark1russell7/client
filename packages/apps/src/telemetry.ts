/**
 * The telemetry of the procedures `apps.*`: a span and a duration histogram for each call. A failure has a log record.
 * Three counters count the problems, the gaps and the extra needs.
 *
 * - The spans, the metrics and the logs go through `@opentelemetry/api`. The host registers the providers, for example
 *   with `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - The span has the name of the procedure, for example `apps.check`. The histogram `apps.call.duration` holds the
 *   duration in seconds. Its count gives the rate, and the points with `error.type` give the errors.
 * - This module puts no value of a manifest in an attribute. The app that makes a call is in the context, and `asApp` of
 *   `app-context.ts` puts it there.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Counter, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { AppsError } from "./errors.js";

/** The name of the tracer, the meter and the logger of the procedures `apps.*`. */
export const APPS_SCOPE = "@procedures/apps";

/** The histogram of the duration of each call of a procedure `apps.*`, in seconds. */
export const APPS_DURATION_METRIC = "apps.call.duration";

/** The counter of the problems that the checks find, with the code of each problem as an attribute. */
export const APPS_PROBLEMS_METRIC = "apps.check.problems";

/** The counter of the gaps that the reader of `artifact.json` names, with the code of each gap as an attribute. */
export const APPS_GAPS_METRIC = "apps.artifact.gaps";

/** The counter of the extra needs that `apps.checkNeeds` finds, with the kind of each need as an attribute. */
export const APPS_EXTRA_NEEDS_METRIC = "apps.needs.extra";

/** The name of the event of the log record of a failure. */
export const APPS_FAILURE_EVENT = "apps.call.failure";

/** This function gives the time in milliseconds from the clock of the host. The package has no types of Node or of the DOM. */
const now = (): number => (globalThis as { performance?: { now(): number } }).performance?.now() ?? Date.now();

/** The instruments of one meter provider. A new global provider gets new instruments. */
let instruments: { provider: MeterProvider; duration: Histogram; problems: Counter; gaps: Counter; extraNeeds: Counter } | undefined;

function instrumentsOf(): { duration: Histogram; problems: Counter; gaps: Counter; extraNeeds: Counter } {
  const provider = metrics.getMeterProvider();
  if (instruments?.provider !== provider) {
    const meter = provider.getMeter(APPS_SCOPE);
    instruments = {
      provider,
      duration: meter.createHistogram(APPS_DURATION_METRIC, { unit: "s", description: "The duration of a call of a procedure apps.*" }),
      problems: meter.createCounter(APPS_PROBLEMS_METRIC, { unit: "{problem}", description: "The problems that the checks of app/1 find" }),
      gaps: meter.createCounter(APPS_GAPS_METRIC, { unit: "{gap}", description: "The fields of artifact.json that the reader did not map" }),
      extraNeeds: meter.createCounter(APPS_EXTRA_NEEDS_METRIC, { unit: "{need}", description: "The needs of proposals that the saved app does not have" }),
    };
  }
  return instruments;
}

/** This function gives the `error.type` of an error: the code of an `AppsError`, the name of an `Error`, or `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  if (error instanceof AppsError) return error.code;
  return error instanceof Error ? error.name : "_OTHER";
}

/** This function adds one point for each code to a counter. */
function countCodes(counter: Counter, attribute: string, method: string, codes: readonly string[]): void {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  for (const [code, count] of counts) counter.add(count, { "rpc.method": method, [attribute]: code });
}

/** This function counts the problems of a check, one point for each code. */
export function countProblems(method: string, codes: readonly string[]): void {
  countCodes(instrumentsOf().problems, "apps.problem.code", method, codes);
}

/** This function counts the gaps of a reader, one point for each code. */
export function countGaps(method: string, codes: readonly string[]): void {
  countCodes(instrumentsOf().gaps, "apps.gap.code", method, codes);
}

/** This function counts the extra needs of a proposal, one point for each kind with an extra need. */
export function countExtraNeeds(method: string, counts: Readonly<Record<"power" | "app" | "right", number>>): void {
  for (const [kind, count] of Object.entries(counts)) {
    if (count > 0) instrumentsOf().extraNeeds.add(count, { "rpc.method": method, "apps.need.kind": kind });
  }
}

/**
 * This function runs the handler of a procedure in an active span, and records its duration. A failure sets the status
 * ERROR, `error.type` and an exception event with no message on the span, `error.type` on the point, and emits one log record. Then the
 * error goes to the caller.
 *
 * @param method - The name of the procedure, for example `apps.check`.
 * @param run - The handler. It can add attributes to the span.
 */
export async function observed<T>(method: string, run: (note: (attributes: Attributes) => void) => T | Promise<T>): Promise<T> {
  const started = now();
  const common: Attributes = { "rpc.system.name": "procedures", "rpc.method": method };
  return trace.getTracer(APPS_SCOPE).startActiveSpan(method, { kind: SpanKind.INTERNAL, attributes: common }, async (span) => {
    const point: Attributes = { ...common };
    try {
      return await run((attributes) => span.setAttributes(attributes));
    } catch (error) {
      const type = errorTypeOf(error);
      point["error.type"] = type;
      span.setAttribute("error.type", type);
      // The event and the status have no message: the text of a failure can hold a value of the manifest.
      span.addEvent("exception", { "exception.type": type });
      span.setStatus({ code: SpanStatusCode.ERROR });
      logs.getLogger(APPS_SCOPE).emit({
        eventName: APPS_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: `${method} failed: ${type}`,
        attributes: point,
        context: context.active(),
      });
      throw error;
    } finally {
      span.end();
      instrumentsOf().duration.record((now() - started) / 1000, point);
    }
  });
}
