/**
 * The telemetry of the procedures `apps.*`: a span and a duration histogram for each call. A failure has a log record.
 * Four counters count the problems, the gaps, the extra needs and the refusals of the engine.
 *
 * - The spans, the metrics and the logs go through `@opentelemetry/api`. The host registers the providers, for example
 *   with `@mark1russell7/otel-ts`. With no provider, each call is a no-op.
 * - The span has the name of the procedure, for example `apps.check`. The histogram `apps.call.duration` holds the
 *   duration in seconds. Its count gives the rate, and the points with `error.type` give the errors.
 * - Each call of the store of the engine is a child span `apps.store` with the name of the function, and a point of the
 *   histogram `apps.store.duration`. Each run of the code of an app is a child span `apps.code`, with a point of the
 *   histogram `apps.code.duration`. No signal has the id of a workspace, the name of an app or a text of the store.
 * - This module puts no value of a manifest in an attribute. The app that makes a call is in the context, and `asApp` of
 *   `app-context.ts` puts it there.
 */

import { metrics, type Attributes, type Counter, type MeterProvider } from "@opentelemetry/api";
import { createProcedureTelemetry } from "@procedures/client/observed";
import { AppStoreCallError, AppStoreError, type AppStoreOperation } from "./engine/errors.js";
import { AppsError } from "./errors.js";

/** The name of the tracer, the meter and the logger of the procedures `apps.*`. */
export const APPS_SCOPE = "@procedures/apps";

/** The histogram of the duration of each call of a procedure `apps.*`, in seconds. */
export const APPS_DURATION_METRIC = "apps.call.duration";

/**
 * The counter of the problems that the checks find, with the code of each problem as an attribute.
 * `apps.diff`, `apps.applyChanges` and `apps.nextSteps` count each problem of a manifest with the code `manifest`, so one refused manifest can add more than 1.
 * The problem of the changes of `apps.applyChanges` has the code `change`. One call adds 1 at most, because the first problem stops the apply.
 * The problem of the text of `apps.checkInstructions` has the code `instructions`.
 */
export const APPS_PROBLEMS_METRIC = "apps.check.problems";

/** The counter of the gaps that the reader of `artifact.json` names, with the code of each gap as an attribute. */
export const APPS_GAPS_METRIC = "apps.artifact.gaps";

/** The counter of the extra needs that `apps.checkNeeds` finds, with the kind of each need as an attribute. */
export const APPS_EXTRA_NEEDS_METRIC = "apps.needs.extra";

/** The counter of the refusals of the engine, with the code of each refusal as an attribute, for example `CONFLICT`. */
export const APPS_REFUSALS_METRIC = "apps.call.refusals";

/** The name of the child span of each call of the store of the engine. */
export const APPS_STORE_SPAN = "apps.store";

/** The histogram of the duration of each call of the store of the engine, in seconds. */
export const APPS_STORE_DURATION_METRIC = "apps.store.duration";

/** The name of the child span of each run of the code of an app. */
export const APPS_CODE_SPAN = "apps.code";

/** The histogram of the duration of each run of the code of an app, in seconds. */
export const APPS_CODE_DURATION_METRIC = "apps.code.duration";

/** The name of the event of the log record of a failure. */
export const APPS_FAILURE_EVENT = "apps.call.failure";

/** The instruments of one meter provider. A new global provider gets new instruments. */
let instruments: { provider: MeterProvider; problems: Counter; gaps: Counter; extraNeeds: Counter; refusals: Counter } | undefined;

function instrumentsOf(): { problems: Counter; gaps: Counter; extraNeeds: Counter; refusals: Counter } {
  const provider = metrics.getMeterProvider();
  if (instruments?.provider !== provider) {
    const meter = provider.getMeter(APPS_SCOPE);
    instruments = {
      provider,
      problems: meter.createCounter(APPS_PROBLEMS_METRIC, { unit: "{problem}", description: "The problems of a manifest of app/1, and the problems of the changes of apps.applyChanges" }),
      gaps: meter.createCounter(APPS_GAPS_METRIC, { unit: "{gap}", description: "The fields of artifact.json that the reader did not map" }),
      extraNeeds: meter.createCounter(APPS_EXTRA_NEEDS_METRIC, { unit: "{need}", description: "The needs of proposals that the saved app does not have" }),
      refusals: meter.createCounter(APPS_REFUSALS_METRIC, { unit: "{refusal}", description: "The calls of the engine that it refused" }),
    };
  }
  return instruments;
}

/** This function gives the `error.type` of an error: the code of an error of this package, the name of another `Error`, or `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  if (error instanceof AppsError || error instanceof AppStoreError || error instanceof AppStoreCallError) return error.code;
  return error instanceof Error ? error.name : "_OTHER";
}

const telemetry = createProcedureTelemetry({
  scope: APPS_SCOPE,
  durationMetric: APPS_DURATION_METRIC,
  durationDescription: "The duration of a call of a procedure apps.*",
  histograms: { [APPS_STORE_DURATION_METRIC]: "The duration of a call of the store of the apps", [APPS_CODE_DURATION_METRIC]: "The duration of a run of the code of an app" },
  failureEvent: APPS_FAILURE_EVENT,
  failureBody: (method, type) => `${method} failed: ${type}`,
  attributes: { "rpc.system.name": "procedures" },
  errorType: errorTypeOf,
});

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
export const observed = <T>(method: string, run: (note: (attributes: Attributes) => void) => T | Promise<T>): Promise<T> => telemetry.observed(method, run);

/** This function counts one refusal of the engine, with its code. */
export function countRefusal(method: string, code: string): void {
  instrumentsOf().refusals.add(1, { "rpc.method": method, "apps.refusal.code": code });
}

/** This function runs one call of the store in a child span, with a point of the store histogram and a log record of a failure. */
export const observedStore = <T>(operation: AppStoreOperation, run: () => T | Promise<T>): Promise<T> =>
  telemetry.observedPart({ name: APPS_STORE_SPAN, attributes: { "apps.store.operation": operation }, words: `The store call ${operation} failed`, histogram: APPS_STORE_DURATION_METRIC }, run);

/**
 * This function runs the code of an app in a child span, with a point of the code histogram. An error of the code gives a log
 * record with its type and no text. The call of the platform that the code makes has its span below this one.
 */
export const observedCode = <T>(writes: boolean, run: () => T | Promise<T>): Promise<T> =>
  telemetry.observedPart({ name: APPS_CODE_SPAN, attributes: { "apps.code.writes": writes }, words: "The code of an app failed", histogram: APPS_CODE_DURATION_METRIC }, run);
