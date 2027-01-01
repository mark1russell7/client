/**
 * The telemetry of the passes of the live views, with the API of OpenTelemetry. The host registers the providers. With no
 * provider, the API does nothing.
 *
 * - Each pass is one root span `mongo.views.pass`, from its first wait for a place to the end of its last view. The span has
 *   the partition, the kind of its last place and the time of its waits. A failed view gives the span the status of an error.
 * - The histogram `procedures.mongo.views.pass.wait` has one point for each wait for a place, by the kind of the place.
 * - The histogram `procedures.mongo.views.change.delay` has one point for each pass with work: the time from its first change
 *   to its end. This is the time that a slow partition must not make longer for the others.
 * - The counter `procedures.mongo.views.run.stops` has the runs that the limit of a normal place stopped. Each one is a view that
 *   became slow, and its work is lost one time. The span of the pass has the count of its stopped runs.
 * - The partition is an exemplar and no attribute of a point. Each point is recorded in the context of the span of its
 *   pass, and an SDK with exemplars reads the ids of the span there. The SDK for JavaScript keeps no exemplars today, so
 *   the spans tell the slow partitions.
 */

import { context, metrics, SpanKind, SpanStatusCode, trace, type Context, type Counter, type Histogram, type MeterProvider, type Span } from "@opentelemetry/api";
import { errorTypeOf } from "@procedures/client/observed";
import type { PlaceKind } from "./pass-slots.js";

/** The name of the tracer and of the meter of the passes. */
const PASS_SCOPE = "@procedures/mongo";

/** The name of the span of one pass. */
export const PASS_SPAN = "mongo.views.pass";

/** The name of the histogram of the waits for a place, in seconds. */
export const PASS_WAIT = "procedures.mongo.views.pass.wait";

/** The name of the histogram of the time from the first change of a pass to its end, in seconds. */
export const CHANGE_DELAY = "procedures.mongo.views.change.delay";

/** The name of the counter of the runs that the limit of a normal place stopped. */
export const RUN_STOPS = "procedures.mongo.views.run.stops";

/** The names of the attributes. `error.type` is a name of the semantic conventions. */
export const PASS_ATTRIBUTES = {
  /** The partition of the pass. Only the span has it. */
  partition: "procedures.mongo.views.partition",
  /** The kind of the place: `normal` or `slow`. */
  place: "procedures.mongo.views.place",
  /** The time that the pass waited for its places, in seconds. Only the span has it. */
  waited: "procedures.mongo.views.waited",
  /** The count of the runs of the pass that the limit of a normal place stopped. Only the span has it. */
  stops: "procedures.mongo.views.stops",
  /** The class of the failure. */
  errorType: "error.type",
} as const;

/** The bounds of the buckets, in seconds: from the time of a fast pass to four rounds of views at the limit of 30 seconds. */
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30, 60, 120];

interface PassInstruments {
  readonly wait: Histogram;
  readonly delay: Histogram;
  readonly stops: Counter;
}

/** The instruments of each meter provider. A new global provider gets new instruments. */
const instruments = new WeakMap<MeterProvider, PassInstruments>();

function passInstruments(): PassInstruments {
  const provider = metrics.getMeterProvider();
  let made = instruments.get(provider);
  if (made === undefined) {
    const meter = provider.getMeter(PASS_SCOPE);
    const seconds = { unit: "s", advice: { explicitBucketBoundaries: BUCKETS } };
    made = {
      wait: meter.createHistogram(PASS_WAIT, { ...seconds, description: "The time that a pass of the live views waited for a place." }),
      delay: meter.createHistogram(CHANGE_DELAY, { ...seconds, description: "The time from the first change of a pass of the live views to the end of the pass." }),
      stops: meter.createCounter(RUN_STOPS, { unit: "{run}", description: "The runs of a live view that the time limit of a normal place stopped." }),
    };
    instruments.set(provider, made);
  }
  return made;
}

/** The parts of a pass that the telemetry reads. */
export interface ObservedPass {
  /** This method records one wait for a place. */
  placed(kind: PlaceKind, waitedMs: number): void;
  /** This method records a run that the limit of a normal place stopped. */
  stopped(): void;
  /** This method records the class of the failure of a view. The first failure of a pass counts, also when the pass gives no delay. */
  failed(errorType: string): void;
  /** This method records the time from the first change of the pass to its end, with the class of its first failure. */
  ended(delayMs: number): void;
}

/** This function gives a span the status of an error, with the class of the failure. */
function failed(span: Span, errorType: string): void {
  span.setAttribute(PASS_ATTRIBUTES.errorType, errorType);
  span.setStatus({ code: SpanStatusCode.ERROR });
}

/** This function runs one pass of a partition in its span. */
export function observePass<R>(partition: string, pass: (observed: ObservedPass) => Promise<R>): Promise<R> {
  return trace.getTracer(PASS_SCOPE).startActiveSpan(PASS_SPAN, { kind: SpanKind.INTERNAL, root: true, attributes: { [PASS_ATTRIBUTES.partition]: partition } }, async (span) => {
    const own: Context = trace.setSpan(context.active(), span);
    const { wait, delay, stops } = passInstruments();
    let place: PlaceKind = "normal";
    let waitedMs = 0;
    let stopped = 0;
    let failure: string | undefined;
    try {
      return await pass({
        placed: (kind, ms) => {
          place = kind;
          waitedMs += ms;
          wait.record(ms / 1000, { [PASS_ATTRIBUTES.place]: kind }, own);
        },
        stopped: () => {
          stopped++;
          stops.add(1, {}, own);
        },
        failed: (errorType) => {
          if (failure !== undefined) return;
          failure = errorType;
          failed(span, errorType);
        },
        ended: (ms) => {
          delay.record(ms / 1000, { [PASS_ATTRIBUTES.place]: place, ...(failure === undefined ? {} : { [PASS_ATTRIBUTES.errorType]: failure }) }, own);
        },
      });
    } catch (error) {
      failed(span, errorTypeOf(error));
      throw error;
    } finally {
      span.setAttributes({ [PASS_ATTRIBUTES.place]: place, [PASS_ATTRIBUTES.waited]: waitedMs / 1000, [PASS_ATTRIBUTES.stops]: stopped });
      span.end();
    }
  });
}
