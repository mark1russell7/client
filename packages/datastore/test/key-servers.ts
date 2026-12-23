/**
 * The servers in memory of keys and of files on a real socket, and a client of Redis that opens the next connection after a
 * fault. Thus a proxy of rigor-proxy can stand between an adapter and its server. Each server binds the port 0.
 */

import { once } from "node:events";
import { createServer as createHttpServer, type RequestListener } from "node:http";
import { createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { buffer } from "node:stream/consumers";
import type { S3StoreFetch } from "../src/s3/index.js";
import { fakeEtcd } from "./fake-etcd.js";
import { fakeRedis } from "./fake-redis.js";
import { fakeBucket } from "./fake-s3.js";
import { replyAt, respConnection, type RespConnection } from "./resp.js";

/** A server on a port of this computer. */
export interface LocalServer {
  readonly url: string;
  readonly close: () => Promise<void>;
}

/** This function starts a server on a free port. The end of the server cuts its connections. */
async function started(scheme: string, server: Server): Promise<LocalServer> {
  const sockets = new Set<Socket>();
  server.on("connection", (socket: Socket) => {
    sockets.add(socket);
    // The proxy resets connections, and a reset is no error of the test.
    socket.on("error", () => undefined).on("close", () => sockets.delete(socket));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    url: `${scheme}://127.0.0.1:${(server.address() as AddressInfo).port}`,
    close: async () => {
      const closed = once(server, "close");
      server.close();
      for (const socket of sockets) socket.destroy();
      await closed;
    },
  };
}

/** This function starts an HTTP server. A request that a fault cut has no answer. */
const httpServer = (listener: (...args: Parameters<RequestListener>) => Promise<void>): Promise<LocalServer> =>
  started("http", createHttpServer((request, response) => void listener(request, response).catch(() => response.destroy())));

/** This function starts a server of etcd. */
export function etcdServer(): Promise<LocalServer> {
  const { fetch } = fakeEtcd(() => 0);
  return httpServer(async (request, response) => {
    const answer = await fetch(`http://etcd.test${request.url}`, { method: "POST", headers: {}, body: (await buffer(request)).toString("utf8") });
    response.writeHead(answer.status, { "content-type": "application/json" });
    for await (const chunk of answer.body!) response.write(chunk);
    response.end();
  });
}

/** This function starts a server with the S3 interface. */
export function s3Server(): Promise<LocalServer> {
  const { fetch } = fakeBucket();
  return httpServer(async (request, response) => {
    const body = Uint8Array.from(await buffer(request));
    const { status, headers, arrayBuffer } = await fetch(`http://s3.test${request.url}`, { method: request.method as Parameters<S3StoreFetch>[1]["method"], headers: request.headers as Record<string, string>, body });
    const etag = headers.get("etag");
    response.writeHead(status, etag === null ? {} : { etag });
    response.end(Buffer.from(await arrayBuffer()));
  });
}

/** This function gives a value as a reply of the protocol RESP2. */
function replyOf(value: unknown): string {
  if (value === null || value === undefined) return "$-1\r\n";
  if (typeof value === "number") return `:${value}\r\n`;
  if (Array.isArray(value)) return `*${value.length}\r\n${value.map(replyOf).join("")}`;
  const text = String(value);
  return `$${Buffer.byteLength(text)}\r\n${text}\r\n`;
}

/** This function starts a server of Redis. It does the commands of a connection one after the other. */
export function redisServer(): Promise<LocalServer> {
  const { send } = fakeRedis(() => 0);
  return started("redis", createServer({ noDelay: true }, (socket) => {
    let bytes: Buffer = Buffer.alloc(0);
    let last: Promise<unknown> = Promise.resolve();
    socket.on("data", (chunk) => {
      bytes = Buffer.concat([bytes, chunk]);
      for (let found = replyAt(bytes, 0); found !== undefined; found = bytes.length === 0 ? undefined : replyAt(bytes, 0)) {
        const words = found[0] as string[];
        bytes = bytes.subarray(found[1]);
        last = last.then(() => send(words)).then((value) => socket.write(replyOf(value)), (error: Error) => socket.write(`-${error.message}\r\n`));
      }
    });
  }));
}

/** This function makes a client of Redis that opens the next connection after a fault, as each client of a program does. */
export function reconnecting(url: string): Pick<RespConnection, "send" | "close"> {
  let own: Promise<RespConnection> | undefined;
  const close = async (): Promise<void> => {
    const old = own;
    own = undefined;
    await old?.then((connection) => connection.close(), () => undefined);
  };
  return {
    close,
    send: async (words) => {
      own ??= respConnection(url);
      try {
        return await (await own).send(words);
      } catch (error) {
        // An error with a code is a fault of the connection. A refusal of the server has no code.
        if ((error as NodeJS.ErrnoException).code !== undefined) await close();
        throw error;
      }
    },
  };
}
