/**
 * The telemetry of the reads through a holding document and of the reads of a text, with the API of OpenTelemetry. The host registers the
 * providers, for example with `@mark1russell7/otel-ts`. With no provider, the API does nothing.
 *
 * - Each call of `media.ref.read`, `media.text` and `media.ref.text` is one span of kind INTERNAL with the name of the procedure. Its parent is the active
 *   span, for example the server span of the host.
 * - Each call is one point of the histogram `procedures.media.duration`, in seconds, with the method, the kind of the
 *   holding document and the outcome. The count gives the rate, and the points with `error.type` give the errors.
 * - An answer with no bytes (`NOT_FOUND`, `NOT_COMPLETE`, `BAD_RANGE`) has the outcome `refused` and its code. It is an
 *   answer of the rules, so its span has no error status.
 * - A failure is a log record of severity ERROR in the context of its span, so the record has the trace link.
 * - A read of a text also has the state of the text: `ready`, `none` or `failed`. Thus a rate of files with no text is visible.
 * - Each upload of the entry `./upload` is one span `media.upload` too, and one point of `procedures.media.upload.duration`.
 *   The counter `procedures.media.upload.bytes` counts the bytes that the store took. An upload that its signal stops has
 *   the outcome `stopped`: it is no failure.
 * - Each copy, verify and repair of the entry `./copy` is one span too, and one point of `procedures.media.copy.duration`.
 *   A copy that lost a file or a chunk is a failure with the `error.type` `COPY_BROKEN`. The counts are on the span only.
 * - Each `has(id)` of the store of `./store` is one span `media.has` too, and one point of `procedures.media.duration`. A file that
 *   is not complete has the outcome `refused` and the code `NO_FILE` or `NOT_COMPLETE`. It is an answer, so it is no failure.
 * - Each `dropDocument()` and `sweep()` of the store is one span `media.drop` or `media.sweep` too, and one point of
 *   `procedures.media.duration`. The span has the counts of the removed uploads and parts.
 * - A call at the limit of `limitCalls()` is one point of the counter `procedures.media.upload.timeouts`, and a log record of
 *   severity WARN. The upload makes a new try, so it is no failure of the upload.
 * - A journal of open uploads that fails is a log record of severity WARN, because the upload goes on without it.
 * - No span, point or record holds the id of a document, the id of a file, a name, a path, a word or a byte. They can tell what a
 *   person has. The count of the bytes is on the span only.
 */

import { context, logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes, type Context, type Counter, type Histogram, type MeterProvider } from "@opentelemetry/api";
import { pathToKey } from "@procedures/client";

/** The name of the tracer, the meter and the logger of the procedures `media.*`. */
export const MEDIA_SCOPE = "@procedures/media";

/** The name of the histogram of the durations of the procedures `media.ref.*` and `media.text`, and of the calls `media.has`, `media.drop` and `media.sweep` of a host. */
export const MEDIA_DURATION = "procedures.media.duration";

/** The name of the histogram of the durations of the uploads of a client. */
export const MEDIA_UPLOAD_DURATION = "procedures.media.upload.duration";

/** The name of the histogram of the durations of the copies, the verify checks and the repairs of a store. */
export const MEDIA_COPY_DURATION = "procedures.media.copy.duration";

/** The name of the counter of the bytes that a client sent and the store took. */
export const MEDIA_UPLOAD_BYTES = "procedures.media.upload.bytes";

/** The name of the counter of the calls of an upload that got no answer in their time limit. */
export const MEDIA_UPLOAD_TIMEOUTS = "procedures.media.upload.timeouts";

/** The event name of the log record of a call of an upload that got no answer in its time limit. */
export const MEDIA_TIMEOUT_EVENT = "procedures.media.upload.timeout";

/** The event name of the log record of a failed call. */
export const MEDIA_FAILURE_EVENT = "procedures.media.failure";

/** The event name of the log record of a journal of open uploads that failed. The upload goes on without it. */
export const MEDIA_JOURNAL_EVENT = "procedures.media.upload.journal_failure";

/** The names of the attributes. `rpc.method` and `error.type` are names of the semantic conventions. */
export const MEDIA_ATTRIBUTES = {
  /** The name of the procedure, for example `media.ref.read`. */
  method: "rpc.method",
  /** The class of the failure: the code or the class of the error. */
  errorType: "error.type",
  /** The outcome of a call: `ok`, `refused`, `stopped` or `error`. An upload that its signal stops has `stopped`. */
  outcome: "procedures.media.outcome",
  /** The kind of the holding document, for example `page`. A kind that the host does not know is `_OTHER`. */
  holder: "procedures.media.holder",
  /** The code of an answer with no bytes, for example `NOT_FOUND`. */
  code: "procedures.media.code",
  /** The state of the text of a file: `ready`, `none` or `failed`. */
  textState: "procedures.media.text_state",
  /** The count of the bytes of a read or an upload. Only the span has it. */
  bytes: "procedures.media.bytes",
  /** The first step of an upload: `put` for a new upload, or `status` for an upload that goes on. */
  uploadStart: "procedures.media.upload.start",
  /** The count of the new tries of an upload after a failed call. Only the span has it. */
  uploadRetries: "procedures.media.upload.retries",
  /** The time limit of a call of an upload, in milliseconds. Only the log record has it. */
  limitMs: "procedures.media.upload.limit_ms",
  /** The copy that a repair writes: `first` or `second`. */
  copy: "procedures.media.copy",
  /** The count of the files that a copy or a verify check examined. Only the span has it. */
  files: "procedures.media.files",
  /** The count of the chunks that a copy wrote, a verify check read or a `has` of the store found. Only the span has it. */
  chunks: "procedures.media.chunks",
  /** The count of the files and chunks that a copy lost or that are bad. Only the span has it. */
  problems: "procedures.media.problems",
  /** The count of the uploads that a drop or a sweep of the store removed. Only the span has it. */
  uploads: "procedures.media.uploads",
  /** The count of the parts of uploads that a drop or a sweep of the store removed. Only the span has it. */
  parts: "procedures.media.parts",
  /** The count of the records that a sweep or a journal could not read and removed. Only the span and the log record have it. */
  damaged: "procedures.media.damaged",
  /** The step of the journal or of the shelf of open uploads that failed: `put`, `stored`, `part`, `list`, `get` or `remove`. */
  journalStep: "procedures.media.upload.journal_step",
} as const;

/** The bucket boundaries of the histogram, in seconds: from 0.1 millisecond to 10 seconds. */
export const MEDIA_DURATION_BUCKETS: readonly number[] = [0.0001, 0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10];

/** The bucket boundaries of the histograms of the uploads and the copies, in seconds: from 0.1 second to 1 hour. */
export const MEDIA_UPLOAD_BUCKETS: readonly number[] = [0.1, 0.5, 1, 2.5, 5, 10, 30, 60, 120, 300, 600, 1800, 3600];

/** The outcome of a call. */
export type MediaOutcome = "ok" | "refused" | "stopped" | "error";

/** The instruments of this module. */
interface Instruments {
  readonly calls: Histogram;
  readonly uploads: Histogram;
  readonly copies: Histogram;
  readonly uploadBytes: Counter;
  readonly uploadTimeouts: Counter;
}

const instruments = new WeakMap<MeterProvider, Instruments>();

/** This function gives the instruments of the global meter provider. A test or a host can replace the provider. */
function instrumentsOf(): Instruments {
  const provider = metrics.getMeterProvider();
  let found = instruments.get(provider);
  if (found === undefined) {
    const meter = provider.getMeter(MEDIA_SCOPE);
    found = {
      calls: meter.createHistogram(MEDIA_DURATION, {
        unit: "s",
        description: "The duration of each call of a procedure media.ref.* or media.text, and of each call media.has, media.drop or media.sweep of a host. The count gives the rate, and the points with error.type give the errors.",
        advice: { explicitBucketBoundaries: [...MEDIA_DURATION_BUCKETS] },
      }),
      uploads: meter.createHistogram(MEDIA_UPLOAD_DURATION, {
        unit: "s",
        description: "The duration of each upload of a client, from its first call to its end. The points with error.type give the errors.",
        advice: { explicitBucketBoundaries: [...MEDIA_UPLOAD_BUCKETS] },
      }),
      copies: meter.createHistogram(MEDIA_COPY_DURATION, {
        unit: "s",
        description: "The duration of each copy, verify check and repair of a media store. The points with error.type give the errors, and COPY_BROKEN is a lost or bad file.",
        advice: { explicitBucketBoundaries: [...MEDIA_UPLOAD_BUCKETS] },
      }),
      uploadBytes: meter.createCounter(MEDIA_UPLOAD_BYTES, { unit: "By", description: "The bytes of the chunks of the uploads that got an answer of the store." }),
      uploadTimeouts: meter.createCounter(MEDIA_UPLOAD_TIMEOUTS, { unit: "{call}", description: "The calls of the uploads that got no answer in their time limit." }),
    };
    instruments.set(provider, found);
  }
  return found;
}

/** This function counts the bytes of one chunk of an upload that the store took. */
export function countUploadBytes(bytes: number, attributes: Attributes): void {
  instrumentsOf().uploadBytes.add(bytes, { [MEDIA_ATTRIBUTES.method]: "media.upload", ...attributes });
}

/** The procedures of an upload. Another path has the method `_OTHER`, so a path of a caller makes no new series. */
const UPLOAD_METHODS: ReadonlySet<string> = new Set(["media.put", "media.status", "media.chunk"]);

/**
 * This function records a call of an upload that got no answer in its time limit: a point of the counter and a log record.
 * The caller gives the context of the start of the call, because a timer can lose it.
 */
export function noteCallTimeout(path: readonly string[], limitMs: number, started: Context): void {
  const name = pathToKey(path);
  const method = UPLOAD_METHODS.has(name) ? name : "_OTHER";
  instrumentsOf().uploadTimeouts.add(1, { [MEDIA_ATTRIBUTES.method]: method }, started);
  logs.getLogger(MEDIA_SCOPE).emit({
    eventName: MEDIA_TIMEOUT_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `The call ${method} of an upload got no answer in ${String(limitMs)} ms`,
    attributes: { [MEDIA_ATTRIBUTES.method]: method, [MEDIA_ATTRIBUTES.errorType]: "timeout", [MEDIA_ATTRIBUTES.limitMs]: limitMs },
    context: started,
  });
}

/** This function gives the time in milliseconds from the clock of the host. */
const now = (): number => (globalThis as unknown as { performance: { now(): number } }).performance.now();

/** This function gives the `error.type` of an error: its text code, else the name of its class, else `_OTHER`. */
export function errorTypeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code === "string" && code !== "") return code;
  return error instanceof Error && error.name !== "" ? error.name : "_OTHER";
}

/** The error codes that are their own series of a metric: the codes of this package, of the calls and of the operating system. */
const METRIC_CODES: ReadonlySet<string> = new Set([
  ...["NOT_OWNER", "NO_DOCUMENT", "NO_UPLOAD", "BAD_DOCUMENT", "BAD_HASH", "BAD_CHUNK", "SIZE_CONFLICT", "NO_FILE", "NOT_COMPLETE", "BAD_RANGE"],
  ...["TOO_MANY_TRIES", "BAD_BYTES", "NO_BYTES", "BUSY", "COPY_BROKEN"],
  ...["ABORTED", "CANCELLED", "CONNECTION", "CONNECTION_CLOSED", "FORBIDDEN", "HTTP_STATUS", "INTERNAL_ERROR", "NETWORK_ERROR", "NOT_FOUND", "NO_HANDLER"],
  ...["BAD_REQUEST", "PAYLOAD_TOO_LARGE", "RATE_LIMITED", "TIMEOUT", "UNAUTHORIZED", "UNAVAILABLE", "VALIDATION_ERROR"],
]);
const SYSTEM_CODE = /^E[A-Z0-9]{2,20}$/;

/** This function gives the `error.type` of a point. Another code is `_OTHER`: a caller can put any text in it, and each text makes a new series. */
function pointErrorType(error: unknown, type: string): string {
  const fromCode = (error as { code?: unknown } | null | undefined)?.code === type;
  return !fromCode || METRIC_CODES.has(type) || SYSTEM_CODE.test(type) ? type : "_OTHER";
}

/** This function records a failed step of the journal of the open uploads, as a log record in the context of the active span. */
export function noteJournalFailure(step: "put" | "stored" | "part" | "list" | "get" | "remove", error: unknown): void {
  const type = errorTypeOf(error);
  logs.getLogger(MEDIA_SCOPE).emit({
    eventName: MEDIA_JOURNAL_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `The journal of the open uploads failed at the step ${step}: ${type}`,
    attributes: { [MEDIA_ATTRIBUTES.journalStep]: step, [MEDIA_ATTRIBUTES.errorType]: type },
    context: context.active(),
  });
}

/** This function records an error of the function `onProgress` of a caller. The upload goes on, so the record has the level WARN. */
export function noteProgressFailure(error: unknown): void {
  const type = errorTypeOf(error);
  logs.getLogger(MEDIA_SCOPE).emit({
    eventName: MEDIA_FAILURE_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `The function onProgress of an upload failed, and the upload goes on: ${type}`,
    attributes: { [MEDIA_ATTRIBUTES.method]: "media.upload", [MEDIA_ATTRIBUTES.errorType]: type },
    context: context.active(),
  });
}

/** This function records the open uploads that a journal could not read and removed, as one log record with their count. */
export function noteUnreadableUploads(count: number): void {
  logs.getLogger(MEDIA_SCOPE).emit({
    eventName: MEDIA_JOURNAL_EVENT,
    severityNumber: SeverityNumber.WARN,
    severityText: "WARN",
    body: `The journal of the open uploads removed ${String(count)} old records that it could not read`,
    attributes: { [MEDIA_ATTRIBUTES.journalStep]: "list", [MEDIA_ATTRIBUTES.errorType]: "UNREADABLE", [MEDIA_ATTRIBUTES.damaged]: count },
    context: context.active(),
  });
}

/** The report of a result: the outcome, the attributes of the point and the span, and the attributes of the span only. */
export interface MediaCallReport {
  readonly outcome: "ok" | "refused" | "error";
  /** The `error.type` of a result with the outcome `error`: the call gave an answer, and the answer tells a failure. */
  readonly errorType?: string;
  readonly attributes?: Attributes;
  readonly spanAttributes?: Attributes;
}

/** The options of `observedMediaCall()`. */
export interface MediaObserveOptions {
  /** The histogram of the point: of the calls of the procedures, of the uploads or of the copies. The default is `calls`. */
  readonly histogram?: "calls" | "uploads" | "copies";
  /** This function tells if an error is a stop that the caller wanted. A stop has no error status and no log record. */
  readonly stopped?: (error: unknown) => boolean;
  /** This function gives the attributes of the span at the end of the call, also after an error or a stop. */
  readonly spanAttributes?: () => Attributes;
}

/**
 * This function observes one call of a procedure in an active span. It records the duration in the histogram, and a log
 * record for a failure. The error goes to the caller.
 *
 * @param method - The name of the procedure, for example `media.ref.read`.
 * @param attributes - The attributes of the point and the span from the input.
 * @param run - The call.
 * @param report - This function gives the outcome and the attributes of the result.
 * @param options - The histogram of the point, and the errors that are a stop.
 */
export function observedMediaCall<T>(method: string, attributes: Attributes, run: () => Promise<T>, report: (value: T) => MediaCallReport, options: MediaObserveOptions = {}): Promise<T> {
  const started = now();
  const base: Attributes = { [MEDIA_ATTRIBUTES.method]: method, ...attributes };
  return trace.getTracer(MEDIA_SCOPE).startActiveSpan(method, { kind: SpanKind.INTERNAL, attributes: base }, async (span) => {
    let point = base;
    const fail = (type: string, pointType = type): void => {
      const failure = { ...point, [MEDIA_ATTRIBUTES.outcome]: "error", [MEDIA_ATTRIBUTES.errorType]: type };
      point = { ...failure, [MEDIA_ATTRIBUTES.errorType]: pointType };
      span.setAttributes(failure);
      span.setStatus({ code: SpanStatusCode.ERROR, message: type });
      logs.getLogger(MEDIA_SCOPE).emit({
        eventName: MEDIA_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: `The procedure ${method} failed: ${type}`,
        attributes: failure,
        context: context.active(),
      });
    };
    try {
      const value = await run();
      const result = report(value);
      point = { ...point, ...result.attributes, [MEDIA_ATTRIBUTES.outcome]: result.outcome };
      span.setAttributes({ ...point, ...result.spanAttributes });
      if (result.outcome === "error") fail(result.errorType ?? "_OTHER");
      return value;
    } catch (error) {
      if (options.stopped?.(error) === true) {
        point = { ...point, [MEDIA_ATTRIBUTES.outcome]: "stopped" };
        span.setAttributes(point);
        throw error;
      }
      const type = errorTypeOf(error);
      span.addEvent("exception", { "exception.type": type });
      fail(type, pointErrorType(error, type));
      throw error;
    } finally {
      if (options.spanAttributes !== undefined) span.setAttributes(options.spanAttributes());
      span.end();
      instrumentsOf()[options.histogram ?? "calls"].record((now() - started) / 1000, point);
    }
  });
}
