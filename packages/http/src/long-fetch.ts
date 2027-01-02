/**
 * A `fetch` with no time limit for the answer.
 *
 * The global `fetch` of Node.js ends a request when its answer does not start in 300 seconds. A call
 * of a running peer, for example a wait for a slot, can answer later than that. This function uses
 * the exchange of this package, which has no such limit.
 *
 * It has no host policy: it reaches each host, also a loopback or a private address. Use it only for
 * an address that the configuration of the host gives, and never for a URL of a caller. For a URL of
 * a caller, use `createHostFetch()`.
 */

import { Readable } from "node:stream";
import { HttpError } from "./errors.js";
import { exchange, type Exchange } from "./exchange.js";
import { untilAborted } from "./faults.js";
import { createHostPolicy } from "./policy.js";
import { CallScope } from "./scope.js";

/** Each host, with no wait for a second look-up of a name. */
const EACH_HOST = createHostPolicy({ allow: ["0.0.0.0/0", "::/0"], loopbackWaitMs: 0 });

/** The most redirects that the global `fetch` follows. */
const MAX_REDIRECTS = 20;

/** The statuses whose response has no body. The `Response` constructor refuses a body for them. */
const NO_BODY: ReadonlySet<number> = new Set([204, 205, 304]);

/** The error of the network in an error of the exchange: the first cause with a code, as the global `fetch` gives it. */
function networkErrorOf(error: unknown): unknown {
  const first = error instanceof HttpError && error.cause !== undefined ? error.cause : error;
  for (let at = first; at instanceof Error; at = at.cause) if ("code" in at) return at;
  return first;
}

/** This registry closes the connection of a body that nobody can read any more, as the global `fetch` does. */
const UNREAD = new FinalizationRegistry<Exchange>((opened) => opened.close());

/** The bytes of the body of a request. The abort of the signal ends the wait for a part, and stops the source of the body. */
async function sentBody(body: ReadableStream<Uint8Array>, signal: AbortSignal | undefined): Promise<Buffer> {
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await untilAborted(reader.read(), signal);
      if (done) return Buffer.concat(chunks);
      chunks.push(value);
    }
  } catch (error) {
    // The source can fail to stop, or stop late: the caller does not wait for it
    void reader.cancel(error).catch(() => undefined);
    throw error;
  }
}

/** The body as a web stream. When the signal aborts in the middle of it, the read fails with the reason of the signal. */
function webBody(body: Readable, signal: AbortSignal | undefined): ReadableStream<Uint8Array> {
  const reader = (Readable.toWeb(body) as ReadableStream<Uint8Array>).getReader();
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) controller.close();
        else controller.enqueue(value);
      } catch (error) {
        throw signal?.aborted === true ? signal.reason : error;
      }
    },
    cancel: (reason) => reader.cancel(reason),
  }, { highWaterMark: 0 });
}

/**
 * This function sends a request as the global `fetch` does, with no time limit for the answer. The
 * signal of the request ends the wait. A connection that does not open in 10 seconds is an error, and TCP
 * keep-alive finds a host that goes away during the wait. It follows the redirects and decodes the body as `fetch`
 * does. It fails with the reason of the signal, or with a `TypeError` whose cause is the error of the network.
 */
export const longFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  // The signal of the caller, not the one of the request: a garbage collection of the request can end its link to the caller
  const signal = (init?.signal === undefined && input instanceof Request ? input.signal : init?.signal) ?? undefined;
  const scope = new CallScope(["fetch"], { signal }, {});
  const headers = { "accept-encoding": "gzip, deflate, br", ...Object.fromEntries(request.headers) };
  try {
    const body = request.body === null ? undefined : await sentBody(request.body, signal);
    const opened = await exchange({ url: new URL(request.url), method: request.method, headers, body, redirect: request.redirect, maxRedirects: MAX_REDIRECTS }, EACH_HOST, scope);
    const { response } = opened;
    response.once("close", () => scope.dispose());
    const status = response.statusCode ?? 0;
    try {
      const answer = request.method === "HEAD" || NO_BODY.has(status) ? null : webBody(opened.body, signal);
      if (answer === null) opened.close();
      else UNREAD.register(answer, opened);
      const lists = Object.entries(response.headersDistinct).flatMap(([name, values]) => (values ?? []).map((value): [string, string] => [name, value]));
      const result = new Response(answer, { status, statusText: response.statusMessage ?? "", headers: lists });
      // The constructor cannot set these two fields
      return Object.defineProperties(result, { url: { value: opened.url }, redirected: { value: opened.redirects.length > 0 } });
    } catch (error) {
      // A status that a Response cannot have, for example 999
      opened.close();
      throw error;
    }
  } catch (error) {
    scope.dispose();
    if (signal?.aborted === true) throw signal.reason;
    throw new TypeError("fetch failed", { cause: networkErrorOf(error) });
  }
};
