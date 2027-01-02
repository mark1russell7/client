/**
 * A peer runs the lifecycle of its own service on `embeddedProcess()` of `@mark1russell7/service`
 * (CLI-7, SYS-27). The port installs no handler of a signal, and it never holds or ends the process.
 * Thus a test or a script that starts a peer keeps its own signals and its own exit.
 */

import { createServer, type AddressInfo } from "node:net";
import { describe, it, expect } from "vitest";
import { ProcedureRegistry } from "@procedures/client";
import { createPeer } from "./index.js";

const EVENTS = ["SIGINT", "SIGTERM", "SIGQUIT"] as const;

/** The count of the handlers of each signal of the process. */
function handlers(): Record<string, number> {
  return Object.fromEntries(EVENTS.map((event) => [event, process.listenerCount(event)]));
}

/** A port that nobody uses now. */
async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const { port } = server.address() as AddressInfo;
  await new Promise<void>((resolve) => server.close(() => resolve()));
  return port;
}

describe("the lifecycle of a peer (CLI-7, SYS-27)", () => {
  it("installs no signal handler at its start, and stop() leaves the process without one", async () => {
    const before = handlers();
    const peer = await createPeer({ id: "peer-lifecycle", registry: new ProcedureRegistry(), transports: [{ type: "http", port: 0, host: "127.0.0.1" }] });
    await peer.start();
    expect(peer.getEndpoints()).toHaveLength(1);
    expect(handlers()).toEqual(before);
    await peer.stop();
    expect(handlers()).toEqual(before);
    expect(peer.getEndpoints()).toEqual([]);
  });

  it("stops also when stop() comes during the start, and keeps no port open", async () => {
    const port = await freePort();
    const peer = await createPeer({ id: "peer-early-stop", registry: new ProcedureRegistry(), transports: [{ type: "http", port, host: "127.0.0.1" }] });
    const started = peer.start();
    const again = peer.start();
    await Promise.all([peer.stop(), peer.stop()]);
    await Promise.all([started, again]);
    expect(peer.getEndpoints()).toEqual([]);
    await expect(fetch(`http://127.0.0.1:${port}/`)).rejects.toMatchObject({ cause: { code: "ECONNREFUSED" } });
    await expect(peer.start()).rejects.toThrow("This peer stopped");
  });

  it("gives the error of the start to start(), and not to a stop() at the same time", async () => {
    const first = await createPeer({ id: "peer-port", registry: new ProcedureRegistry(), transports: [{ type: "http", port: 0, host: "127.0.0.1" }] });
    await first.start();
    const port = Number(new URL(first.getEndpoints()[0]!.address).port);
    const second = await createPeer({ id: "peer-port-2", registry: new ProcedureRegistry(), transports: [{ type: "http", port, host: "127.0.0.1" }] });
    const started = expect(second.start()).rejects.toThrow(/EADDRINUSE/);
    await second.stop();
    await started;
    await first.stop();
  });
});
