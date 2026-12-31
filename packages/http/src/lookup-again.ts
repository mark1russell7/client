/**
 * The next lookups of a public host whose first answer has only loopback addresses.
 *
 * On some test machines, the name of a public host resolves to an address such as `127.0.0.2` for a time. The host check
 * refuses that address, and the refusal stays. This module asks the same resolver again after a wait:
 *
 * - It connects to nothing, and it takes no address from another source. The host check examines each new answer.
 * - The wait starts at 1 second and doubles up to 8 seconds, with a random part. The loop is `retry` of `@mark1russell7/service`.
 * - The whole time is at most 30 seconds, and it ends before the time limit of the call. The signal of the call stops it.
 * - Each of these lookups gives an event on the active span and counts in one metric. Each loopback answer writes one WARN
 *   record. With no SDK, the API of OpenTelemetry does nothing.
 *
 * `policy.ts` loads this module only after such an answer. Thus a call with a good first answer does not load `retry`.
 */

import { retry } from "@mark1russell7/service";
import { backoffDelay, type Backoff } from "@mark1russell7/service/backoff";
import { delay, realClock, type Clock } from "@mark1russell7/algebra/clock";
import { logs, metrics, SeverityNumber, trace, type Attributes } from "@opentelemetry/api";

/** The scope name of the metric and the records of the host check. */
export const HOST_LOOKUP_SCOPE = "@procedures/http";

/** The counter of the lookups of a public host that first gave only loopback addresses, by outcome. */
export const HOST_LOOKUP_METRIC = "http.host.lookups";

/** The name of the span event of each of these lookups. */
export const HOST_LOOKUP_EVENT = "http.host.lookup";

/** The attributes of the event, the metric and the record. The metric has only the outcome. */
export const HOST_LOOKUP_ATTRIBUTES = {
  /** The host name (event and record) */
  host: "server.address",
  /** The outcome of the lookup: `HostLookupOutcome` (event, metric and record) */
  outcome: "http.host.lookup.outcome",
  /** The number of the lookup in the check, from 1 (event and record) */
  number: "http.host.lookup.number",
  /** The addresses of the answer (event and record) */
  addresses: "http.host.lookup.addresses",
  /** The time from the first answer, in seconds (event and record) */
  elapsed: "http.host.lookup.elapsed",
} as const;

/**
 * The outcome of a lookup.
 *
 * - `again`: a loopback answer, and one more lookup follows.
 * - `refused`: a loopback answer, and the check refuses the host.
 * - `recovered`: an address that the policy allows, after a loopback answer.
 * - `failed`: an error of the resolver, no answer before the limit, or another address that the policy refuses.
 */
export type HostLookupOutcome = "again" | "refused" | "recovered" | "failed";

/** The time that the last lookup keeps before the end, in milliseconds. */
const LAST_LOOKUP_MS = 1_000;

/** The waits: 1, 2, 4 and then 8 seconds. A random part takes up to a quarter of each wait. */
const BACKOFF: Backoff = { base: 1_000, factor: 2, cap: 8_000, jitter: { kind: "subtract", fraction: 0.25 } };

/** The most lookups. The shortest waits fill the longest time with 9 lookups, so the time is the real limit. */
const MOST_LOOKUPS = 12;

/** The parts of an answer that this module reads. */
export interface LookupAnswer {
  /** The addresses of the answer, as text. */
  readonly addresses: readonly string[];
  /** True when the policy allows one address or more. */
  readonly usable: boolean;
  /** True when each address is a loopback address that the policy refuses. */
  readonly loopback: boolean;
}

/** The input of `lookUpAgain()`. */
export interface LookupAgainOptions<Answer extends LookupAnswer> {
  readonly hostname: string;
  /** The first answer: only loopback addresses. */
  readonly first: Answer;
  /** This function asks the resolver one time, and examines the answer. */
  readonly lookUp: () => Promise<Answer>;
  /** The longest time from the first answer, in milliseconds. */
  readonly limitMs: number;
  /** The time that the call has left, in milliseconds. The lookups end one second before it. */
  readonly remainingMs?: number | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly clock?: Clock | undefined;
  readonly random?: (() => number) | undefined;
}

/** The last answer, with the count of the lookups and their time. */
export interface LookupEnd<Answer extends LookupAnswer> {
  readonly answer: Answer;
  readonly lookups: number;
  readonly elapsedMs: number;
}

/** A loopback answer, as the error of one try. It does not leave this module. */
class LoopbackAnswer extends Error {
  override readonly name = "LoopbackAnswer";
  /** True when the time has room for one more lookup. */
  readonly again: boolean;
  constructor(again: boolean) {
    super("The answer has only loopback addresses");
    this.again = again;
  }
}

/** This function writes the event, the point and the record of one lookup. */
function recordLookup(hostname: string, outcome: HostLookupOutcome, number: number, addresses: readonly string[], elapsedMs: number): void {
  const keys = HOST_LOOKUP_ATTRIBUTES;
  const attributes: Attributes = { [keys.host]: hostname, [keys.outcome]: outcome, [keys.number]: number, [keys.addresses]: [...addresses], [keys.elapsed]: elapsedMs / 1000 };
  trace.getActiveSpan()?.addEvent(HOST_LOOKUP_EVENT, attributes);
  metrics
    .getMeter(HOST_LOOKUP_SCOPE)
    .createCounter(HOST_LOOKUP_METRIC, { unit: "{lookup}", description: "The lookups of a public host that first gave only loopback addresses, by outcome." })
    .add(1, { [keys.outcome]: outcome });
  if (outcome !== "again" && outcome !== "refused") return;
  const next = outcome === "again" ? "the check looks it up again" : "the check refuses it";
  logs.getLogger(HOST_LOOKUP_SCOPE).emit({ severityNumber: SeverityNumber.WARN, severityText: "WARN", body: `A public host has only loopback addresses, and ${next}`, attributes });
}

/**
 * This function looks a host up again until an answer has another address than a loopback address, or until the time ends.
 * It gives the last answer. The caller refuses a loopback answer.
 *
 * @throws The reason of the signal after its abort, or the error of a lookup.
 */
export async function lookUpAgain<Answer extends LookupAnswer>(options: LookupAgainOptions<Answer>): Promise<LookupEnd<Answer>> {
  const { hostname, first, lookUp, limitMs, remainingMs = Infinity, signal, clock = realClock, random } = options;
  signal?.throwIfAborted();
  const started = clock.now();
  const elapsed = (): number => clock.now() - started;
  const budgetMs = Math.min(limitMs, remainingMs - LAST_LOOKUP_MS);
  /** The longest wait that still leaves the last lookup its time. */
  const room = (): number => Math.ceil(budgetMs - LAST_LOOKUP_MS - elapsed());
  let answer = first;
  let lookups = 1;

  const ended = new AbortController();
  const stop = (): void => ended.abort();
  signal?.addEventListener("abort", stop, { once: true });

  const tries = retry(
    async (attempt): Promise<void> => {
      if (attempt > 1) {
        lookups = attempt;
        let next: Answer;
        try {
          next = await lookUp();
        } catch (error) {
          if (!ended.signal.aborted) recordLookup(hostname, "failed", attempt, [], elapsed());
          throw error;
        }
        // The limit or the caller ended the check during this lookup
        if (ended.signal.aborted) return;
        answer = next;
      }
      if (!answer.loopback) {
        recordLookup(hostname, answer.usable ? "recovered" : "failed", attempt, answer.addresses, elapsed());
        return;
      }
      const again = attempt < MOST_LOOKUPS && room() > 0;
      recordLookup(hostname, again ? "again" : "refused", attempt, answer.addresses, elapsed());
      throw new LoopbackAnswer(again);
    },
    {
      ...BACKOFF,
      tries: MOST_LOOKUPS,
      clock,
      signal: ended.signal,
      // The last wait is shorter, so the last lookup comes near the end of the time
      delayOf: (_error, attempt) => Math.max(0, Math.min(backoffDelay(BACKOFF, attempt, random), room())),
      retryable: (error) => error instanceof LoopbackAnswer && error.again,
    },
  );
  try {
    // A lookup of the system has no signal: the limit ends the wait for it
    const late = delay(clock, Math.max(0, budgetMs), ended.signal).then(
      () => true,
      () => false,
    );
    if ((await Promise.race([tries.then(() => false), late])) && !signal?.aborted) recordLookup(hostname, "failed", lookups, [], elapsed());
  } catch (error) {
    signal?.throwIfAborted();
    if (!(error instanceof LoopbackAnswer)) throw error;
  } finally {
    ended.abort();
    signal?.removeEventListener("abort", stop);
  }
  signal?.throwIfAborted();
  return { answer, lookups, elapsedMs: elapsed() };
}
