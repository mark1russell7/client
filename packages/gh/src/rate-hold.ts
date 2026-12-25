/**
 * One wait for all the reads of a process, for the rate limits of GitHub. `createRestClient` waits for its own requests. This hold is
 * for a program that has its own transport, for example one that also sends GraphQL queries.
 *
 * Many programs use one account, so another program can use up the calls of the hour. A program that counts a refused read as a
 * failure loses its data. GitHub tells the end of a refusal in its headers, so the hold waits for that time and sends the read again.
 */

import { isRateRefusal, rateWaitMs, type RestReply } from "./rest.js";

/** The options of a hold. A test gives a clock and a pause that do not wait. */
export interface RateHoldOptions {
  /** The most time that all the waits of the process take. The default holds one reset of the hour and a few short waits. */
  readonly budgetMs?: number;
  readonly now?: () => number;
  readonly pause?: (ms: number) => Promise<unknown>;
  /** This function gets one line for each hold. */
  readonly say?: (line: string) => void;
}

/** The default of `budgetMs`. GitHub resets the calls of an account one time in each hour. */
export const HOLD_BUDGET_MS: number = 75 * 60_000;

/** GraphQL refuses with the status 200 and an error of this type. */
const GRAPHQL_REFUSAL = "RATE_LIMITED";

/** This function tells if an answer is a refusal for the rate, of REST or of GraphQL. */
export function refusedForRate(reply: RestReply): boolean {
  if (isRateRefusal(reply)) return true;
  const errors = (reply.body as { readonly errors?: unknown } | null | undefined)?.errors;
  return Array.isArray(errors) && errors.some((error: { readonly type?: unknown } | null) => error?.type === GRAPHQL_REFUSAL);
}

/**
 * This function makes the hold of a process. The hold sends a read, and it sends the read again after a refusal for the rate.
 * During a wait, no other read of the hold starts. When the wait is longer than the rest of the budget, the caller gets the refusal.
 */
export function rateHold({ budgetMs = HOLD_BUDGET_MS, now = Date.now, pause = (ms) => new Promise((done) => setTimeout(done, ms)), say = () => undefined }: RateHoldOptions = {}): (read: () => Promise<RestReply>) => Promise<RestReply> {
  let until = 0;
  let holds = 0;
  let waited = 0;
  let strikes = 0;
  return async (read) => {
    for (;;) {
      for (let left = until - now(); left > 0; left = until - now()) await pause(left);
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
      say(`github: the rate limit refused a read (HTTP ${reply.status}). The reads wait ${Math.ceil(wait / 1000)} s.`);
    }
  };
}
