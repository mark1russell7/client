/**
 * server.call with an address (audit O56 #2): the call makes a connection for itself, and it
 * closes that connection after a success, an error and an abort. Before, each call left its
 * client, its entry in the map of the connections and, with WebSocket, an open socket.
 */

import { afterAll, describe, it, expect, afterEach } from "vitest";
import * as z from "zod";
import { SeverityNumber } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { ProcedureRegistry, createProcedure, type ProcedureContext } from "@procedures/client";
import { createPeer, type Peer } from "../peer/index.js";
import { connect, disconnect, getConnectionIds } from "../connection/index.js";
import { serverCallProcedure, type ServerCallInput, type ServerCallOutput } from "./server.call.js";

/**
 * The port of the first endpoint of a started peer. The peer listens on port 0, so no other test or
 * process takes the port between a probe and the listen (EADDRINUSE on CI).
 */
function portOf(peer: Peer): number {
  const [endpoint] = peer.getEndpoints();
  const port = Number(new URL(endpoint!.address).port);
  expect(port).toBeGreaterThan(0);
  return port;
}

async function waitFor(check: () => boolean, what: string, limit = 3000): Promise<void> {
  const end = Date.now() + limit;
  while (!check()) {
    if (Date.now() > end) throw new Error(`waitFor: ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const NO_EFFECTS = { reads: [], writes: [] };

/** A registry with test.echo, test.fail and test.wait (it ends when its call is aborted). */
function registry(): ProcedureRegistry {
  const registry = new ProcedureRegistry();
  registry.register(
    createProcedure()
      .path(["test", "echo"])
      .input(z.object({ text: z.string() }))
      .output(z.string())
      .meta({ effects: NO_EFFECTS })
      .handler(async (input) => input.text)
      .build(),
  );
  registry.register(
    createProcedure()
      .path(["test", "fail"])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects: NO_EFFECTS })
      .handler(async () => {
        throw new Error("the remote procedure failed");
      })
      .build(),
  );
  registry.register(
    createProcedure()
      .path(["test", "wait"])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects: NO_EFFECTS })
      .handler(
        (_input, ctx) =>
          new Promise<string>((resolve) => {
            const timer = setTimeout(() => resolve("late"), 10_000);
            ctx?.signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              resolve("aborted");
            });
          }),
      )
      .build(),
  );
  return registry;
}

const call = (input: ServerCallInput, ctx?: ProcedureContext): Promise<ServerCallOutput> =>
  Promise.resolve(serverCallProcedure.handler!(input, ctx as ProcedureContext) as ServerCallOutput | Promise<ServerCallOutput>);

const capture = captureTelemetry();
const unregister = capture.register();
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

let peers: Peer[] = [];
afterEach(async () => {
  for (const peer of peers) await peer.stop();
  peers = [];
  await capture.reset();
});

async function startPeer(type: "http" | "websocket"): Promise<{ peer: Peer; address: string }> {
  // The peers of this test have no discovery procedure: connect() makes a log record and goes on
  const peer = await createPeer({ id: `peer-call-${type}`, registry: registry(), transports: [{ type, port: 0, host: "127.0.0.1" }] });
  peers.push(peer);
  await peer.start();
  const port = portOf(peer);
  return { peer, address: type === "http" ? `http://127.0.0.1:${port}/api` : `ws://127.0.0.1:${port}/ws` };
}

describe("a peer with no discovery procedure", () => {
  it("gives a connection with no list, and one log record that tells why", async () => {
    const { address } = await startPeer("http");
    const connection = await connect({ address });
    expect(connection.remote).toMatchObject({ remotePeerId: "unknown", remoteProcedures: [] });
    await connection.disconnect();
    const records = (await capture.logRecords()).filter((record) => record.instrumentationScope.name === "@procedures/peer" && String(record.body).startsWith("The peer has no discovery"));
    expect(records).toHaveLength(1);
    expect(records[0]?.severityNumber).toBe(SeverityNumber.WARN);
    expect(records[0]?.attributes["exception.message"]).toEqual(expect.stringContaining("_discovery"));
  });
});

describe("server.call with an address closes its connection (audit O56 #2)", () => {
  it.each(["http", "websocket"] as const)("after a success, over %s", async (type) => {
    const { peer, address } = await startPeer(type);
    const before = getConnectionIds();
    const output = await call({ address, path: "test.echo", input: { text: "hi" } });
    expect(output.result).toBe("hi");
    expect(output.path).toEqual(["test", "echo"]);
    expect(getConnectionIds()).toEqual(before);
    if (type === "websocket") await waitFor(() => peer.connections().length === 0, "the peer has no open socket");
  });

  it.each(["http", "websocket"] as const)("after an error of the remote procedure, over %s", async (type) => {
    const { peer, address } = await startPeer(type);
    const before = getConnectionIds();
    await expect(call({ address, path: ["test", "fail"], input: {} })).rejects.toThrow("the remote procedure failed");
    expect(getConnectionIds()).toEqual(before);
    if (type === "websocket") await waitFor(() => peer.connections().length === 0, "the peer has no open socket");
  });

  it.each(["http", "websocket"] as const)("after an abort, over %s", async (type) => {
    const { peer, address } = await startPeer(type);
    const before = getConnectionIds();
    const controller = new AbortController();
    const pending = call({ address, path: "test.wait", input: {} }, { signal: controller.signal } as ProcedureContext);
    setTimeout(() => controller.abort(), 50);
    await expect(pending).rejects.toThrow();
    expect(getConnectionIds()).toEqual(before);
    if (type === "websocket") await waitFor(() => peer.connections().length === 0, "the peer has no open socket");
  });

  it("keeps a connection of server.connect open: its owner closes it", async () => {
    const { peer, address } = await startPeer("websocket");
    const connection = await connect({ address });
    try {
      const output = await call({ connectionId: connection.id, path: "test.echo", input: { text: "again" } });
      expect(output).toMatchObject({ result: "again", connectionId: connection.id });
      expect(getConnectionIds()).toContain(connection.id);
      expect(peer.connections()).toHaveLength(1);
    } finally {
      await disconnect(connection.id);
    }
    expect(getConnectionIds()).not.toContain(connection.id);
  });
});
