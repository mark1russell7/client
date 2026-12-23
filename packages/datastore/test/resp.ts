/**
 * A small client of the protocol RESP2 for the tests on a real Redis or a real Valkey. The package has no client of
 * Redis: a caller of the adapter gives its own. Thus the tests need no more than a socket.
 */

import { once } from "node:events";
import { connect, type Socket } from "node:net";

const CRLF = "\r\n";

/** This function reads one reply, or one command of a client, from the bytes at a place. It gives `undefined` when the reply is not complete. */
export function replyAt(bytes: Buffer, at: number): readonly [value: unknown, end: number] | undefined {
  const end = bytes.indexOf(CRLF, at);
  if (end === -1) return undefined;
  const line = bytes.toString("utf8", at + 1, end);
  const next = end + 2;
  switch (String.fromCharCode(bytes[at]!)) {
    case "+":
      return [line, next];
    case "-":
      return [new Error(line), next];
    case ":":
      return [Number(line), next];
    case "$": {
      const size = Number(line);
      if (size === -1) return [null, next];
      return bytes.length < next + size + 2 ? undefined : [bytes.toString("utf8", next, next + size), next + size + 2];
    }
    default: {
      if (line === "-1") return [null, next];
      const items: unknown[] = [];
      let place = next;
      for (let count = Number(line); count > 0; count -= 1) {
        const item = replyAt(bytes, place);
        if (item === undefined) return undefined;
        items.push(item[0]);
        place = item[1];
      }
      return [items, place];
    }
  }
}

/** One connection. */
export interface RespConnection {
  readonly send: (words: readonly string[]) => Promise<unknown>;
  readonly subscribe: (pattern: string, listener: (channel: string, message: string) => void) => Promise<() => void>;
  readonly close: () => Promise<void>;
}

/** This function opens a socket, and gives each reply to a function. */
async function open(url: string, onReply: (value: unknown) => void, onEnd: (error: Error) => void): Promise<Socket> {
  const { hostname, port } = new URL(url);
  const socket = connect({ host: hostname, port: Number(port || 6379), noDelay: true });
  let bytes: Buffer = Buffer.alloc(0);
  socket.on("data", (chunk) => {
    bytes = Buffer.concat([bytes, chunk]);
    let at = 0;
    for (let found = replyAt(bytes, at); found !== undefined && at < bytes.length; found = at < bytes.length ? replyAt(bytes, at) : undefined) {
      at = found[1];
      onReply(found[0]);
    }
    bytes = bytes.subarray(at);
  });
  socket.on("error", onEnd);
  socket.on("close", () => onEnd(Object.assign(new Error("The connection ended"), { code: "ECONNRESET" })));
  await once(socket, "connect");
  return socket;
}

const command = (words: readonly string[]): string => `*${words.length}${CRLF}${words.map((word) => `$${Buffer.byteLength(word)}${CRLF}${word}${CRLF}`).join("")}`;

/** This function connects to a server. A feed gets its own connection, because a connection with a subscription sends no other command. */
export async function respConnection(url: string): Promise<RespConnection> {
  const waiting: { readonly resolve: (value: unknown) => void; readonly reject: (error: Error) => void }[] = [];
  const sockets: Socket[] = [];
  let ended: Error | undefined;
  const socket = await open(
    url,
    (value) => {
      const { resolve, reject } = waiting.shift()!;
      if (value instanceof Error) reject(value);
      else resolve(value);
    },
    (error) => {
      ended ??= error;
      waiting.splice(0).forEach(({ reject }) => reject(error));
    },
  );
  sockets.push(socket);
  return {
    send: (words) =>
      new Promise((resolve, reject) => {
        if (ended !== undefined) return reject(ended);
        waiting.push({ resolve, reject });
        socket.write(command(words));
      }),
    subscribe: async (pattern, listener) => {
      const started = Promise.withResolvers<void>();
      const own = await open(
        url,
        (value) => {
          const [kind, , channel, message] = value as [string, string, string, string];
          if (kind === "psubscribe") started.resolve();
          if (kind === "pmessage") listener(channel, message);
        },
        started.reject,
      );
      sockets.push(own);
      own.write(command(["PSUBSCRIBE", pattern]));
      await started.promise;
      return () => own.destroy();
    },
    close: async () => sockets.forEach((one) => one.destroy()),
  };
}
