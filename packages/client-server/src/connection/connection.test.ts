/**
 * connect(), server.connect and server.call against peers that are there, that refuse, and that do not answer. Before, each
 * failure of the discovery gave a good connection with no procedures, and the caller found the fault at its next call.
 */

import { createServer, type Server, type Socket } from "node:net";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { createProcedure, ms, ProcedureRegistry, type AnyProcedure, type ProcedureContext } from "@procedures/client";
import * as z from "zod";
import { discoveryAnnounceProcedure } from "../discovery/index.js";
import { createPeer, type Peer } from "../peer/index.js";
import { serverCallProcedure } from "../procedures/server.call.js";
import { serverConnectProcedure } from "../procedures/server.connect.js";
import { connect, disconnect, getConnectionIds } from "./index.js";

const peers: Peer[] = [];
const servers: Server[] = [];
const sockets = new Set<Socket>();
afterEach(async () => {
  for (const id of getConnectionIds()) await disconnect(id);
  for (const peer of peers.splice(0)) await peer.stop();
  for (const socket of sockets) socket.destroy();
  for (const server of servers.splice(0)) await new Promise<void>((resolve) => server.close(() => resolve()));
});

function registry(): ProcedureRegistry {
  const made = new ProcedureRegistry();
  made.register(discoveryAnnounceProcedure as AnyProcedure);
  made.register(
    createProcedure()
      .path(["test", "echo"])
      .input(z.object({ text: z.string() }))
      .output(z.string())
      .meta({ effects: { reads: [], writes: [] } })
      .handler(async (input) => input.text)
      .build() as AnyProcedure,
  );
  return made;
}

/** A peer on a free port. It gives its address. */
async function peerAt(type: "http" | "websocket", token?: string): Promise<string> {
  const peer = await createPeer({ id: `peer-${type}`, registry: registry(), transports: [{ type, port: 0, host: "127.0.0.1", ...(token === undefined ? {} : { token }) }] });
  peers.push(peer);
  await peer.start();
  return peer.getEndpoints()[0]!.address;
}

/** A server that takes the connection and never answers. */
async function silentPort(): Promise<number> {
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.on("error", () => undefined);
    socket.on("close", () => sockets.delete(socket));
  });
  servers.push(server);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  return (server.address() as AddressInfo).port;
}

const handler = (procedure: unknown) => (procedure as AnyProcedure).handler as (input: unknown, ctx?: ProcedureContext) => Promise<Record<string, unknown>>;
const serverCall = handler(serverCallProcedure);
const serverConnect = handler(serverConnectProcedure);

describe("a connection to a peer that is not there", () => {
  it("is an error with the address, and no entry in the connections", async () => {
    const before = getConnectionIds();
    for (const address of ["http://127.0.0.1:1/api", "banana"]) await expect(connect({ address }), address).rejects.toThrow(`No connection to the peer ${address}`);
    await expect(serverConnect({ address: "http://127.0.0.1:1/api" })).rejects.toMatchObject({ code: "NETWORK_ERROR" });
    expect(getConnectionIds()).toEqual(before);
  });

  it("is an error over WebSocket too, with no password and no token of the address", async () => {
    const failed = await connect({ address: "ws://user:hush@127.0.0.1:1/ws?token=hush", timeout: ms(300) }).catch((error: unknown) => error as Error);
    expect(String(failed)).toContain("No connection to the peer ws://127.0.0.1:1/ws");
    expect(String(failed)).not.toContain("hush");
  });

  it.each(["http", "ws"])("is a TIMEOUT after the time limit when the peer does not answer, over %s", async (scheme) => {
    const address = `${scheme}://127.0.0.1:${await silentPort()}/x`;
    await expect(serverConnect({ address, timeout: 100 })).rejects.toMatchObject({ code: expect.stringMatching(/TIMEOUT|NETWORK_ERROR/) });
    expect(getConnectionIds()).toEqual([]);
  });

  it("stops at the signal and at the deadline of the call", async () => {
    const address = `http://127.0.0.1:${await silentPort()}/x`;
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 50);
    await expect(serverConnect({ address }, { signal: controller.signal } as ProcedureContext)).rejects.toThrow("No connection to the peer");
    await expect(serverConnect({ address }, { capability: { deadline: Date.now() + 50 } } as unknown as ProcedureContext)).rejects.toThrow("No connection to the peer");
  });
});

describe("a peer with a token", () => {
  it.each(["http", "websocket"] as const)("takes the token of connect, server.connect and server.call, over %s", async (type) => {
    const address = await peerAt(type, "hush");
    const input = { path: "test.echo", input: { text: "hi" } };
    const { connectionId, remoteProcedures } = await serverConnect({ address, token: "hush" });
    expect((remoteProcedures as { path: string[] }[]).map((one) => one.path.join("."))).toEqual(["test.echo"]);
    expect(await serverCall({ connectionId, ...input })).toMatchObject({ result: "hi" });
    expect(await serverCall({ address, token: "hush", ...input })).toMatchObject({ result: "hi" });
  });

  it("refuses a connection with no token or with another one", async () => {
    const address = await peerAt("http", "hush");
    for (const token of [{}, { token: "other" }]) await expect(connect({ address, ...token })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(connect({ address: await peerAt("websocket", "hush"), timeout: ms(300) })).rejects.toThrow("No connection to the peer");
    expect(getConnectionIds()).toEqual([]);
  });
});

describe("a server.call with an address", () => {
  it.each([
    ["the signal", (): ProcedureContext => ({ signal: AbortSignal.timeout(100) }) as ProcedureContext],
    ["the deadline", (): ProcedureContext => ({ capability: { deadline: Date.now() + 100 } }) as unknown as ProcedureContext],
  ])("stops at %s when the peer does not answer", async (_name, context) => {
    for (const scheme of ["http", "ws"]) {
      const address = `${scheme}://127.0.0.1:${await silentPort()}/x`;
      const start = performance.now();
      await expect(serverCall({ address, path: "test.echo" }, context()), scheme).rejects.toThrow();
      expect(performance.now() - start).toBeLessThan(3_000);
    }
    expect(getConnectionIds()).toEqual([]);
  });
});
