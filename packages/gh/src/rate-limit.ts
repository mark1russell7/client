/**
 * The one core for the rate limits of GitHub. `createRestClient`, `createConditionalGet`, `createGraphqlMeter` and `rateHold` use it, so
 * one answer has the same meaning in each of them. This module has pure rules and a state with no clock: the caller gives each time.
 *
 * - GitHub counts each resource apart (`core`, `search`, `graphql` and others) and names it in `x-ratelimit-resource`. An empty
 *   budget of one resource holds the requests of that resource only.
 * - A secondary refusal is about all the requests of the token, so it holds each resource.
 * - Requests at the same time get the same refusal. Such a wave is one strike, and the next wait doubles one time.
 * - Answers can come in another order than their requests. In one window, the budget only gets smaller.
 */

import { textOf } from "@mark1russell7/optional/read";
import { header } from "./header.js";
import type { RestReply } from "./rest.js";

/** The headers of a response: the part of the `Headers` class that this package reads. */
export interface HeaderReader {
  get(name: string): string | null;
}

/** The budget of one resource of the rate limit, from the headers of an answer or from `rate_limit`. */
export interface RateBudget {
  /** This text is the resource, for example `core` or `graphql`. */
  readonly resource: string;
  readonly remaining: number;
  readonly limit: number;
  /** This count is the calls that the window used, or `null` when the answer does not give it. */
  readonly used: number | null;
  /** This time is the end of the window, in epoch seconds. */
  readonly reset: number;
}

/** The wait after a refusal for the rate with no time in its headers: one minute, then two times longer, to 16 minutes. */
export const RATE_WAIT_MS: { readonly first: number; readonly last: number } = { first: 60_000, last: 960_000 };
/** The longest wait that the headers of an answer can set: one hour and one minute. */
export const LONGEST_RATE_WAIT_MS: number = 3_660_000;

/** This function reads a whole number of 0 or more from a header, or gives `null`. */
export function wholeNumber(text: string | null | undefined): number | null {
  if (typeof text !== "string" || !/^\s*\d{1,15}\s*$/.test(text)) return null;
  return Number(text.trim());
}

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

const SECONDARY = /secondary rate limit/i;
const messageOf = (value: unknown): string => textOf(value, "message") ?? "";

/**
 * This function gives the error of GraphQL that refuses for the rate, or undefined. GraphQL refuses with the status 200: an error of
 * the type `RATE_LIMITED`, or an error with the message of the secondary limit.
 */
function graphqlRefusal(reply: RestReply): unknown {
  const errors = (reply.body as { readonly errors?: unknown } | null | undefined)?.errors;
  return Array.isArray(errors) ? errors.find((error: unknown) => textOf(error, "type") === "RATE_LIMITED" || SECONDARY.test(messageOf(error))) : undefined;
}

/**
 * This function tells if a reply is a refusal for the rate, of REST or of GraphQL. GitHub refuses with 429, or with 403 and one of
 * these: `x-ratelimit-remaining` 0, a `retry-after` header, or a message about a rate limit. GraphQL also refuses with 200 and an error.
 */
export function isRateRefusal(reply: RestReply): boolean {
  if (reply.status === 429) return true;
  if (reply.status === 200) return graphqlRefusal(reply) !== undefined;
  if (reply.status !== 403) return false;
  if (wholeNumber(header(reply, "x-ratelimit-remaining")) === 0) return true;
  if (header(reply, "retry-after") !== undefined) return true;
  return /rate limit/i.test(messageOf(reply.body)) || graphqlRefusal(reply) !== undefined;
}

/**
 * This function tells if a refusal is about all the requests of the token. A refusal is about one resource only when its budget is
 * empty: GitHub then gives `x-ratelimit-remaining` 0 and no `retry-after`, or the error `RATE_LIMITED` of GraphQL.
 */
function isSecondary(reply: RestReply): boolean {
  const words = graphqlRefusal(reply);
  if (header(reply, "retry-after") !== undefined || SECONDARY.test(messageOf(reply.body)) || SECONDARY.test(messageOf(words))) return true;
  return wholeNumber(header(reply, "x-ratelimit-remaining")) !== 0 && words === undefined;
}

/** This function gives the resource that GitHub counts a request for, from its path after the base URL. */
export function rateResourceOf(path: string): string {
  const [first, second] = path.replace(/\?.*$/s, "").split("/").filter((segment) => segment !== "");
  if (first === "graphql" || first === "rate_limit") return first;
  return first !== "search" ? "core" : second === "code" ? "code_search" : "search";
}

/**
 * This function reads the budget from the headers of an answer, or gives `null`. It needs `x-ratelimit-remaining`,
 * `x-ratelimit-limit` and `x-ratelimit-reset`. With no `x-ratelimit-resource`, the resource is `core`.
 */
export function rateBudgetOf(headers: HeaderReader): RateBudget | null {
  const remaining = wholeNumber(headers.get("x-ratelimit-remaining"));
  const limit = wholeNumber(headers.get("x-ratelimit-limit"));
  const reset = wholeNumber(headers.get("x-ratelimit-reset"));
  if (remaining === null || limit === null || reset === null) return null;
  return { resource: headers.get("x-ratelimit-resource") ?? "core", remaining, limit, used: wholeNumber(headers.get("x-ratelimit-used")), reset };
}

/**
 * This function tells if the floor holds back a call of `cost` calls. It holds when the budget has a window that is
 * still open at `nowMs`, and fewer than `floor + cost` calls are left. With no budget, it does not hold.
 */
export function floorHolds(budget: RateBudget | null, floor: number, nowMs: number, cost = 0): boolean {
  return budget !== null && budget.reset * 1000 > nowMs && budget.remaining - cost < floor;
}

/** The facts of one answer for the rate. */
export interface RateNote {
  /** This field is `true` when the answer is a refusal for the rate. */
  readonly refused: boolean;
  /** This field is `true` for the first refusal of a wave. A request of the same wave started before the first refusal came. */
  readonly first: boolean;
  /** This time is the wait of the refusal in milliseconds, or 0. */
  readonly waitMs: number;
}

/** The place of one resource: the last count of the calls left, and the wait until its next request. */
export interface RatePlace {
  readonly remaining: number | null;
  readonly blockedForMs: number;
}

/** One answer for the state. */
export interface RateAnswer {
  /** This text is the resource of the request (`rateResourceOf`). The header `x-ratelimit-resource` of the answer is stronger. */
  readonly resource: string;
  readonly reply: RestReply;
  /** This value is the `mark` of the time at which the request started. */
  readonly started: number;
  /** This time is the time of the answer, in milliseconds. */
  readonly at: number;
  /** This time is the longest wait that the caller permits. A refusal with a longer wait holds nothing. */
  readonly mostMs?: number | undefined;
  /** With `false`, only a refusal holds the next requests. The default also holds them after an answer with no calls left. */
  readonly holdEmpty?: boolean | undefined;
}

/** The state of the rate limits of one token. Each time is in milliseconds, on one clock of the caller. */
export interface RateLimits {
  /** This method gives a mark before a request starts. `note` uses it to find the refusals of one wave. */
  mark(): number;
  /** This method reads one answer: its budget, and its refusal. */
  note(answer: RateAnswer): RateNote;
  /** This method takes a budget, for example one of `rate_limit`, and gives the known budget of that resource. */
  keep(budget: RateBudget): RateBudget;
  /** This method gives the wait of the next request of a resource. With no resource, it gives the longest wait of all. */
  waitMs(resource: string | undefined, at: number): number;
  /** This method gives the last budget of a resource, or `null`. */
  budget(resource: string): RateBudget | null;
  /** This method gives the place of each resource that an answer named. */
  places(at: number): Readonly<Record<string, RatePlace>>;
}

interface Lane {
  blockedUntil: number;
  strikes: number;
  /** The mark of the last wave of refusals. */
  refusal: number;
  remaining: number | null;
  budget: RateBudget | null;
}

/** This function makes the state of the rate limits of one token, with no budget and no refusal. */
export function rateLimits(): RateLimits {
  const lane = (): Lane => ({ blockedUntil: Number.NEGATIVE_INFINITY, strikes: 0, refusal: 0, remaining: null, budget: null });
  const shared = lane();
  const lanes = new Map<string, Lane>();
  let waves = 0;
  const laneOf = (resource: string): Lane => {
    const known = lanes.get(resource) ?? lane();
    lanes.set(resource, known);
    return known;
  };
  const keep = (next: RateBudget): RateBudget => {
    const own = laneOf(next.resource);
    const old = own.budget;
    const late = old !== null && (next.reset < old.reset || (next.reset === old.reset && next.remaining > old.remaining));
    const budget = late ? old : next;
    own.budget = budget;
    own.remaining = budget.remaining;
    return budget;
  };
  const left = (until: number, at: number): number => Math.max(0, Math.ceil(until - at));
  const waitMs = (resource: string | undefined, at: number): number =>
    left(Math.max(shared.blockedUntil, ...(resource === undefined ? [...lanes.values()].map((own) => own.blockedUntil) : [lanes.get(resource)?.blockedUntil ?? Number.NEGATIVE_INFINITY])), at);

  return {
    mark: () => waves,
    keep,
    waitMs,
    note({ resource, reply, started, at, mostMs = Number.POSITIVE_INFINITY, holdEmpty = true }) {
      const named = header(reply, "x-ratelimit-resource") ?? resource;
      const own = laneOf(named);
      const remaining = wholeNumber(header(reply, "x-ratelimit-remaining"));
      const budget = rateBudgetOf({ get: (name) => header(reply, name) ?? null });
      if (budget !== null) keep({ ...budget, resource: named });
      else if (remaining !== null) own.remaining = remaining;
      if (!isRateRefusal(reply)) {
        // A late answer of a request from before the refusal does not tell that the refusal ended.
        for (const held of [shared, own]) if (held.refusal <= started) held.strikes = 0;
        if (holdEmpty && remaining === 0) own.blockedUntil = Math.max(own.blockedUntil, at + rateWaitMs(reply, 0));
        return { refused: false, first: false, waitMs: 0 };
      }
      // GitHub can count a path for a resource that `rateResourceOf` does not know. The refusal then holds the two names.
      const held = isSecondary(reply) ? [shared] : [...new Set([own, laneOf(resource)])];
      const first = held.every(({ refusal }) => refusal <= started);
      const strikes = Math.max(...held.map((one) => one.strikes)) - (first ? 0 : 1);
      const wait = rateWaitMs(reply, strikes);
      if (wait <= mostMs) {
        if (first) waves += 1;
        for (const one of held) {
          one.blockedUntil = Math.max(one.blockedUntil, at + wait);
          if (!first) continue;
          one.refusal = waves;
          one.strikes = strikes + 1;
        }
      }
      return { refused: true, first, waitMs: wait };
    },
    budget: (resource) => lanes.get(resource)?.budget ?? null,
    places: (at) => Object.fromEntries([...lanes].map(([resource, own]) => [resource, { remaining: own.remaining, blockedForMs: waitMs(resource, at) }])),
  };
}
