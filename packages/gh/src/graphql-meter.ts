/**
 * A meter for the GraphQL calls of the REST client of GitHub.
 *
 * GitHub has a budget for `POST /graphql` that is apart from the budget of the REST calls. The meter is a transport of
 * `createRestClient`, so it sees the headers of each answer. Its counts stay correct for calls at the same time.
 *
 * - The meter counts each GraphQL request that it sends, for its caller name. The records have the format of the conditional GET client.
 * - Before the first GraphQL request, it reads `GET /rate_limit`. GitHub does not count that read.
 * - Under the floor, the next GraphQL request throws `GraphqlFloorError` before its call.
 * - Each other request passes through with no count.
 * - The REST client gives each request its span. The meter gives the span of its read of `GET /rate_limit`, the counter of the
 *   holds and one WARN record for each window with a hold.
 *
 * No record and no error text of this module has the token, the query or the body of an answer.
 */

import {
  COUNT_EVERY_MS,
  floorHolds,
  rateBudgetOf,
  rateLimitResources,
  type CallCountRecord,
  type CallCountSink,
  type FloorHold,
  type RateBudget,
} from "./conditional-get.js";
import { header } from "./header.js";
import { iso } from "./iso.js";
import { blockStarted, heldRequest, onceForEach, storeFault, tracedRequest, type LimitSignal } from "./request-signals.js";
import { httpTransport, type RestExchange, type RestReply, type RestTransport } from "./rest.js";

/** The default floor: under 1,000 points left in the window, the meter sends no more GraphQL requests. */
export const GRAPHQL_FLOOR: number = 1000;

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
const FLOOR: LimitSignal = { client: "graphql-meter", cause: "floor", resource: "graphql" };

/** This function gives the budget in the headers of an answer to a GraphQL request, or `null`. */
function graphqlBudget(reply: RestReply): RateBudget | null {
  const budget = rateBudgetOf({ get: (name) => header(reply, name) ?? null });
  return budget === null ? null : { ...budget, resource: "graphql" };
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
  for (const [name, value] of [["floor", floor], ["count span", countEveryMs]] as const) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`The ${name} of a GraphQL meter is not a whole number of 0 or more.`);
  }
  const send = options.transport ?? httpTransport;
  const now = options.now ?? Date.now;
  let budget: RateBudget | null = null;
  let firstRead: Promise<void> | undefined;
  const newHold = onceForEach();
  let calls = 0;
  let holds = 0;
  let span = { from: now(), calls: 0 };

  const note = (next: RateBudget | null | undefined): void => {
    if (next === null || next === undefined) return;
    // Answers of requests at the same time can come in another order. In one window, the budget only gets smaller.
    if (budget !== null && (next.reset < budget.reset || (next.reset === budget.reset && next.remaining > budget.remaining))) return;
    budget = next;
  };

  const write = async (): Promise<CallCountRecord | null> => {
    const open = span;
    const at = now();
    span = { from: at, calls: 0 };
    if (open.calls === 0) return null;
    const record: CallCountRecord = { from: iso(open.from), at: iso(at), by, calls: open.calls, notModified: 0 };
    try {
      await options.sink?.(record);
    } catch (error) {
      // A failed count write does not stop a request.
      storeFault("count", error);
    }
    return record;
  };

  const readBudget = async (exchange: RestExchange, signal: AbortSignal): Promise<void> => {
    const url = new URL(exchange.url);
    url.pathname = url.pathname.replace(GRAPHQL_PATH, "/rate_limit");
    url.search = "";
    try {
      const reply = await tracedRequest({ client: "graphql-meter", method: "GET", path: "/rate_limit", host: url.host }, () => send({ method: "GET", url: url.href, headers: exchange.headers, body: undefined }, signal));
      if (reply.status === 200) note(rateLimitResources(reply.body)["graphql"]);
    } catch {
      // With no read of the budget, the first answer of a GraphQL request gives it.
    }
  };

  const guard = (): void => {
    if (floor === 0 || budget === null || !floorHolds(budget, floor, now())) return;
    holds += 1;
    heldRequest(FLOOR);
    if (newHold(budget.reset)) blockStarted(FLOOR, budget.reset * 1000 - now());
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
      if (floor > 0) await (firstRead ??= readBudget(exchange, signal));
      guard();
      calls += 1;
      span.calls += 1;
      try {
        const reply = await send(exchange, signal);
        note(graphqlBudget(reply));
        return reply;
      } finally {
        if (options.sink !== undefined && now() - span.from >= countEveryMs) await write();
      }
    },
    stats: () => ({ calls, holds, budget }),
    flush: write,
  };
}
