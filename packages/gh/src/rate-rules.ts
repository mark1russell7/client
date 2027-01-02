/**
 * The rules of the rate limits of GitHub, for a reply of any transport: is it a refusal, and how long is the wait after it. The client
 * of `rest.ts` and the hold of `rate-hold.ts` use them. The functions are pure, and the module loads no HTTP code.
 */

import { fieldOf, isRecord, textOf } from "@mark1russell7/optional/read";
import { wholeNumber } from "./api.js";
import { header } from "./header.js";
import type { RestReply } from "./rest.js";

/** The wait after a refusal for the rate with no time in its headers: one minute, then two times longer, to 16 minutes. */
export const RATE_WAIT_MS: { readonly first: number; readonly last: number } = { first: 60_000, last: 960_000 };
/** The longest wait that the headers of an answer can set: one hour and one minute. */
export const LONGEST_RATE_WAIT_MS: number = 3_660_000;

/** The type of the error of GraphQL for a refusal. Its status is 200. */
const GRAPHQL_REFUSAL = "RATE_LIMITED";
const RATE_WORDS = /rate limit/i;
/** The fields of a body that is only a refusal. An answer with one more field is data, and its `message` can be a text of a person. */
const REFUSAL_FIELDS: ReadonlySet<string> = new Set(["message", "documentation_url", "status", "data", "errors"]);

/**
 * This function decides the wait after a refusal for the rate, in milliseconds, by the rules of
 * GitHub. A `retry-after` header gives the wait. With `x-ratelimit-remaining` 0, the wait ends at
 * `x-ratelimit-reset`, on the time of the `date` header. Else the wait is one minute, two times
 * longer for each refusal in a sequence, to 16 minutes.
 */
export function rateWaitMs(reply: RestReply, strikes: number): number {
  const retryAfter = wholeNumber(header(reply, "retry-after"));
  if (retryAfter !== null) return Math.min(retryAfter * 1000, LONGEST_RATE_WAIT_MS);
  const remaining = wholeNumber(header(reply, "x-ratelimit-remaining"));
  const reset = wholeNumber(header(reply, "x-ratelimit-reset"));
  const date = Date.parse(header(reply, "date") ?? "");
  if (remaining === 0 && reset !== null && Number.isFinite(date)) {
    return Math.min(Math.max(reset * 1000 - date, 0) + 1000, LONGEST_RATE_WAIT_MS);
  }
  return Math.min(RATE_WAIT_MS.first * 2 ** Math.max(strikes, 0), RATE_WAIT_MS.last);
}

/** This function tells if the body of an answer 200 is a refusal of GraphQL: an error of its type, or a message about a rate limit and no data. */
function isGraphqlRefusal(body: unknown): boolean {
  if (!isRecord(body)) return false;
  const errors: readonly unknown[] = Array.isArray(body["errors"]) ? body["errors"] : [];
  if (errors.some((error) => textOf(error, "type") === GRAPHQL_REFUSAL || (fieldOf(error, "type") === undefined && RATE_WORDS.test(textOf(error, "message") ?? "")))) return true;
  return (body["data"] ?? null) === null && RATE_WORDS.test(textOf(body, "message") ?? "") && Object.keys(body).every((key) => REFUSAL_FIELDS.has(key));
}

/**
 * This function tells if a reply is a refusal for the rate. REST refuses with 429, or with 403 and one of these: `x-ratelimit-remaining`
 * 0, a `retry-after` header, or a message about a rate limit. GraphQL refuses with the status 200 also, and the body tells it.
 */
export function isRateRefusal(reply: RestReply): boolean {
  if (reply.status === 429) return true;
  if (reply.status === 200) return isGraphqlRefusal(reply.body);
  if (reply.status !== 403) return false;
  if (wholeNumber(header(reply, "x-ratelimit-remaining")) === 0) return true;
  if (header(reply, "retry-after") !== undefined) return true;
  return RATE_WORDS.test(textOf(reply.body, "message") ?? "");
}
