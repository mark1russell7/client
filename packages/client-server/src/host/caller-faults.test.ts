/**
 * The callers of a host that leave early, fail or claim the identity of another caller.
 *
 * - A caller that leaves before the head of a stream call ends the call: the service counts no call
 *   in flight, and the generator of the handler closes. This is so for HTTP and for WebSocket.
 * - A request of the static face that closes before the send leaves no open file.
 * - An error of a route that is not a procedure goes to the log of the host. The caller gets
 *   "internal error", with and without a service.
 * - A caller over HTTP cannot name the connection of a WebSocket caller. Two connections of two
 *   faces never have one id.
 * - The face with the longer base path gets its requests first, in each order of the options.
 * - A listener that the network can reach gives a warning when the host authenticates no caller.
 */

import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { service, type Lifecycle, type ServiceBuilder } from "@mark1russell7/service";
import { fakeProcess } from "@mark1russell7/service/testing";
import { betterAuthFace } from "@procedures/better-auth";
import {
  Client,
  WebSocketTransport,
  createEventBus,
  createProcedure,
  createRegistry,
  hostPolicy,
  liveTopic,
  ms,
  pathToMethod,
  seconds,
  type LogFields,
  type ProcedureRegistry,
} from "@procedures/client";
import { createProcedureHost, httpFace, staticFace, wsFace, LOCAL_LISTENER_KNOBS, type HostFace, type ProcedureHost, type ProcedureHostOptions } from "./index.js";
import { mountOrder } from "./mount-order.js";

const cleanups: Array<() => Promise<unknown> | unknown> = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** A service with short stages. */
function serviceOf(name: string): ServiceBuilder {
  return service(name)
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(10))
    .phase("fail readiness", ms(10))
    .phase("stop intake", ms(500))
    .phase("drain", ms(1000))
    .phase("close transports", ms(500))
    .phase("stop the poller", ms(100))
    .phase("tear down dependencies", ms(500))
    .phase("close the health server", ms(100))
    .cooperativeWindow(ms(500))
    .onRepeatSignal("ignore");
}

/** A logger that records each line. */
function recordingLogger() {
  const lines: Array<{ level: string; message: string; fields: LogFields }> = [];
  return { lines, log: (level: string, message: string, fields: LogFields) => void lines.push({ level, message, fields }) };
}

/** This function starts a host on a free port. */
async function runHost(options: ProcedureHostOptions): Promise<{ host: ProcedureHost; life: Lifecycle; origin: string }> {
  const host = createProcedureHost({ listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }], ...options });
  const life = await host.declare(serviceOf("caller-faults")).run({ process: fakeProcess() });
  cleanups.push(async () => {
    await life.shutdown("the test ended");
    await life.done;
  });
  return { host, life, origin: new URL(host.info.endpoints()[0]!.address.replace(/^ws:/, "http:")).origin };
}

function wsClient(host: ProcedureHost, path: string): { client: Client; transport: WebSocketTransport } {
  const url = host.info.endpoints().find((endpoint) => endpoint.type === "websocket" && endpoint.address.endsWith(path))!.address;
  const transport = new WebSocketTransport({ url, heartbeat: { enabled: false }, reconnect: { enabled: false } });
  cleanups.push(() => transport.close());
  return { transport, client: new Client({ transport, throwOnError: true }) };
}

/** A registry with a stream whose head waits for `open()`. It counts the started and the closed calls. */
function slowStream() {
  const state = { started: 0, closed: 0, open: (): void => undefined };
  const gate = new Promise<void>((resolve) => {
    state.open = resolve;
  });
  const handler = async () => {
    state.started++;
    await gate;
    return {
      [Symbol.asyncIterator]: () => ({
        next: () => new Promise(() => undefined),
        return: () => {
          state.closed++;
          return Promise.resolve({ done: true, value: undefined });
        },
      }),
    };
  };
  const procedure = createProcedure().path(["test", "slow"]).input(z.object({})).output(z.string()).meta({ effects: { reads: [], writes: [] } }).handler(handler as never).build();
  return { state, registry: createRegistry({ name: "slow-stream", procedures: [procedure] }) };
}

describe("a caller that leaves before the head of a stream call", () => {
  it.each(["application/x-ndjson", "application/json"])("leaves no call in flight over HTTP (%s)", async (accept) => {
    const { state, registry } = slowStream();
    const { host, life, origin } = await runHost({ registry });
    const leave = new AbortController();
    const calls = [1, 2, 3].map(() =>
      fetch(`${origin}/api/test/slow`, { method: "POST", headers: { "content-type": "application/json", accept }, body: "{}", signal: leave.signal }).catch(() => undefined),
    );
    await expect.poll(() => state.started).toBe(3);
    expect(life.inFlight()).toBe(3);
    leave.abort();
    await Promise.all(calls);
    // The server reads the close of the connections before the head
    await new Promise((resolve) => setTimeout(resolve, 50));
    state.open();
    await expect.poll(() => life.inFlight()).toBe(0);
    await expect.poll(() => host.server.inFlight()).toBe(0);
    expect(state.closed).toBe(3);
  });

  it("leaves no call in flight over WebSocket", async () => {
    const { state, registry } = slowStream();
    const { host, life } = await runHost({ registry, faces: { ws: true } });
    const { client } = wsClient(host, "/ws");
    const leave = new AbortController();
    const read = (async () => {
      for await (const _item of client.stream(pathToMethod(["test", "slow"]), {}, { signal: leave.signal })) void _item;
    })().catch(() => undefined);
    await expect.poll(() => state.started).toBe(1);
    leave.abort();
    await read;
    await new Promise((resolve) => setTimeout(resolve, 50));
    state.open();
    await expect.poll(() => life.inFlight()).toBe(0);
    await expect.poll(() => host.server.inFlight()).toBe(0);
    expect(state.closed).toBe(1);
  });
});

describe("a request of the static face that closes at once", () => {
  it.runIf(process.platform === "linux")("leaves no open file", async () => {
    const root = mkdtempSync(join(tmpdir(), "caller-faults-"));
    cleanups.push(() => rmSync(root, { recursive: true, force: true }));
    writeFileSync(join(root, "index.html"), "x".repeat(200_000));
    const { life, origin } = await runHost({ registry: createRegistry(), faces: { page: staticFace({ root }) } });
    const open = (): number => readdirSync("/proc/self/fd").length;
    await (await fetch(`${origin}/`)).text();
    const before = open();
    const port = Number(new URL(origin).port);
    for (let count = 0; count < 60; count++) {
      await new Promise<void>((resolve) => {
        const socket = connect(port, "127.0.0.1", () => {
          socket.write("GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n", () => {
            socket.destroy();
            resolve();
          });
        });
      });
    }
    await expect.poll(() => life.inFlight()).toBe(0);
    await expect.poll(open).toBeLessThan(before + 10);
  });
});

describe("an error of a route that is not a procedure", () => {
  const SECRET = "connect ECONNREFUSED 10.0.0.5:27017 user=admin";
  const faces = { auth: betterAuthFace({ handler: () => Promise.reject(new Error(SECRET)) }) };

  it("goes to the log of the host, and the caller gets no detail", async () => {
    const logger = recordingLogger();
    const seen: unknown[] = [];
    const { origin } = await runHost({ registry: createRegistry(), faces, logger, serverOptions: { onError: (error) => void seen.push(error) } });
    const response = await fetch(`${origin}/auth/get-session`);
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "internal error", code: "INTERNAL_ERROR", retryable: false });
    expect(seen.map((error) => (error as Error).message)).toEqual([SECRET]);
  });

  it("gets one line of the logger without a hook", async () => {
    const logger = recordingLogger();
    const { origin } = await runHost({ registry: createRegistry(), faces, logger });
    await (await fetch(`${origin}/auth/get-session`)).text();
    const lines = logger.lines.filter((line) => line.level === "error");
    expect(lines).toHaveLength(1);
    expect(String((lines[0]!.fields["error"] as Error).message)).toBe(SECRET);
  });

  it("does not reach the caller before the host runs under a service", async () => {
    const logger = recordingLogger();
    const { createServer } = await import("node:http");
    const host = createProcedureHost({ registry: createRegistry(), faces, logger });
    const app = createServer((req, res) => void host.handler(req, res));
    await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", () => resolve()));
    cleanups.push(() => new Promise((resolve) => app.close(resolve)));
    const response = await fetch(`http://127.0.0.1:${(app.address() as { port: number }).port}/auth/get-session`);
    expect(await response.text()).not.toContain("10.0.0.5");
    expect(logger.lines.filter((line) => line.level === "error")).toHaveLength(1);
  });
});

describe("the connection of a caller", () => {
  it("is not a claim of the metadata of an HTTP request", async () => {
    const events = { bus: createEventBus(), topics: ["live.*"], live: { expiresAfter: seconds(300), admitSet: () => ({ by: "the host" }), window: ms(0) } };
    const { host, origin } = await runHost({ registry: createRegistry(), policy: hostPolicy({ events }), faces: { http: true, ws: true } });
    const topic = liveTopic("room");
    await wsClient(host, "/ws").client.call(pathToMethod(["live", "set"]), { topic, key: "ann", value: 1 });
    const [connectionId] = host.connections();
    const leave = (metadata: Record<string, unknown>) =>
      fetch(`${origin}/api/live/leave`, { method: "POST", headers: { "content-type": "application/json", "x-metadata": JSON.stringify(metadata) }, body: JSON.stringify({ topic, key: "ann" }) });
    expect((await leave({ connectionId })).status).toBe(403);
  });

  it("has an id of its own on each face, also at one time and with one count", async () => {
    vi.spyOn(Date, "now").mockReturnValue(1_800_000_000_000);
    const { host } = await runHost({ registry: createRegistry(), faces: { ws: true, readWs: wsFace({ path: "/read/ws" }) } });
    const info = pathToMethod(["host", "info"]);
    const own = `:${new URL(host.info.endpoints()[0]!.address).port}/ws`;
    await Promise.all([own, "/read/ws"].map((path) => wsClient(host, path).client.call(info, {})));
    await expect.poll(() => host.connections().length).toBe(2);
    expect(new Set(host.connections()).size).toBe(2);
  });
});

describe("the order of the faces of a listener", () => {
  function notes(ran: string[]): ProcedureRegistry {
    const one = (path: string[], writes: string[]) =>
      createProcedure().path(path).input(z.object({})).output(z.string()).meta({ effects: { reads: ["notes"], writes } }).handler(async () => {
        ran.push(path.join("."));
        return "ok";
      }).build();
    return createRegistry({ name: "mount-order", procedures: [one(["notes", "get"], []), one(["notes", "set"], ["notes"]), one(["admin", "users", "delete"], ["notes"])] });
  }
  const read = { narrowing: { effects: { writes: [] } }, expose: ["notes.*"] };

  it("gives the requests of a read-only face under the full face to the read-only face", async () => {
    const ran: string[] = [];
    // The full face comes first, as in the example of the README
    const { origin } = await runHost({ registry: notes(ran), faces: { http: { basePath: "/rpc" }, readHttp: httpFace({ basePath: "/rpc/read", ...read }) } });
    const post = async (path: string): Promise<number> => (await fetch(`${origin}${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status;
    expect(await post("/rpc/read/notes/set")).toBe(403);
    expect(await post("/rpc/read/admin.users/delete")).toBe(404);
    expect(await post("/rpc/read/notes/get")).toBe(200);
    expect(await post("/rpc/notes/set")).toBe(200);
    expect(ran).toEqual(["notes.get", "notes.set"]);
  });

  it("keeps the place of each other face, and moves only a face with a shorter base path", () => {
    const face = (path?: string): HostFace => (path === undefined ? {} : { endpoint: { type: "http", scheme: "http", path } });
    const paths = (given: Array<string | undefined>): Array<string | undefined> => mountOrder(given.map(face)).map((each) => each.endpoint?.path);
    expect(paths(["/rpc", "/rpc/read"])).toEqual(["/rpc/read", "/rpc"]);
    expect(paths(["/", undefined, "/api"])).toEqual([undefined, "/api", "/"]);
    expect(paths(["/b", "/a", "/rpc", "/rpcs", "/b"])).toEqual(["/b", "/a", "/rpc", "/rpcs", "/b"]);
    expect(paths(["/", "/a", "/a/b/c", "/a/b"])).toEqual(["/a/b/c", "/a/b", "/a", "/"]);
  });
});

describe("a listener that the network can reach", () => {
  async function warnings(options: ProcedureHostOptions, address: string): Promise<string[]> {
    const logger = recordingLogger();
    await runHost({ registry: createRegistry(), logger, listen: [{ port: 0, host: address, knobs: LOCAL_LISTENER_KNOBS }], ...options });
    return logger.lines.filter((line) => line.level === "warn").map((line) => line.message);
  }

  it("gives a warning when the host authenticates no caller", async () => {
    expect(await warnings({}, "0.0.0.0")).toEqual([expect.stringContaining("authenticates no caller")]);
  });

  it("gives no warning with a token, on loopback, or for a face without procedures", async () => {
    expect(await warnings({ policy: hostPolicy({ token: "a-long-token" }) }, "0.0.0.0")).toEqual([]);
    expect(await warnings({}, "127.0.0.1")).toEqual([]);
    expect(await warnings({ faces: { page: staticFace({ root: "." }) } }, "0.0.0.0")).toEqual([]);
  });
});
