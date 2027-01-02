/**
 * The parts of one retry of a forwarder after a stale kept connection.
 *
 * A forwarder keeps its connections to a server. The server closes an idle connection after some seconds. A request can go out
 * at the same time as that close, and its send then fails with `ECONNRESET` ("socket hang up"). A retry on a new connection
 * is then correct, with three conditions:
 *
 * - `staleCheck`: the connection was in use before, and no byte of a response came.
 * - `keepBody`: the full body is in memory.
 * - The server can refuse a request that it took before, for example by an id. The forwarder cannot see if the server started
 *   the request before the close.
 *
 * `limitConnect` ends the retry when its connection does not open. Thus the forwarder does not wait for a server that is down.
 */

import type { ClientRequest, IncomingMessage } from "node:http";
import type { Socket } from "node:net";

/** The default size of the largest body that `keepBody` keeps, in bytes: 1 MiB. */
export const FORWARD_RETRY_BODY_MAX: number = 1024 * 1024;

/** The default time to open a connection in `limitConnect`, in milliseconds. */
export const FORWARD_RETRY_CONNECT_MS: number = 1_000;

/** The body of a request, kept in memory while it goes to the server. */
export interface KeptBody {
  /** This function waits for the end of the body and gives its chunks. It gives `undefined` when the body is too large or did not end. */
  readonly whole: () => Promise<readonly Buffer[] | undefined>;
  /** This function drops the chunks. Call it when no retry can come. */
  readonly drop: () => void;
}

/**
 * This function keeps the chunks of the body of a request, up to `max` bytes. Call it before the first read of the body.
 * For a request that ended or closed before the call, `whole` gives `undefined`.
 */
export function keepBody(req: IncomingMessage, max: number = FORWARD_RETRY_BODY_MAX): KeptBody {
  let chunks: Buffer[] | undefined = [];
  let size = 0;
  // A request that ended before gives no event, so a wait has no end.
  const over = req.readableEnded || req.destroyed;
  req.on("data", (chunk: Buffer) => {
    size += chunk.length;
    if (size > max) chunks = undefined;
    else chunks?.push(chunk);
  });
  const ended = new Promise<boolean>((resolve) => {
    req.once("end", () => resolve(true));
    req.once("close", () => resolve(false));
  });
  return {
    whole: async () => {
      if (over || chunks === undefined) return undefined;
      // The end of the first send paused the request, and the rest of its body can be on its way.
      req.resume();
      return (await ended) ? chunks : undefined;
    },
    drop: () => {
      chunks = undefined;
    },
  };
}

/** This function watches a send and gives the check of its error. The check is `true` for a kept connection that closed before the first byte of a response. */
export function staleCheck(upstream: ClientRequest): (error: Error) => boolean {
  let before = 0;
  upstream.once("socket", (socket) => {
    before = socket.bytesRead;
  });
  return (error) => upstream.reusedSocket && (error as NodeJS.ErrnoException).code === "ECONNRESET" && upstream.socket?.bytesRead === before;
}

/**
 * This function destroys a send whose connection does not open in `ms` milliseconds. The time starts when the send gets a socket
 * that is not open. A send on an open connection has no limit, and a send that waits for a socket of its agent has none.
 */
export function limitConnect(upstream: ClientRequest, ms: number = FORWARD_RETRY_CONNECT_MS): void {
  const watch = (socket: Socket): void => {
    if (!socket.connecting) return;
    const timer = setTimeout(() => upstream.destroy(new Error(`no connection in ${String(ms)} ms`)), ms);
    const stop = (): void => clearTimeout(timer);
    socket.once("connect", stop);
    upstream.once("close", stop);
  };
  if (upstream.socket) watch(upstream.socket);
  else upstream.once("socket", watch);
}
