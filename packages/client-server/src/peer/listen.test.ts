/**
 * A peer that cannot listen reports the error and leaves no port open (deep dive CLI-16).
 */

import { afterEach, describe, it, expect, vi } from "vitest";
import { createServer, Server } from "node:net";
import { ProcedureRegistry } from "@procedures/client";
import { createPeer } from "./index.js";

/** A server on a free loopback port */
async function occupy(): Promise<{ server: Server; port: number }> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  return { server, port: typeof address === "object" && address ? address.port : 0 };
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

/** This function gives the servers of this process that open a port from now on. Thus the test needs no port number of its own. */
function watchServers(): Server[] {
  const opened: Server[] = [];
  const listen = Server.prototype.listen;
  vi.spyOn(Server.prototype, "listen").mockImplementation(function (this: Server, ...args: unknown[]) {
    this.once("listening", () => opened.push(this));
    return listen.apply(this, args as never);
  } as typeof listen);
  return opened;
}

afterEach(() => void vi.restoreAllMocks());

describe("peer listen errors", () => {
  it("rejects when the WebSocket port is in use, and closes the HTTP port it opened", async () => {
    const busy = await occupy();
    const opened = watchServers();

    const peer = await createPeer({
      id: "peer-listen-test",
      registry: new ProcedureRegistry(),
      transports: [
        { type: "http", port: 0, host: "127.0.0.1" },
        { type: "websocket", port: busy.port, host: "127.0.0.1" },
      ],
    });
    await expect(peer.start()).rejects.toThrow(`The WebSocket server cannot listen on 127.0.0.1:${busy.port}`);
    expect(peer.getEndpoints()).toEqual([]);

    // The HTTP server had its port, and it gave the port back
    expect(opened).toHaveLength(1);
    expect(opened[0]!.listening).toBe(false);
    await close(busy.server);
  });
});
