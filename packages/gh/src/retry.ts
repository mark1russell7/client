/**
 * `@procedures/gh/retry`: a read of GitHub that starts again after a fault of GitHub or of the link to it.
 *
 * GitHub gives a 5xx status or no answer at times, and one such reply must not end a long run. `retryRead` starts the read again
 * after a wait. The rules are:
 *
 * - A time limit, a 5xx status, no link and a cut answer start the read again. The last fault goes to the caller.
 * - A 4xx status is an answer, so it ends the read at once. A rate limit also ends it: its wait is longer than the wait of a retry.
 * - A write gets one try. After a 504, a caller cannot know if GitHub did the write, and a second try can do it two times.
 *
 * Each read has one span with the count of its tries, and each try counts in one metric. Each new try writes one WARN record. With no
 * SDK, the API of OpenTelemetry does nothing. The loop is `retry` of `@mark1russell7/service`. This entry point registers no procedures.
 */

import { retry, type Backoff } from "@mark1russell7/service";
import type { Clock } from "@mark1russell7/service/clock";
import { booleanOf, fieldOf, numberOf, textOf } from "@mark1russell7/optional/read";
import { logs, metrics, SeverityNumber, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { isCount } from "./api.js";
import { ghApiArgs, ghApiMethod } from "./api-words.js";
import { describeGh } from "./calls.js";
import { commandFault, ReadFaultError, type ReadFault, type ReadFaultKind } from "./read-fault.js";

/** The scope name of the span, the metrics and the records of `retryRead`. */
export const RETRY_SCOPE = "@procedures/gh";

/** The names of the two metrics of `retryRead`: the count of the tries, and the time of a read with all its tries. */
export const RETRY_METRICS = { tries: "gh.read.tries", duration: "gh.read.duration" } as const;

/** The names of the attributes of `retryRead`. */
export const RETRY_ATTRIBUTES = {
  /** The name of the call, for example `GET /repos/{owner}/{repo}/pulls/{number}` (metrics) */
  call: "gh.call",
  /** The outcome of a try or of a read: `ok`, `retried` or `failed` (metrics) */
  outcome: "gh.outcome",
  /** The count of the tries of a read (span), and the number of the try that failed (record) */
  tries: "gh.tries",
  /** The kind of the fault (span, metrics and records) */
  errorType: "error.type",
} as const;

/** The policy of a retry: the most tries, the first try included, and the wait before each next try. */
export interface RetryPolicy {
  readonly tries: number;
  readonly backoff: Backoff;
}

/** The default policy: 4 tries, with waits of 1 s, 2 s and 4 s. A random part takes up to a half of each wait. */
export const RETRY_DEFAULTS: RetryPolicy = { tries: 4, backoff: { base: 1_000, factor: 2, cap: 30_000, jitter: { kind: "subtract", fraction: 0.5 } } };

/** The kinds of a fault that can pass with a new try. */
const PASSING_KINDS: ReadonlySet<ReadFaultKind> = new Set<ReadFaultKind>(["timeout", "server-error", "no-link", "cut-answer"]);

/** This function tells if a new try can pass after this fault. A program that did not start gives no such fault. */
export function canPass(fault: ReadFault): boolean {
  return PASSING_KINDS.has(fault.kind) && fault.away !== false;
}

/**
 * This function gives the fault of an error that a read threw, or null for an error that is not of GitHub. It reads a `ReadFaultError`,
 * and an error with an `exitCode` and its `stderr`, for example the `GhError` of the procedures. A program that a time limit stopped
 * has the exit code 1 also, so the field `end` of the error tells the cause first.
 */
export function faultOfError(error: unknown): ReadFault | null {
  if (error instanceof ReadFaultError) return error.fault;
  const end = fieldOf(error, "end");
  if (booleanOf(end, "timedOut") === true) {
    const limit = numberOf(end, "timeLimitMs");
    return { kind: "timeout", text: limit === undefined ? "the time limit stopped gh" : `the time limit of ${limit} ms stopped gh`, away: true };
  }
  const code = numberOf(error, "exitCode");
  const stderr = textOf(error, "stderr");
  return code === undefined || stderr === undefined ? null : commandFault({ code, stdout: "", stderr });
}

/** The second words of the commands of gh that only read. */
const READ_WORDS: ReadonlySet<string> = new Set(["list", "view", "status", "checks", "diff"]);

/** Some short flags in one word, for example `-iXPOST`. `ghApiArgs` does not read the flags after the first one. */
const FLAG_GROUP = /^-[^-XHfFqtp]./;

/**
 * This function tells if a call of gh only reads, from its arguments. It is true for a GET of the API, for a GraphQL query with no
 * mutation, and for commands such as `gh pr view`. It is false for each call that it does not know.
 */
export function isReadCall(args: readonly string[]): boolean {
  if (args[0] !== "api") return args[0] === "search" || READ_WORDS.has(args[1] ?? "");
  const call = ghApiArgs(args);
  if (call.endpoint === undefined || call.input !== undefined || args.some((arg) => FLAG_GROUP.test(arg))) return false;
  if (!/(?:^|\/)graphql$/.test(call.endpoint)) return ghApiMethod(call) === "GET";
  const queries = call.fields.filter((field) => field.name === "query");
  return queries.length === 1 && queries.every(({ value }) => !value.startsWith("@") && !/\bmutation\b/.test(value));
}

/** The options of `retryRead`. */
export interface RetryReadOptions {
  /** The default is `RETRY_DEFAULTS`. */
  readonly policy?: RetryPolicy | undefined;
  /** It tells if a second try does no harm. The default is `isReadCall` of the arguments. */
  readonly repeatable?: boolean | undefined;
  /** This function gives the fault of an error of the read. The default is `faultOfError`. */
  readonly faultOf?: ((error: unknown) => ReadFault | null) | undefined;
  /** This clock gives the waits. The default is the real clock. A test gives a fake clock. */
  readonly clock?: Clock | undefined;
  /** This function gives the random part of each wait, from 0 up to 1. The default is `Math.random`. */
  readonly random?: (() => number) | undefined;
  /** This signal stops the waits. The read then throws the reason of the signal. */
  readonly signal?: AbortSignal | undefined;
}

/**
 * This function does the read of the arguments `args` of gh, and does it again after a fault that can pass. `read` starts the program
 * one time, and it throws for a failed command. The last error goes to the caller as it is. A count of tries that is not a whole number
 * gives a `RangeError`, and 0 is one try.
 */
export async function retryRead<T>(args: readonly string[], read: (attempt: number) => Promise<T>, options: RetryReadOptions = {}): Promise<T> {
  const { tries, backoff } = options.policy ?? RETRY_DEFAULTS;
  if (!isCount(tries)) throw new RangeError(`The tries of a read are not a whole number: ${tries}`);
  const most = (options.repeatable ?? isReadCall(args)) ? Math.max(1, tries) : 1;
  const faultOf = options.faultOf ?? faultOfError;
  const { name, attributes } = describeGh(args);
  const { call, outcome, tries: triesKey, errorType } = RETRY_ATTRIBUTES;
  const meter = metrics.getMeter(RETRY_SCOPE);
  const tryCount = meter.createCounter(RETRY_METRICS.tries, { unit: "{try}", description: "The tries of the reads of GitHub." });
  const duration = meter.createHistogram(RETRY_METRICS.duration, { unit: "s", description: "The time of a read of GitHub with all its tries." });
  const from = performance.now();

  return trace.getTracer(RETRY_SCOPE).startActiveSpan(name, { kind: SpanKind.INTERNAL, attributes }, async (span) => {
    let count = 0;
    let end: Record<string, string> = { [outcome]: "ok" };
    try {
      return await retry(
        async (attempt) => {
          count = attempt;
          try {
            const value = await read(attempt);
            tryCount.add(1, { [call]: name, [outcome]: "ok" });
            return value;
          } catch (error) {
            const fault = faultOf(error);
            const again = fault !== null && canPass(fault) && attempt < most && options.signal?.aborted !== true;
            const kind = fault?.kind ?? "other";
            tryCount.add(1, { [call]: name, [outcome]: again ? "retried" : "failed", [errorType]: kind });
            // The record has no text of the program: the words of an answer can hold a title or a name
            if (again) {
              const body = `${name} failed (${kind}) in try ${attempt} of ${most}, so it starts again`;
              logs.getLogger(RETRY_SCOPE).emit({ severityNumber: SeverityNumber.WARN, severityText: "WARN", body, attributes: { ...attributes, [triesKey]: attempt, [errorType]: kind } });
            }
            throw error;
          }
        },
        {
          ...backoff,
          tries: most,
          clock: options.clock,
          random: options.random,
          signal: options.signal,
          retryable: (error) => {
            const fault = faultOf(error);
            return fault !== null && canPass(fault);
          },
        },
      );
    } catch (error) {
      const kind = faultOf(error)?.kind ?? "other";
      end = { [outcome]: "failed", [errorType]: kind };
      span.setAttribute(errorType, kind);
      span.setStatus({ code: SpanStatusCode.ERROR, message: kind });
      options.signal?.throwIfAborted();
      throw error;
    } finally {
      span.setAttribute(triesKey, count);
      duration.record((performance.now() - from) / 1000, { [call]: name, ...end });
      span.end();
    }
  });
}
