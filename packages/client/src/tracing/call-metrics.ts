/**
 * The metrics of the calls: the calls that a host serves, and the calls that a client sends. This module uses
 * `@opentelemetry/api` only. With no registered meter provider, the API records nothing.
 *
 * Each point has the procedure and the status of the call. It has only attributes of low cardinality: a user id, a
 * session id or a request id makes one time series for each value. These ids are on the span and the log records.
 */
import { metrics } from "@opentelemetry/api";
import type { Attributes, Context, MeterProvider } from "@opentelemetry/api";
import type { ServerAddress } from "../client/types.js";
import { errorTypeOf, RPC_SYSTEM_NAME, rpcAttributes, SPAN_ATTRIBUTES, TRACER_NAME } from "./otel.js";

/** The name of the histogram of the RPC semantic conventions: the duration of each served call, in seconds */
export const CALL_DURATION = "rpc.server.call.duration";

/** The name of the histogram of the RPC semantic conventions: the duration of each try that a client sends, in seconds */
export const CLIENT_CALL_DURATION = "rpc.client.call.duration";

/**
 * The value of `rpc.method` for a call of a path that the server does not know, as the RPC semantic conventions give.
 * A caller can send each text as a path. The text itself makes one series for each value.
 */
export const OTHER_METHOD = "_OTHER";

/** The bucket boundaries that the RPC semantic conventions give, in seconds */
const BUCKETS = [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 0.75, 1, 2.5, 5, 7.5, 10];

/** The status of a call with no error */
const STATUS_OK = "OK";

/** The status of an error whose code is not a short name */
const STATUS_OTHER = "_OTHER";

/** A short name of an error. A handler chooses its codes, so a text or an id can be one. */
const SHORT_NAME = /^[A-Za-z0-9_.]{1,64}$/;
/** A short name of a reason of a refusal: words with dashes, as `write-not-allowed` */
const REASON_NAME = /^[a-z0-9_.-]{1,64}$/;
/** Six digits in sequence are an id, not a code: an SQLSTATE has five */
const LONG_NUMBER = /\d{6}/;

/** This function gives the status of a call for a metric: `OK`, else the code or the class of `error`, else `_OTHER`. */
export function metricStatusOf(error: unknown): string {
  if (error === undefined) return STATUS_OK;
  return shortName(errorTypeOf(error));
}

/** The name of the counter of the refused calls, by the reason of the refusal */
export const CALL_REFUSALS = "procedures.call.refusals";

/** The name of the counter of the calls that a deadline ended: a timeout, or the deadline of a capability */
export const CALL_DEADLINE_HITS = "procedures.call.deadline_hits";

/** The name of the histogram of the depth of the deepest nested call of each served call: 0 when it made no nested call */
export const CALL_DEPTH = "procedures.server.call.depth";

/** The name of the histogram of the number of nested calls of each served call */
export const CALL_NESTED = "procedures.server.call.nested";

/**
 * The name of the histogram of the time of the handler of each served call, in seconds. The part of the
 * interceptors and the validation is `rpc.server.call.duration` less this time.
 */
export const HANDLER_DURATION = "procedures.server.handler.duration";

/** The name of the counter of the tries that a client sends again: each try after the first try of a call */
export const CLIENT_RETRIES = "procedures.client.call.retries";

/** The name of the histogram of the wait of a call in a queue of a client before its send, in seconds */
export const CLIENT_QUEUE_DURATION = "procedures.client.queue.duration";

/** The name of the counter of the repeats of keyed calls that got the result of the first run, with no run of their own */
export const IDEMPOTENCY_HITS = "procedures.server.idempotency.hits";

/** The name of the counter of the operations of an idempotency store that failed. The call of such an operation continues. */
export const IDEMPOTENCY_STORE_FAILURES = "procedures.server.idempotency.store_failures";

/** The attribute of the place of the result of a repeat: `memory` or `store` */
export const IDEMPOTENCY_SOURCE = "procedures.idempotency.source";

/** The attribute of an operation of an idempotency store: `get`, `set` or `delete` */
export const IDEMPOTENCY_OPERATION = "procedures.idempotency.operation";

/** The attribute of the reason of a refusal: `depth`, `clearance`, `effects-exceeded` and so on */
export const REFUSAL_REASON = "procedures.refusal.reason";

/** The attribute of the name of a queue of a client: `rate_limit` */
export const QUEUE_NAME = "procedures.queue.name";

/** The attribute that is true for a nested call: a call that the handler of another call made */
export const NESTED_CALL = "procedures.call.nested";

/** The bucket boundaries of a depth, in levels of nested calls */
const DEPTH_BUCKETS = [0, 1, 2, 3, 4, 6, 8, 12, 16, 32, 64];
/** The bucket boundaries of a count of nested calls */
const COUNT_BUCKETS = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** The kind, the unit, the description and the buckets of each instrument of this module */
const INSTRUMENTS: Readonly<Record<string, { kind: "histogram" | "counter"; unit: string; description: string; buckets?: number[] }>> = {
  [CALL_DURATION]: { kind: "histogram", unit: "s", description: "The duration of calls. The count gives the rate, and the points with error.type give the errors.", buckets: BUCKETS },
  [CLIENT_CALL_DURATION]: { kind: "histogram", unit: "s", description: "The duration of calls. The count gives the rate, and the points with error.type give the errors.", buckets: BUCKETS },
  [HANDLER_DURATION]: { kind: "histogram", unit: "s", description: "The time of the handler of a served call, without the interceptors and the validation.", buckets: BUCKETS },
  [CLIENT_QUEUE_DURATION]: { kind: "histogram", unit: "s", description: "The wait of a call in a queue of a client before its send.", buckets: BUCKETS },
  [CALL_DEPTH]: { kind: "histogram", unit: "{call}", description: "The depth of the deepest nested call of a served call.", buckets: DEPTH_BUCKETS },
  [CALL_NESTED]: { kind: "histogram", unit: "{call}", description: "The number of nested calls of a served call.", buckets: COUNT_BUCKETS },
  [CALL_REFUSALS]: { kind: "counter", unit: "{call}", description: "The calls that a capability, a policy or a rule refused, by reason." },
  [CALL_DEADLINE_HITS]: { kind: "counter", unit: "{call}", description: "The calls that a timeout or the deadline of a capability ended." },
  [IDEMPOTENCY_HITS]: { kind: "counter", unit: "{call}", description: "The repeats of keyed calls that got the result of the first run." },
  [IDEMPOTENCY_STORE_FAILURES]: { kind: "counter", unit: "{operation}", description: "The operations of an idempotency store that failed." },
  [CLIENT_RETRIES]: { kind: "counter", unit: "{try}", description: "The tries of a client after the first try of a call." },
};

/** A histogram or a counter: both record a value with attributes in a context */
interface Instrument {
  record(value: number, attributes: Attributes, from: Context): void;
}

/** The instruments of each meter provider, by name. A program or a test can replace the global provider. */
const instruments = new WeakMap<MeterProvider, Map<string, Instrument>>();

function instrument(name: string): Instrument {
  const provider = metrics.getMeterProvider();
  let named = instruments.get(provider);
  if (named === undefined) instruments.set(provider, (named = new Map()));
  let found = named.get(name);
  if (found === undefined) {
    const spec = INSTRUMENTS[name]!;
    const meter = provider.getMeter(TRACER_NAME);
    if (spec.kind === "histogram") {
      found = meter.createHistogram(name, { unit: spec.unit, description: spec.description, ...(spec.buckets ? { advice: { explicitBucketBoundaries: spec.buckets } } : {}) });
    } else {
      const counter = meter.createCounter(name, { unit: spec.unit, description: spec.description });
      found = { record: (value, attributes, from) => counter.add(value, attributes, from) };
    }
    named.set(name, found);
  }
  return found;
}

/** This function gives `value` when it is a short name, else `_OTHER`: a point has no text of high cardinality */
function shortName(value: unknown, pattern: RegExp = SHORT_NAME): string {
  return typeof value === "string" && pattern.test(value) && !LONG_NUMBER.test(value) ? value : STATUS_OTHER;
}

function record(name: string, attributes: Attributes, durationMs: number, error: unknown, from: Context): void {
  const status = metricStatusOf(error);
  instrument(name).record(
    durationMs / 1000,
    { ...attributes, [SPAN_ATTRIBUTES.rpcStatusCode]: status, ...(error === undefined ? {} : { [SPAN_ATTRIBUTES.errorType]: status }) },
    from,
  );
}

/**
 * This function records one served call of the procedure `method` (a name with dots). `from` is the context of the
 * call: the SDK of otel-ts copies its context keys of low cardinality to the point.
 */
export function recordServedCall(method: string, durationMs: number, error: unknown, from: Context): void {
  record(CALL_DURATION, rpcAttributes(method), durationMs, error, from);
}

/**
 * This function records one try that a client sends to the procedure `method` (a name with dots). `server` is the
 * address of the transport, when it has one. `from` is the context of the try.
 */
export function recordClientCall(method: string, server: ServerAddress | undefined, durationMs: number, error: unknown, from: Context): void {
  record(CLIENT_CALL_DURATION, rpcAttributes(method, server), durationMs, error, from);
}

/** The errors that a point of `CALL_REFUSALS` or `CALL_DEADLINE_HITS` has: an error that goes up through its callers counts one time */
const counted = new WeakSet<object>();

/** The reason of a refusal of the call policy of a host, by the code of its error */
const POLICY_REASONS: Readonly<Record<string, string>> = { NOT_EXPOSED: "not-exposed", NOT_DECLARED: "not-declared" };

/**
 * This function counts one refusal of a call of `method`, when no point has `error` yet. A `FORBIDDEN` error gives
 * its reason, else `_OTHER`. A refusal of the call policy gives `not-exposed` or `not-declared`. The function gives
 * true when it counted the error.
 */
export function recordRefusal(method: string, depth: number, error: unknown, from: Context): boolean {
  if (typeof error !== "object" || error === null || counted.has(error)) return false;
  const code = (error as { code?: unknown }).code;
  const reason = code === "FORBIDDEN" ? shortName((error as { reason?: unknown }).reason, REASON_NAME) : typeof code === "string" ? POLICY_REASONS[code] : undefined;
  if (reason === undefined) return false;
  counted.add(error);
  instrument(CALL_REFUSALS).record(1, { ...rpcAttributes(method), [REFUSAL_REASON]: reason, [NESTED_CALL]: depth > 0 }, from);
  return true;
}

/**
 * This function counts one call of `method` that a deadline ended. `error` is the `TIMEOUT` error of the deadline:
 * the same error counts one time.
 */
export function recordDeadlineHit(method: string, depth: number, error: object, from: Context): void {
  if (counted.has(error)) return;
  counted.add(error);
  instrument(CALL_DEADLINE_HITS).record(1, { ...rpcAttributes(method), [NESTED_CALL]: depth > 0 }, from);
}

/** This function counts one repeat of a keyed call of `method`. `source` is the place of its result. */
export function recordIdempotencyHit(method: string, source: "memory" | "store", from: Context): void {
  instrument(IDEMPOTENCY_HITS).record(1, { ...rpcAttributes(method), [IDEMPOTENCY_SOURCE]: source }, from);
}

/** This function counts one operation of an idempotency store that failed. */
export function recordIdempotencyStoreFailure(operation: "get" | "set" | "delete", from: Context): void {
  instrument(IDEMPOTENCY_STORE_FAILURES).record(1, { [SPAN_ATTRIBUTES.rpcSystemName]: RPC_SYSTEM_NAME, [IDEMPOTENCY_OPERATION]: operation }, from);
}

/** This function records the deepest nested level and the number of nested calls of one served call of `method`. */
export function recordCallTree(method: string, deepest: number, nested: number, from: Context): void {
  const attributes = rpcAttributes(method);
  instrument(CALL_DEPTH).record(deepest, attributes, from);
  instrument(CALL_NESTED).record(nested, attributes, from);
}

/** This function records the time of the handler of one served call of `method`, with the status of the handler. */
export function recordHandler(method: string, durationMs: number, error: unknown, from: Context): void {
  record(HANDLER_DURATION, rpcAttributes(method), durationMs, error, from);
}

/** This function counts one try of `method` after the first try of its call. `server` is the address of the transport. */
export function recordClientRetry(method: string, server: ServerAddress | undefined, from: Context): void {
  instrument(CLIENT_RETRIES).record(1, rpcAttributes(method, server), from);
}

/** This function records the wait of one call in the queue `queue` of a client (`rate_limit`), in milliseconds. */
export function recordClientQueueWait(queue: string, waitMs: number, from: Context): void {
  instrument(CLIENT_QUEUE_DURATION).record(Math.max(0, waitMs) / 1000, { [SPAN_ATTRIBUTES.rpcSystemName]: RPC_SYSTEM_NAME, [QUEUE_NAME]: shortName(queue) }, from);
}
