/**
 * The close of a host with a client that does not read its answer, and the addresses of a listener on IPv6.
 *
 * Before, the close of each listener waited for that client for ever. So the phase `close transports` did not end in its cap,
 * and the process ended with the exit code 1.
 */

import { connect as connectSocket, type Socket } from "node:net";
import { networkInterfaces } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { service, type Lifecycle, type ServiceBuilder } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { createProcedure, createRegistry, ms, seconds, type LogFields } from "@procedures/client";
import { createProcedureHost, LOCAL_LISTENER_KNOBS, type ProcedureHost, type ProcedureHostOptions } from "./index.js";
import { urlHost } from "./url-host.js";

const lives: Lifecycle[] = [];
const sockets: Socket[] = [];
afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.destroy();
  for (const life of lives.splice(0)) await life.shutdown("the test ended");
});

/** This function gives a service with short phases. The cap of the phase `close transports` is long enough for a computer with much load. */
function serviceOf(name: string, closeCapMs = 4_000): ServiceBuilder {
  return service(name)
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(10))
    .phase("fail readiness", ms(10))
    .phase("stop intake", ms(100))
    .phase("drain", ms(200))
    .phase("close transports", ms(closeCapMs))
    .phase("stop the poller", ms(100))
    .phase("tear down dependencies", ms(100))
    .phase("close the health server", ms(100))
    .cooperativeWindow(ms(100))
    .onRepeatSignal("ignore");
}

/** A host with a procedure whose answer is larger than the buffers of a socket. */
function hostOf(options: Partial<ProcedureHostOptions>): ProcedureHost {
  const registry = createRegistry({
    name: "unread",
    procedures: [
      createProcedure()
        .path(["big", "read"])
        .input(z.object({}).passthrough())
        .output(z.string())
        .meta({ effects: { reads: ["big"], writes: [] } })
        .handler(async () => "x".repeat(30_000_000))
        .build(),
    ],
  });
  return createProcedureHost({ name: "unread", registry, listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }], ...options });
}

/** This function opens a call whose answer the client does not read after the first bytes. */
async function unreadCall(host: ProcedureHost): Promise<Socket> {
  const url = new URL(host.info.endpoints().find(({ type }) => type === "http")!.address);
  const socket = connectSocket(Number(url.port), url.hostname);
  sockets.push(socket);
  socket.on("error", () => undefined);
  await new Promise<void>((resolve) => socket.once("connect", () => resolve()));
  socket.write(`POST ${url.pathname}/big/read HTTP/1.1\r\nhost: ${url.host}\r\ncontent-type: application/json\r\ncontent-length: 2\r\n\r\n{}`);
  // The first bytes came, and then the client does not read more
  await new Promise<void>((resolve) => socket.once("data", () => resolve()));
  socket.pause();
  return socket;
}

describe("the close of a host", () => {
  it("ends in its cap with the exit code 0 when a client does not read, and one record tells it", async () => {
    const lines: { level: string; message: string; fields: LogFields }[] = [];
    const host = hostOf({ flushLimit: ms(100), logger: { log: (level, message, fields) => void lines.push({ level, message, fields }) } });
    const life = await host.declare(serviceOf("unread")).run({ process: fakeProcess() });
    const socket = await unreadCall(host);
    const closed = new Promise<void>((resolve) => socket.once("close", () => resolve()));
    await life.shutdown("the test ended");
    const code = await life.done;
    expect({ code, lines: lines.filter(({ message }) => message.includes("does not read")) }).toEqual({
      code: 0,
      lines: [{ level: "warn", message: expect.stringContaining("before each answer went out"), fields: { answers: 1, limitMs: 100 } }],
    });
    socket.resume();
    await closed;
  });

  it("closes its faces and listeners at the same time, so their waits do not add up to more than the cap", async () => {
    const host = hostOf({ faces: { http: true, ws: true }, flushLimit: ms(2_000) });
    const life = await host.declare(serviceOf("unread", 3_000)).run({ process: fakeProcess() });
    await unreadCall(host);
    await life.shutdown("the test ended");
    expect(await life.done).toBe(0);
  }, 20_000);
});

describe("a listener on IPv6", () => {
  const ipv6 = Object.values(networkInterfaces()).some((list) => list?.some((one) => one.address === "::1"));

  it("puts brackets around an IPv6 address, and gives localhost for all interfaces", () => {
    expect(["::1", "[::1]", "127.0.0.1", "::", "0.0.0.0", "a.example"].map(urlHost)).toEqual(["[::1]", "[::1]", "127.0.0.1", "localhost", "localhost", "a.example"]);
  });

  it("drops the zone of an IPv6 address, because a URL with a zone is not valid", () => {
    const hosts = ["fe80::1%eth0", "[fe80::1%eth0]"].map(urlHost);
    expect(hosts.map((host) => new URL(`http://${host}:3000/api`).hostname)).toEqual(["[fe80::1]", "[fe80::1]"]);
  });

  it.skipIf(!ipv6)("gives endpoints and probes that are valid URLs", async () => {
    const host = hostOf({ faces: { http: true, ws: true }, listen: [{ port: 0, host: "::1", knobs: LOCAL_LISTENER_KNOBS }] });
    lives.push(await host.declare(serviceOf("ipv6")).run({ process: fakeProcess() }));
    const addresses = [...host.info.endpoints().map(({ address }) => address), ...host.info.probes()];
    expect(addresses.map((address) => new URL(address).hostname)).toEqual(["[::1]", "[::1]", "[::1]"]);
    expect((await fetch(`${host.info.probes()[0]}/readiness`)).status).toBe(200);
  });
});
