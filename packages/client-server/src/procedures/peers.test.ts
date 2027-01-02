/**
 * The procedures of the peers of a process against real peers: `server.create`, `server.close`, `server.connect`,
 * `server.connections`, `server.disconnect` and `server.call`, and the id and the list of `_discovery.announce`.
 */

import { createServer, type Server } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { createProcedure, invokePath, outputValue, type ProcedureContext, ProcedureRegistry } from "@procedures/client";
import { getConnection } from "../connection/index.js";
import { createPeer, type Peer, type PeerOptions } from "../peer/index.js";
import { procedures } from "../module.js";
import { getActivePeerIds, getPeer } from "./server.create.js";

const NO_EFFECTS = { reads: [], writes: [] };

/** A registry with the procedures of this package, `test.same` (it gives its input) and `test.deadline` (the time that its call has). */
function registryOf(): ProcedureRegistry {
  const registry = new ProcedureRegistry();
  for (const procedure of procedures) registry.register(procedure);
  registry.register(
    createProcedure()
      .path(["test", "same"])
      .input(z.unknown())
      .output(z.object({ given: z.unknown() }))
      .meta({ effects: NO_EFFECTS })
      .handler(async (given) => ({ given }))
      .build(),
  );
  registry.register(
    createProcedure()
      .path(["test", "deadline"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: NO_EFFECTS })
      .handler(async (_input, ctx) => (ctx?.capability?.deadline ?? Number.NaN) - Date.now())
      .build(),
  );
  return registry;
}

const registry = registryOf();
/** This function calls one procedure of the package in the process, as a host does it. */
async function run<T>(path: string, input: unknown, context: Partial<ProcedureContext> = {}): Promise<T> {
  const segments = path.split(".");
  return (await outputValue(await invokePath(segments, input, { registry, ...context } as never), segments)) as T;
}

const peers: Peer[] = [];
const sockets: Server[] = [];
afterEach(async () => {
  const { connections } = await run<{ connections: { connectionId: string }[] }>("server.connections", {});
  for (const { connectionId } of connections) await run("server.disconnect", { connectionId });
  for (const serverId of getActivePeerIds()) await run("server.close", { serverId });
  for (const peer of peers.splice(0)) await peer.stop();
  for (const server of sockets.splice(0)) server.close();
});

async function startPeer(type: "http" | "websocket", options: Partial<PeerOptions> = {}): Promise<{ readonly peer: Peer; readonly address: string }> {
  const peer = await createPeer({ id: `peer-${type}`, registry: registryOf(), transports: [{ type, port: 0, host: "127.0.0.1" }], ...options });
  peers.push(peer);
  await peer.start();
  return { peer, address: peer.getEndpoints()[0]!.address };
}

interface Listed {
  readonly connectionId: string;
  readonly remotePeerId: string;
  readonly state: string;
  readonly remoteProcedureCount: number;
}
const listed = async (connectionId: string): Promise<Listed | undefined> =>
  (await run<{ connections: Listed[] }>("server.connections", {})).connections.find((one) => one.connectionId === connectionId);

describe("server.create and server.close", () => {
  const input = { transports: [{ type: "http", port: undefined, host: "127.0.0.1" }], autoRegister: false };
  const create = async (): Promise<{ serverId: string; address: string }> => {
    // The schema has no port 0, because a person gives a real port. The test takes the peer of the package for a free port.
    const handler = procedures.find((one) => one.path.join(".") === "server.create")!.handler!;
    const made = (await handler({ ...input, transports: [{ type: "http", port: 0, host: "127.0.0.1" }] }, { registry } as never)) as { serverId: string; endpoints: { address: string }[] };
    return { serverId: made.serverId, address: made.endpoints[0]!.address };
  };

  it("stops the server with the id, closes its port, and gives false for an id that is not there", async () => {
    const { serverId, address } = await create();
    expect(getActivePeerIds()).toEqual([serverId]);
    expect((await fetch(`${address}/host/info`, { method: "POST", body: "{}", headers: { "content-type": "application/json" } })).status).toBe(200);
    expect(await run("server.close", { serverId })).toEqual({ success: true });
    expect(getPeer(serverId)).toBeUndefined();
    await expect(fetch(address)).rejects.toThrow();
    expect(await run("server.close", { serverId })).toEqual({ success: false });
  });

  it("keeps no server that its owner stopped", async () => {
    const [first, second] = [await create(), await create()];
    expect(getActivePeerIds()).toHaveLength(2);
    await getPeer(first.serverId)!.stop();
    expect(getActivePeerIds()).toEqual([second.serverId]);
    expect(getPeer(first.serverId)).toBeUndefined();
  });

  it("gives each server an id that a caller cannot guess", async () => {
    const ids = [(await create()).serverId, (await create()).serverId];
    for (const id of ids) expect(id).toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(new Set(ids).size).toBe(2);
  });
});

describe("a connection to a peer", () => {
  it("has the id and the procedures of the peer, also over HTTP", async () => {
    for (const type of ["http", "websocket"] as const) {
      const { peer, address } = await startPeer(type);
      const { connectionId, remotePeerId } = await run<{ connectionId: string; remotePeerId: string }>("server.connect", { address });
      expect(remotePeerId).toBe(peer.id);
      const row = await listed(connectionId);
      expect(row).toMatchObject({ remotePeerId: peer.id, state: "connected" });
      expect(row!.remoteProcedureCount).toBeGreaterThan(5);
    }
  });

  it("does not stay connected after the peer stopped, and has no open state after its disconnect", async () => {
    const { peer, address } = await startPeer("websocket");
    const { connectionId } = await run<{ connectionId: string }>("server.connect", { address });
    const connection = getConnection(connectionId)!;
    await peer.stop();
    await expect.poll(async () => (await listed(connectionId))?.state).not.toBe("connected");
    expect(await run("server.disconnect", { connectionId })).toEqual({ success: true });
    expect(connection.remote.state).toBe("disconnected");
    expect(await listed(connectionId)).toBeUndefined();

    const http = await startPeer("http");
    const second = getConnection((await run<{ connectionId: string }>("server.connect", { address: http.address })).connectionId)!;
    await second.disconnect();
    expect(second.remote.state).toBe("disconnected");
  });

  it("gives false for the disconnect of an id that is not there, and an error for a call with it", async () => {
    expect(await run("server.disconnect", { connectionId: "conn-none" })).toEqual({ success: false });
    await expect(run("server.call", { connectionId: "conn-none", path: "test.same" })).rejects.toThrow("Connection not found");
    await expect(run("server.call", { path: "test.same" })).rejects.toThrow("connectionId or address");
  });

  it("has a limit for an address that does not answer", async () => {
    // This server takes the connection and sends nothing
    const silent = createServer(() => undefined);
    sockets.push(silent);
    await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
    const { port } = silent.address() as { port: number };
    const start = Date.now();
    await Promise.allSettled([run("server.connect", { address: `http://127.0.0.1:${port}/api`, timeout: 200 }), run("server.connect", { address: `ws://127.0.0.1:${port}/ws`, timeout: 200 })]);
    expect(Date.now() - start).toBeLessThan(5_000);
  }, 10_000);
});

describe("server.call", () => {
  it("gives each input to the remote procedure as it is, and an empty object for no input", async () => {
    const { address } = await startPeer("http");
    for (const input of [null, 0, false, "", [], { a: null }]) expect((await run<{ result: unknown }>("server.call", { address, path: "test.same", input })).result).toEqual({ given: input });
    expect((await run<{ result: unknown }>("server.call", { address, path: "test.same" })).result).toEqual({ given: {} });
  });

  it("gives the time that its own call has to the remote procedure", async () => {
    const { address } = await startPeer("http");
    const handler = procedures.find((one) => one.path.join(".") === "server.call")!.handler!;
    const context = { capability: { deadline: Date.now() + 20_000 } } as unknown as ProcedureContext;
    const { result } = (await handler({ address, path: "test.deadline", input: {} }, context)) as { result: number };
    expect(result).toBeGreaterThan(10_000);
    expect(result).toBeLessThanOrEqual(20_000);
  });
});

describe("_discovery.announce", () => {
  const announce = async (address: string): Promise<{ readonly peerId: string; readonly keys: readonly string[] }> => {
    const { result } = await run<{ result: { peerId: string; procedures: { path: string[] }[] } }>("server.call", { address, path: "_discovery.announce", input: {} });
    return { peerId: result.peerId, keys: result.procedures.map(({ path }) => path.join(".")) };
  };

  it("lists only the procedures that the peer serves, with the id of the peer at each call", async () => {
    const all = await startPeer("http");
    const first = await announce(all.address);
    expect(first.peerId).toBe(all.peer.id);
    expect((await announce(all.address)).peerId).toBe(all.peer.id);
    expect(first.keys).toEqual(expect.arrayContaining(["test.same", "server.call"]));
    expect(first.keys).not.toContain("_discovery.announce");

    const some = await startPeer("http", { expose: ([first]) => first === "test" || first === "_discovery" });
    const second = await announce(some.address);
    expect([...second.keys].sort()).toEqual(["test.deadline", "test.same"]);
  });

  it("gives one id for each call in a process with no host", async () => {
    const ids = [await run<{ peerId: string }>("_discovery.announce", {}), await run<{ peerId: string }>("_discovery.announce", {})].map(({ peerId }) => peerId);
    expect(ids[0]).toMatch(/^peer-/);
    expect(ids[1]).toBe(ids[0]);
  });
});
