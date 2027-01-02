/**
 * A meter for the GraphQL calls of the REST client of GitHub.
 *
 * GitHub has a budget for `POST /graphql` that is apart from the budget of the REST calls. The meter is a transport of
 * `createRestClient`, so it sees the headers of each answer. Its counts stay correct for calls at the same time.
 *
 * - The meter counts each GraphQL request that it sends, for its caller name. The records have the format of the conditional GET client.
 * - Before the first GraphQL request, it reads `GET /rate_limit`. GitHub does not count that read. A failed read gives a WARN record.
 * - Under the floor, the next GraphQL request throws `GraphqlFloorError` before its call.
 * - Each other request passes through with no count.
 *
 * No record and no error text of this module has the token, the query or the body of an answer.
 */

import { logs, SeverityNumber } from "@opentelemetry/api";
import {
  COUNT_EVERY_MS,
  floorHolds,
  laterBudget,
  rateBudgetOf,
  rateLimitResources,
  type CallCountRecord,
  type CallCountSink,
  type FloorHold,
  type RateBudget,
} from "./conditional-get.js";
import { header } from "./header.js";
import { iso } from "./iso.js";
import { httpTransport, type RestExchange, type RestReply, type RestTransport } from "./rest.js";

/** The default floor: under 1,000 points left in the window, the meter sends no more GraphQL requests. */
export const GRAPHQL_FLOOR: number = 1000;
/** The default time limit of the read of the budget before the first GraphQL request: 30 seconds. */
export const BUDGET_READ_TIMEOUT_MS: number = 30_000;

/** The scope name of the records of the meter. */
const SCOPE = "@procedures/gh";

/** This error tells that the floor held back a GraphQL request. The request did not start. */
export class GraphqlFloorError extends Error {
  override readonly name = "GraphqlFloorError";
  readonly hold: FloorHold;
  constructor(hold: FloorHold) {
    super(`The GitHub GraphQL budget has ${hold.remaining} of ${hold.limit} points left until ${hold.reset}, under the floor of ${hold.floor}. ${hold.what} waits.`);
    this.hold = hold;
  }
}

/** The options of `createGraphqlMeter`. */
export interface GraphqlMeterOptions {
  /** This text is the caller name. The count records and the holds carry it. */
  readonly by: string;
  /** This count is the floor of the GraphQL budget. The default is `GRAPHQL_FLOOR`, and 0 turns the guard off. */
  readonly floor?: number | undefined;
  /** This sink gets the count records. With no sink, the meter only counts. */
  readonly sink?: CallCountSink | undefined;
  /** This time is the span of one count record, in milliseconds. The default is `COUNT_EVERY_MS`. */
  readonly countEveryMs?: number | undefined;
  /** This function gets each hold of the floor before the error. A host can write it to a file. */
  readonly onHold?: ((hold: FloorHold) => void) | undefined;
  /** This time is the limit of the read of the budget before the first request, in milliseconds. The default is `BUDGET_READ_TIMEOUT_MS`. */
  readonly readTimeoutMs?: number | undefined;
  /** This transport sends the exchanges. The default is `httpTransport`. */
  readonly transport?: RestTransport | undefined;
  /** This clock gives the time in milliseconds. The default is `Date.now`. */
  readonly now?: (() => number) | undefined;
}

/** The counts of a meter since its start. */
export interface GraphqlMeterStats {
  /** This count is the GraphQL requests that the meter sent, also a request with no answer. One request can cost more than one point. */
  readonly calls: number;
  /** This count is the GraphQL requests that the floor held back. */
  readonly holds: number;
  /** This value is the last GraphQL budget, or `null` before the first one. */
  readonly budget: RateBudget | null;
}

/** A meter of GraphQL requests. Give its `transport` to `createRestClient`. */
export interface GraphqlMeter {
  /** This transport counts and guards the GraphQL requests, and passes the other requests through. */
  readonly transport: RestTransport;
  /** This method gives the counts of the meter. */
  stats(): GraphqlMeterStats;
  /** This method writes the count record of the open span, if it has a call. */
  flush(): Promise<CallCountRecord | null>;
}

const GRAPHQL_PATH = /\/graphql$/;

/** This function gives the budget in the headers of an answer to a GraphQL request, or `null`. */
function graphqlBudget(reply: RestReply, nowMs: number): RateBudget | null {
  const budget = rateBudgetOf({ get: (name) => header(reply, name) ?? null }, nowMs);
  return budget === null ? null : { ...budget, resource: "graphql" };
}

/**
 * This function gives the URL of `rate_limit` for the URL of a GraphQL endpoint. An enterprise server has GraphQL at `/api/graphql`
 * and its REST endpoints under `/api/v3`.
 */
function rateLimitUrl(graphqlUrl: string): string {
  const url = new URL(graphqlUrl);
  url.pathname = url.pathname === "/api/graphql" ? "/api/v3/rate_limit" : url.pathname.replace(GRAPHQL_PATH, "/rate_limit");
  url.search = "";
  return url.href;
}

/** This function waits for a promise until the signal ends the wait. Then it throws the reason of the signal. */
async function withSignal<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  const end = Promise.withResolvers<never>();
  const stop = (): void => end.reject(signal.reason);
  signal.addEventListener("abort", stop, { once: true });
  try {
    return await Promise.race([promise, end.promise]);
  } finally {
    signal.removeEventListener("abort", stop);
  }
}

/**
 * This function makes a meter of GraphQL requests. It throws a `TypeError` or a `RangeError` for options that are not valid.
 * A failed read of `rate_limit` turns the floor off until the first answer gives the budget.
 * Call `flush` after the requests, so that the last count record goes to the sink.
 *
 * A held request does not leave the process, but the count `sent` of the REST client includes it.
 */
export function createGraphqlMeter(options: GraphqlMeterOptions): GraphqlMeter {
  const by = options.by;
  if (typeof by !== "string" || by.trim() === "" || /[\r\n]/.test(by)) throw new TypeError("The caller name of a GraphQL meter is not a text on one line.");
  const floor = options.floor ?? GRAPHQL_FLOOR;
  const countEveryMs = options.countEveryMs ?? COUNT_EVERY_MS;
  const readTimeoutMs = options.readTimeoutMs ?? BUDGET_READ_TIMEOUT_MS;
  for (const [name, value, least] of [["floor", floor, 0], ["count span", countEveryMs, 0], ["time limit", readTimeoutMs, 1]] as const) {
    if (!Number.isSafeInteger(value) || value < least) throw new RangeError(`The ${name} of a GraphQL meter is not a whole number of ${least} or more.`);
  }
  const send = options.transport ?? httpTransport;
  const now = options.now ?? Date.now;
  let budget: RateBudget | null = null;
  let firstRead: Promise<void> | undefined;
  let calls = 0;
  let holds = 0;
  let span = { from: now(), calls: 0 };

  const note = (next: RateBudget | null | undefined): void => {
    if (next !== null && next !== undefined) budget = laterBudget(budget, next);
  };

  const write = async (): Promise<CallCountRecord | null> => {
    const open = span;
    const at = now();
    span = { from: at, calls: 0 };
    if (open.calls === 0) return null;
    const record: CallCountRecord = { from: iso(open.from), at: iso(at), by, calls: open.calls, notModified: 0 };
    try {
      await options.sink?.(record);
    } catch {
      // A failed count write does not stop a request.
    }
    return record;
  };

  /**
   * This function reads the budget for all the requests that wait for it. Thus it has a time limit of its own, and the signal of one
   * request does not stop it. With no read of the budget, the first answer of a GraphQL request gives it.
   */
  const readBudget = async (exchange: RestExchange): Promise<void> => {
    let fault: string | undefined;
    try {
      const limit = AbortSignal.timeout(readTimeoutMs);
      const reply = await withSignal(send({ method: "GET", url: rateLimitUrl(exchange.url), headers: exchange.headers, body: undefined }, limit), limit);
      const read = rateLimitResources(reply.body, now())["graphql"];
      if (reply.status !== 200) fault = `HTTP ${reply.status}`;
      else if (read === undefined) fault = "no graphql resource";
      else note(read);
    } catch (error) {
      fault = error instanceof Error ? error.name : "error";
    }
    if (fault === undefined) return;
    logs.getLogger(SCOPE).emit({
      severityNumber: SeverityNumber.WARN,
      severityText: "WARN",
      body: `the first read of the GraphQL budget failed: ${fault}. The floor is off until the first answer.`,
      attributes: { "error.type": fault },
    });
  };

  const guard = (): void => {
    if (floor === 0 || budget === null || !floorHolds(budget, floor, now())) return;
    holds += 1;
    const hold: FloorHold = { at: iso(now()), by, what: "The next GraphQL request", remaining: budget.remaining, limit: budget.limit, reset: iso(budget.reset * 1000), floor, cost: 0 };
    try {
      options.onHold?.(hold);
    } catch {
      // The hold works without its record.
    }
    throw new GraphqlFloorError(hold);
  };

  return {
    async transport(exchange, signal) {
      if (exchange.method !== "POST" || !GRAPHQL_PATH.test(new URL(exchange.url).pathname)) return send(exchange, signal);
      if (floor > 0) await withSignal((firstRead ??= readBudget(exchange)), signal);
      guard();
      calls += 1;
      span.calls += 1;
      try {
        const reply = await send(exchange, signal);
        note(graphqlBudget(reply, now()));
        return reply;
      } finally {
        if (options.sink !== undefined && now() - span.from >= countEveryMs) await write();
      }
    },
    stats: () => ({ calls, holds, budget }),
    flush: write,
  };
}
