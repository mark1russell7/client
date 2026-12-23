/**
 * The pace of the requests of `llm.embed`, through `polite-crawler/api`.
 *
 * With a pace, one request at a time goes to each host. The next request waits for the shortest time between two
 * requests, and for the rest that the host asked for with 429 or 503. A module has no pace, unless its options ask for one.
 */

import { fetchTransport, send, type Pace } from "polite-crawler/api";
import { HostScheduler, realClock, type Clock, type PolicyOptions } from "polite-crawler/politeness";
import type { FetchFunction } from "./anthropic.js";

/** The User-Agent of each paced request. */
const USER_AGENT = "@procedures/llm";

/** The statuses whose `Response` can have no body. */
const NO_BODY: ReadonlySet<number> = new Set([204, 205, 304]);

/**
 * The politeness policy of the default pace. The backoff after a busy answer is the backoff of the module (500 ms to
 * 8 s), not the backoff of a web crawler. A failure stops the host for 1 minute, not 1 hour, because a model server on
 * the same computer can start again soon.
 */
export const EMBED_POLICY: PolicyOptions = Object.freeze({ backoffBaseMs: 500, backoffCapMs: 8_000, failureStopMs: 60_000, blockedStopMs: 60_000 });

/** The pace of an embeddings server. */
export interface EmbedPace {
  readonly pace: Pace;
  /** The shortest time between two requests to the host, in milliseconds. */
  readonly minIntervalMs: number;
}

/**
 * This function makes a pace for the embeddings requests: one request in progress for each host, and a rest after a
 * busy answer. A test gives a test clock or a policy.
 */
export function createEmbedPace(clock: Clock = realClock, policy: PolicyOptions = EMBED_POLICY): Pace {
  return { scheduler: new HostScheduler(clock, 4), now: () => clock.now(), policy };
}

let processPace: Pace | undefined;

/** This function gives the pace of the process. The first call makes it, so all modules with no pace of their own share it. */
export function embedPace(): Pace {
  processPace ??= createEmbedPace();
  return processPace;
}

/**
 * This function gives a `fetch` that sends each POST with a text body at the pace of its host.
 *
 * @param timeoutMs - The guard of the transport. The signal of the request has the time limit of the call.
 */
export function pacedFetch(fetch: FetchFunction, { pace, minIntervalMs }: EmbedPace, timeoutMs: number): FetchFunction {
  const transport = fetchTransport({ userAgent: USER_AGENT, timeoutMs, fetch });
  return async (url, init) => {
    const { reply } = await send(
      pace,
      transport,
      {
        source: "embeddings server",
        host: new URL(url).host,
        minIntervalMs,
        what: "the vectors of a batch",
        exchange: { method: "POST", url, headers: Object.fromEntries(new Headers(init.headers)), body: String(init.body) },
      },
      init.signal ?? undefined,
    );
    return new Response(NO_BODY.has(reply.status) ? null : reply.body, { status: reply.status, headers: reply.headers });
  };
}
