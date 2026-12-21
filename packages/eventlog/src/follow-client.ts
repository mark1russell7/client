/**
 * The follow client of a page: the events of a topic from a cursor, through the stream procedure `eventlog.follow` of a
 * host.
 *
 * - The client keeps the cursor of the last item. After a failure that a retry can repair, it starts a new call from
 *   that cursor, after a backoff. Thus the page gets each event one time, in the order of the log, also after a cut.
 * - A cut connection, `UNAVAILABLE`, `TIMEOUT` and `SLOW_CONSUMER` are failures that a retry can repair. A call that
 *   ends with no error is one too, because a follow ends only with an error or with the signal.
 * - A cursor that the log does not know gives one item `reset`, and the follow ends. The page then takes a new snapshot.
 * - Each other error ends the follow with a `FollowClientError`. A count of `maxAttempts` failures in sequence with no
 *   item also ends it.
 * - The signal, or a stop of the loop of the reader, stops the call.
 *
 * Each call is a span `eventlog.follow.client`, and each read of the stream occurs in the context of the span. Thus the
 * call carries the trace of the page to the host. This module imports no Node built-in, so a page can use it.
 */

import { delay, platformClock, type Clock } from "@mark1russell7/algebra/clock";
import { backoffDelay, type Backoff } from "@mark1russell7/service/backoff";
import { context } from "@opentelemetry/api";
import { CURSOR_UNKNOWN } from "./cursor.js";
import type { FollowItem } from "./follow-stream.js";
import type { Topic } from "./log.js";
import { startFollowClientCall } from "./telemetry.js";

/** The method of the stream procedure of a follow. */
export const FOLLOW_METHOD: { readonly service: "eventlog"; readonly operation: "follow" } = Object.freeze({ service: "eventlog", operation: "follow" } as const);

/** The default count of failures in sequence with no item. */
export const DEFAULT_FOLLOW_ATTEMPTS = 10;

/** The default backoff: from 250 ms, two times as long at each try, at most 30 s, with full jitter. */
export const DEFAULT_FOLLOW_BACKOFF: Backoff = Object.freeze({ base: 250, factor: 2, cap: 30_000, jitter: Object.freeze({ kind: "subtract", fraction: 1 } as const) });

/** The codes of failures that a retry can repair, also when the error does not say `retryable`. */
const RETRY_CODES: ReadonlySet<string> = new Set(["UNAVAILABLE", "TIMEOUT", "CONNECTION_CLOSED", "SLOW_CONSUMER", "ENDED"]);

/** The part of a client of procedures that the follow uses: `Client` of `@procedures/client` has it. */
export interface FollowStreamClient {
  stream<TReq, TRes>(method: { readonly service: string; readonly operation: string }, payload: TReq, options?: { readonly signal?: AbortSignal | undefined }): AsyncIterable<TRes>;
}

/** An item of the follow client: an item of the follow of the host, or a `reset` that ends the follow. */
export type FollowClientItem = FollowItem | { readonly kind: "reset"; readonly reason: typeof CURSOR_UNKNOWN };

/** A failure of a call that a retry can repair, as the function `onRetry` gets it. */
export interface FollowRetry {
  /** The code of the failure. */
  readonly code: string;
  /** The count of failures in sequence with no item, from 1. */
  readonly failures: number;
  /** The time before the next call, in ms. */
  readonly delayMs: number;
}

/** The options of the follow client. */
export interface FollowLogOptions {
  readonly client: FollowStreamClient;
  readonly topic: Topic;
  /** The cursor of the last item that the page has. An absent value starts at the first event. */
  readonly cursor?: string | undefined;
  /** The highest count of events of one item. */
  readonly limit?: number | undefined;
  /** The signal that ends the follow. */
  readonly signal?: AbortSignal | undefined;
  /** The clock of the backoff. The default does not keep the process alive. */
  readonly clock?: Clock | undefined;
  /** The backoff before each call after a failure. */
  readonly backoff?: Backoff | undefined;
  /** The highest count of failures in sequence with no item. */
  readonly maxAttempts?: number | undefined;
  /** The random numbers of the jitter, from 0 up to 1. */
  readonly random?: (() => number) | undefined;
  /** This function gets each failure that a retry can repair, for example to show the state of the connection. */
  readonly onRetry?: ((retry: FollowRetry) => void) | undefined;
}

/** The error that ends the follow client. */
export class FollowClientError extends Error {
  override readonly name = "FollowClientError";

  readonly code: string;
  readonly retryable: boolean;
  /** The count of failures in sequence with no item. */
  readonly failures: number;

  constructor(code: string, message: string, retryable: boolean, failures: number) {
    super(message);
    this.code = code;
    this.retryable = retryable;
    this.failures = failures;
  }
}

/** The code and the flag of a thrown value. A value with no code is a cut connection. */
function failureOf(error: unknown): { readonly code: string; readonly retryable: boolean; readonly message: string } {
  const fields = (typeof error === "object" && error !== null ? error : {}) as { readonly code?: unknown; readonly retryable?: unknown; readonly message?: unknown };
  const message = typeof fields.message === "string" ? fields.message : String(error);
  if (typeof fields.code !== "string") return { code: "CONNECTION_CLOSED", retryable: true, message };
  return { code: fields.code, retryable: fields.retryable === true || RETRY_CODES.has(fields.code), message };
}

/** The item of a value of the stream, or undefined for an item of another kind: a newer host can send it. */
function itemOf(value: unknown): FollowItem | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const item = value as { readonly kind?: unknown; readonly cursor?: unknown; readonly events?: unknown };
  if (typeof item.cursor !== "string") return undefined;
  if (item.kind === "caught-up") return value as FollowItem;
  if (item.kind === "events" && Array.isArray(item.events)) return value as FollowItem;
  return undefined;
}

/** This function follows a topic of the log of a host until the signal ends it. It throws a `FollowClientError`. */
export async function* followLog(options: FollowLogOptions): AsyncGenerator<FollowClientItem, void> {
  const { client, topic, limit, signal, onRetry } = options;
  const clock = options.clock ?? platformClock({ unref: true });
  const backoff = options.backoff ?? DEFAULT_FOLLOW_BACKOFF;
  const maxAttempts = options.maxAttempts ?? DEFAULT_FOLLOW_ATTEMPTS;
  let cursor = options.cursor;
  let failures = 0;
  let attempt = 0;
  const aborted = (): boolean => signal?.aborted === true;

  while (!aborted()) {
    attempt += 1;
    const call = startFollowClientCall(attempt);
    const controller = new AbortController();
    const stop = (): void => controller.abort(signal?.reason);
    signal?.addEventListener("abort", stop, { once: true });
    const input = { topic, ...(cursor === undefined ? {} : { cursor }), ...(limit === undefined ? {} : { limit }) };
    let failure: ReturnType<typeof failureOf> | undefined;
    let iterator: AsyncIterator<unknown> | undefined;
    try {
      const stream = context.with(call.context, () => client.stream<typeof input, unknown>(FOLLOW_METHOD, input, { signal: controller.signal }));
      const opened = stream[Symbol.asyncIterator]();
      iterator = opened;
      for (;;) {
        const step = await context.with(call.context, () => opened.next());
        if (step.done === true) break;
        const item = itemOf(step.value);
        if (item === undefined) continue;
        failures = 0;
        cursor = item.cursor;
        if (item.kind === "events") call.received(item.events.length);
        yield item;
      }
      failure = { code: "ENDED", retryable: true, message: "The host ended the follow." };
    } catch (error) {
      failure = failureOf(error);
    } finally {
      signal?.removeEventListener("abort", stop);
      // A reader that stops its loop ends the generator here, with no failure: the call ends with it.
      controller.abort();
      void iterator?.return?.()?.catch(() => undefined);
      if (failure === undefined || aborted()) call.end("ended");
    }
    if (aborted()) return;
    if (failure.code === CURSOR_UNKNOWN) {
      call.end("reset", failure.code);
      yield { kind: "reset", reason: CURSOR_UNKNOWN };
      return;
    }
    failures += 1;
    if (!failure.retryable || failures >= maxAttempts) {
      call.end("error", failure.code);
      const message = failure.retryable ? `The follow stopped after ${String(failures)} failures with no item: ${failure.message}` : failure.message;
      throw new FollowClientError(failure.code, message, failure.retryable, failures);
    }
    call.end("retry", failure.code);
    const delayMs = backoffDelay(backoff, failures, options.random);
    onRetry?.({ code: failure.code, failures, delayMs });
    try {
      await delay(clock, delayMs, signal);
    } catch {
      return;
    }
  }
}
