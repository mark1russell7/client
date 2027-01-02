/**
 * One wait for all the reads of a process, for the rate limits of GitHub. `createRestClient` waits for its own requests. This hold is
 * for a program that has its own transport, for example one that also sends GraphQL queries.
 *
 * Many programs use one account, so another program can use up the calls of the hour. A program that counts a refused read as a
 * failure loses its data. GitHub tells the end of a refusal in its headers, so the hold waits for that time and sends the read again.
 */

import { delay } from "@mark1russell7/algebra/clock";
import { platformClock, type Clock } from "@mark1russell7/service/clock";
import { logs, SeverityNumber } from "@opentelemetry/api";
import { isRateRefusal, rateWaitMs } from "./rate-rules.js";
import type { RestReply } from "./rest.js";

const SCOPE = "@procedures/gh";

/** The options of a hold. A test gives a clock that does not wait. */
export interface RateHoldOptions {
  /** The most time that all the waits of the process take. The default holds one reset of the hour and a few short waits. */
  readonly budgetMs?: number;
  /** This clock gives the time and the waits. The default is the clock of the platform, and a wait keeps a Node process alive. */
  readonly clock?: Clock | undefined;
  /** This signal ends a wait, and no read starts after it. The caller gets the reason of the signal. */
  readonly signal?: AbortSignal | undefined;
  /** This function gives the time in milliseconds. The default is the time of `clock`. */
  readonly now?: () => number;
  /** This function waits. The default is a wait on `clock`. */
  readonly pause?: (ms: number) => Promise<unknown>;
  /** This function gets one line for each hold. */
  readonly say?: (line: string) => void;
}

/** The default of `budgetMs`. GitHub resets the calls of an account one time in each hour. */
export const HOLD_BUDGET_MS: number = 75 * 60_000;

/** This function tells if an answer is a refusal for the rate, of REST or of GraphQL. */
export function refusedForRate(reply: RestReply): boolean {
  return isRateRefusal(reply);
}

/**
 * This function makes the hold of a process. The hold sends a read, and it sends the read again after a refusal for the rate.
 * During a wait, no other read of the hold starts. When the wait is longer than the rest of the budget, the caller gets the refusal.
 * Each hold writes one WARN record.
 */
export function rateHold(options: RateHoldOptions = {}): (read: () => Promise<RestReply>) => Promise<RestReply> {
  const { budgetMs = HOLD_BUDGET_MS, signal, say = () => undefined } = options;
  const clock = options.clock ?? platformClock();
  const now = options.now ?? (() => clock.now());
  const pause = options.pause ?? ((ms) => delay(clock, ms, signal));
  let until = Number.NEGATIVE_INFINITY;
  let holds = 0;
  let waited = 0;
  let strikes = 0;
  return async (read) => {
    for (;;) {
      for (let left = until - now(); left > 0; left = until - now()) {
        await pause(left);
        signal?.throwIfAborted();
      }
      signal?.throwIfAborted();
      const before = holds;
      const reply = await read();
      if (!refusedForRate(reply)) {
        if (holds === before) strikes = 0;
        return reply;
      }
      // Many reads go at the same time. A read that started before the hold has the same refusal, so it waits for the same end.
      if (holds !== before) continue;
      const wait = rateWaitMs(reply, strikes);
      if (waited + wait > budgetMs) return reply;
      strikes++;
      holds++;
      waited += wait;
      until = now() + wait;
      const seconds = Math.ceil(wait / 1000);
      logs.getLogger(SCOPE).emit({
        severityNumber: SeverityNumber.WARN,
        severityText: "WARN",
        body: `the rate limit refused a read (HTTP ${reply.status}), so the reads wait ${seconds} s`,
        attributes: { "http.response.status_code": reply.status, "gh.rate.wait": seconds },
      });
      say(`github: the rate limit refused a read (HTTP ${reply.status}). The reads wait ${seconds} s.`);
    }
  };
}
