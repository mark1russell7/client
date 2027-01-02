/**
 * One wait for all the reads of a process, for the rate limits of GitHub. `createRestClient` waits for its own requests. This hold is
 * for a program that has its own transport, for example one that also sends GraphQL queries.
 *
 * Many programs use one account, so another program can use up the calls of the hour. A program that counts a refused read as a
 * failure loses its data. GitHub tells the end of a refusal in its headers, so the hold waits for that time and sends the read again.
 */

import { isRateRefusal, rateLimits } from "./rate-limit.js";
import type { RestReply } from "./rest.js";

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

/** This function is `isRateRefusal`: it tells if an answer is a refusal for the rate, of REST or of GraphQL. */
export function refusedForRate(reply: RestReply): boolean {
  return isRateRefusal(reply);
}

/** The hold of a process. `resource` is the resource of the read, for example `graphql`. With no resource, the read waits for each refusal. */
export type RateHold = (read: () => Promise<RestReply>, resource?: string) => Promise<RestReply>;

/**
 * This function makes the hold of a process. The hold sends a read, and it sends the read again after a refusal for the rate.
 * During a wait, no other read of the hold starts, except a read of a resource that has its own budget (`RateHold`). When the wait is longer than the rest of the budget, the caller gets the refusal.
 */
export function rateHold({ budgetMs = HOLD_BUDGET_MS, now = Date.now, pause = (ms) => new Promise((done) => setTimeout(done, ms)), say = () => undefined }: RateHoldOptions = {}): RateHold {
  const limits = rateLimits();
  let waited = 0;
  return async (read, resource) => {
    for (;;) {
      for (let left = limits.waitMs(resource, now()); left > 0; left = limits.waitMs(resource, now())) await pause(left);
      const started = limits.mark();
      const reply = await read();
      // A refusal with a wait above the rest of the budget holds nothing: the caller gets it, and each later read starts.
      // An answer with no calls left holds nothing. The refusal of the next read does: its wait is in the budget, and it gets a line.
      const rate = limits.note({ resource: resource ?? "core", reply, started, at: now(), mostMs: budgetMs - waited, holdEmpty: false });
      if (!rate.refused) return reply;
      // Many reads go at the same time. A read that started before the hold has the same refusal, so it waits for the same end.
      if (!rate.first) continue;
      if (waited + rate.waitMs > budgetMs) return reply;
      waited += rate.waitMs;
      say(`github: the rate limit refused a read (HTTP ${reply.status}). The reads wait ${Math.ceil(rate.waitMs / 1000)} s.`);
    }
  };
}
