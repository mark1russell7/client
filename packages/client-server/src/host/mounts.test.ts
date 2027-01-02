/**
 * The mounts of the host: its handlers for the listener of an app, and its own listeners.
 *
 * - `host.handler` and `host.upgrade` give the scope to the faces, have the latest stage of the faces, and
 *   give false for a request or a socket that no face took.
 * - An upgrade that no face took gets 503 on a listener of the host.
 * - Two listeners with one port get different names. The error of a listener with no faces names HTTP.
 * - An option of a face with the value `undefined` does not remove a rule of the host.
 * - A rule of the policy wins over the same option of the server.
 * - The timers of the faces run on the clock of the host.
 * - The stop of the host first lets an ended answer go out to a slow reader.
 */

import { createServer, request, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { connect, type AddressInfo, type Socket } from "node:net";
import type { Duplex } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import type { Lifecycle } from "@mark1russell7/service";
import type { MountStage } from "@mark1russell7/service/http";
import { fakeClock, fakeProcess } from "@mark1russell7/service/testing";
import { createProcedure, createRegistry, hostPolicy, ms, seconds, type ProcedureRegistry } from "@procedures/client";
import { createProcedureHost, httpFace, localFace, wsFace, LOCAL_LISTENER_KNOBS, type HostFaceFactory, type ProcedureHost, type ProcedureHostOptions } from "./index.js";
import { newPeerId } from "./host-id.js";
import { serviceOf, type TestStages } from "../../test/service.js";

const cleanups: Array<() => Promise<unknown>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function registryOf(): ProcedureRegistry {
  return createRegistry({
    name: "mounts",
    procedures: [
      createProcedure().path(["notes", "read"]).input(z.object({})).output(z.string()).meta({ effects: { reads: ["notes"], writes: [] } }).handler(async () => "note").build(),
      createProcedure().path(["notes", "wipe"]).input(z.object({})).output(z.string()).meta({ effects: { reads: [], writes: ["notes"] } }).handler(async () => "wiped").build(),
      createProcedure()
        .path(["notes", "wait"])
        .input(z.object({}))
        .output(z.any())
        .meta({ effects: { reads: ["notes"], writes: [] } })
        .handler(async function* (_input: object, ctx?: { signal?: AbortSignal }) {
          yield "first";
          await new Promise<void>((done) => ctx?.signal?.addEventListener("abort", () => done(), { once: true }));
        })
        .build(),
    ],
  });
}

function hostOf(options: Partial<ProcedureHostOptions> = {}): ProcedureHost {
  return createProcedureHost({ name: "mounts", registry: registryOf(), ...options });
}

/** This function runs a host under a service, and gives the port of its first listener. */
async function run(host: ProcedureHost, stages: TestStages = {}): Promise<{ life: Lifecycle; port: number }> {
  const life = await host.declare(serviceOf("mounts", stages)).run({ process: fakeProcess() });
  cleanups.push(async () => {
    void life.shutdown("the test ended");
    await life.done;
  });
  return { life, port: Number(new URL(host.info.probes()[0]!).port) };
}

/** This function serves the handlers of a host on a listener of the test, and gives its port. */
async function appOf(host: ProcedureHost, onUpgrade: (taken: boolean, socket: Duplex) => void = () => undefined): Promise<number> {
  const app: Server = createServer((req, res) => {
    if (!host.handler(req, res)) res.writeHead(404).end();
  });
  app.on("upgrade", (req, socket, head) => onUpgrade(host.upgrade(req, socket, head), socket));
  await new Promise<void>((done) => app.listen(0, "127.0.0.1", done));
  cleanups.push(() => {
    app.closeAllConnections();
    return new Promise<void>((done) => app.close(() => done()));
  });
  return (app.address() as AddressInfo).port;
}

const WS_HEADERS = { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==" };

/** The status of an upgrade, and its socket when it opens. */
function upgrade(port: number, path = "/ws", headers: Record<string, string> = {}): Promise<{ status: number; socket?: Duplex }> {
  return new Promise((done, fail) => {
    const req = request({ host: "127.0.0.1", port, path, headers: { ...WS_HEADERS, ...headers } });
    req.on("upgrade", (res, socket) => {
      cleanups.push(async () => socket.destroy());
      done({ status: res.statusCode ?? 0, socket });
    });
    req.on("response", (res) => {
      res.resume();
      done({ status: res.statusCode ?? 0 });
    });
    req.on("error", fail);
    req.end();
  });
}

/** A face with one handler or one upgrade handler, each with a stage. */
function stagedFace(parts: { handler?: (...args: unknown[]) => boolean; upgrade?: (...args: unknown[]) => unknown; until?: MountStage; match?: string }): HostFaceFactory {
  const staged = <T extends object>(handler: T): T => (parts.until ? Object.assign(handler, { until: parts.until }) : handler);
  return () => ({
    ...(parts.handler ? { handler: staged(parts.handler) } : {}),
    ...(parts.upgrade ? { upgrade: { match: parts.match ?? "/own", handler: staged(parts.upgrade) } } : {}),
  });
}

describe("the handlers of a host for the listener of an app", () => {
  const req = { url: "/own" } as IncomingMessage;

  it("has the latest stage of its faces, and gives them the scope of the request", () => {
    const seen: unknown[] = [];
    const host = hostOf({
      faces: {
        early: stagedFace({ handler: () => false, upgrade: () => undefined, match: "/early", until: "stop intake" }),
        late: stagedFace({ handler: (...args) => seen.push(args[2]) > 0, upgrade: (...args) => seen.push(args[3]), until: "close transports" }),
      },
    });
    expect(host.handler.until).toBe("close transports");
    expect(host.upgrade.until).toBe("close transports");
    const scope = {} as never;
    expect(host.handler(req, {} as ServerResponse, scope)).toBe(true);
    expect(host.upgrade(req, {} as Duplex, Buffer.alloc(0), scope)).toBe(true);
    expect(seen).toEqual([scope, scope]);
    expect(hostOf().handler).not.toHaveProperty("until");
  });

  it("gives false for an upgrade that its face did not take, and for a path with no face", () => {
    const host = hostOf({ faces: { own: stagedFace({ upgrade: () => false }) } });
    expect(host.upgrade(req, {} as Duplex, Buffer.alloc(0))).toBe(false);
    expect(host.upgrade({ url: "/other" } as IncomingMessage, {} as Duplex, Buffer.alloc(0))).toBe(false);
    expect(host.handler(req, {} as ServerResponse)).toBe(false);
  });

  it("opens a WebSocket connection through host.upgrade", async () => {
    const taken: boolean[] = [];
    const port = await appOf(hostOf({ faces: { ws: true } }), (value, socket) => {
      taken.push(value);
      if (!value) socket.end("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
    });
    expect((await upgrade(port)).status).toBe(101);
    expect((await upgrade(port, "/nothing")).status).toBe(404);
    expect(taken).toEqual([true, false]);
  });
});

describe("the listeners of a host", () => {
  const knobs = LOCAL_LISTENER_KNOBS;

  it("answers 503 to an upgrade that its face did not take", async () => {
    const { port } = await run(hostOf({ faces: { own: stagedFace({ upgrade: () => false }) }, listen: [{ port: 0, knobs }] }));
    expect((await upgrade(port, "/own")).status).toBe(503);
  });

  it("gives each listener a name of its own, also with one port on two addresses", () => {
    const names = (listen: ProcedureHostOptions["listen"]): string[] => hostOf({ listen }).parts.map((part) => part.name).filter((name) => name.includes(".listen."));
    expect(names([{ port: 3000, knobs }])).toEqual(["mounts.listen.http"]);
    expect(names([{ port: 3000, knobs }, { port: 3001, knobs }])).toEqual(["mounts.listen.3000", "mounts.listen.3001"]);
    expect(names([{ port: 3000, knobs }, { port: 3000, host: "::1", knobs }, { port: 0, knobs }])).toEqual(["mounts.listen.3000-0", "mounts.listen.3000-1", "mounts.listen.2"]);
  });

  it("names HTTP in the listen error of a listener with no faces", async () => {
    const port = await appOf(hostOf());
    const host = hostOf({ listen: [{ port, faces: [], knobs }] });
    const life = await host.declare(serviceOf("mounts")).run({ process: fakeProcess() });
    await life.done;
    expect(life.errors.join()).toContain(`The HTTP server cannot listen on 127.0.0.1:${port}`);
  });

  it("lets an ended answer go out to a slow reader before the listener closes", async () => {
    const size = 20_000_000;
    let ended = false;
    const big: HostFaceFactory = () => ({
      handler: (_req, res) => {
        res.writeHead(200, { "Content-Length": String(size) });
        res.end(Buffer.alloc(size, "x"), () => (ended = true));
        return true;
      },
    });
    const { life, port } = await run(hostOf({ faces: { big }, listen: [{ port: 0, knobs }] }), { drain: ms(100), window: ms(50), closeTransports: seconds(8) });
    const socket: Socket = connect(port, "127.0.0.1");
    cleanups.push(async () => socket.destroy());
    socket.on("error", () => undefined);
    socket.pause();
    socket.write("GET / HTTP/1.1\r\nHost: 127.0.0.1\r\n\r\n");
    await vi.waitFor(() => expect(life.health).toBeDefined());
    await new Promise((done) => setTimeout(done, 100));
    const stopped = life.shutdown("the test stops the host");
    // The drain ends at its cap, because the reader took only the bytes of the buffers
    await new Promise((done) => setTimeout(done, 600));
    expect(ended).toBe(false);
    let received = 0;
    const closed = new Promise<void>((done) => socket.on("close", () => done()));
    socket.on("data", (chunk) => (received += chunk.length));
    socket.resume();
    await Promise.all([closed, stopped]);
    expect(received).toBeGreaterThan(size);
  }, 20_000);
});

describe("the options of a face and of the server", () => {
  it("keeps the admission of the host when authenticate is undefined, and uses an own function", async () => {
    const policy = hostPolicy({ token: "ws-token" });
    const port = await appOf(hostOf({ policy, faces: { ws: wsFace({ authenticate: undefined } as never) } }));
    expect((await upgrade(port)).status).toBe(401);
    expect((await upgrade(port, "/ws?token=ws-token")).status).toBe(101);
    const own = await appOf(hostOf({ policy, faces: { ws: wsFace({ authenticate: () => true }) } }));
    expect((await upgrade(own)).status).toBe(101);
  });

  it("keeps the browser rules of the policy when an option of a face is undefined", async () => {
    const policy = hostPolicy({ browser: { allowedOrigins: ["https://page.example"] } });
    const headers = { Origin: "https://page.example", "Content-Type": "application/json" };
    const port = await appOf(hostOf({ policy, faces: { http: httpFace({ allowedOrigins: undefined }), ws: wsFace({ allowedOrigins: undefined }) } }));
    expect((await fetch(`http://127.0.0.1:${port}/api/notes/read`, { method: "POST", headers, body: "{}" })).status).toBe(200);
    expect((await upgrade(port, "/ws", { Origin: headers.Origin })).status).toBe(101);
  });

  it("takes a call by GET only with allowGet of the policy", async () => {
    const status = async (allowGet: boolean): Promise<number> => (await fetch(`http://127.0.0.1:${await appOf(hostOf({ policy: hostPolicy({ browser: { allowGet } }) }))}/api/notes/read`)).status;
    expect(await status(true)).toBe(200);
    expect(await status(false)).not.toBe(200);
  });

  it("applies the capability of the policy when the options of the server have another one", async () => {
    const policy = hostPolicy({ capability: { effects: { writes: [] } } });
    const port = await appOf(hostOf({ policy, serverOptions: { capability: () => ({ effects: {} }) as never } }));
    const call = (name: string): Promise<Response> => fetch(`http://127.0.0.1:${port}/api/notes/${name}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    expect((await call("read")).status).toBe(200);
    expect((await call("wipe")).status).toBe(403);
  });

  it("gives one local face to one host only", () => {
    const local = localFace();
    hostOf({ faces: { local: local.face } });
    expect(() => hostOf({ faces: { local: local.face } })).toThrow("one localFace() for each host");
  });

  it("gives each host a random id", () => {
    expect(newPeerId()).toMatch(/^peer-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(hostOf().id).not.toBe(hostOf().id);
  });
});

describe("the clock of the host in the faces", () => {
  it("sends the heartbeat of a WebSocket connection on it", async () => {
    const clock = fakeClock();
    const port = await appOf(hostOf({ clock, faces: { ws: wsFace({ heartbeat: { interval: seconds(30) } }) } }));
    const { socket } = await upgrade(port);
    const frames: Buffer[] = [];
    socket!.on("data", (chunk: Buffer) => frames.push(chunk));
    await clock.advance(30_000);
    await vi.waitFor(() => expect(Buffer.concat(frames).length).toBeGreaterThan(0));
  });

  it("writes the keep-alive line of a stream on it", async () => {
    const clock = fakeClock();
    const port = await appOf(hostOf({ clock, faces: { http: { keepAlive: seconds(15) } } }));
    const abort = new AbortController();
    const answer = await fetch(`http://127.0.0.1:${port}/api/notes/wait`, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" }, body: "{}", signal: abort.signal });
    const reader = answer.body!.getReader();
    const text = async (): Promise<string> => new TextDecoder().decode((await reader.read()).value);
    expect(await text()).toContain("first");
    const next = text();
    await clock.advance(15_000);
    expect((await next).trim()).toBe("");
    abort.abort();
  });
});

describe("the end of a tracked request", () => {
  /** A face whose request never ends by itself. Its signals go in the list. */
  function hanging(signals: AbortSignal[]): HostFaceFactory {
    return (context) => ({
      handler: (req, res) => {
        void context.track!(req, res, "hang", (signal) => {
          signals.push(signal);
          return new Promise<void>(() => undefined);
        });
        return true;
      },
    });
  }

  it("gives 500 for a cut POST and 503 for a cut GET, as a call does", async () => {
    const signals: AbortSignal[] = [];
    const { life, port } = await run(hostOf({ faces: { own: hanging(signals) }, listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }] }), { drain: ms(200), window: ms(100) });
    const answers = ["POST", "GET"].map(async (method) => {
      const answer = await fetch(`http://127.0.0.1:${port}/hang`, { method });
      return [method, answer.status, await answer.json()];
    });
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    await life.shutdown("the test stops the host");
    expect(await Promise.all(answers)).toEqual([
      ["POST", 500, expect.objectContaining({ code: "UNAVAILABLE", retryable: false })],
      ["GET", 503, expect.objectContaining({ code: "UNAVAILABLE", retryable: true })],
    ]);
  });

  it("aborts the signal when the caller leaves a host with no service", async () => {
    const signals: AbortSignal[] = [];
    const port = await appOf(hostOf({ faces: { own: hanging(signals) } }));
    const abort = new AbortController();
    const answer = fetch(`http://127.0.0.1:${port}/hang`, { signal: abort.signal }).catch(() => undefined);
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    expect(signals[0]!.aborted).toBe(false);
    abort.abort();
    await answer;
    await vi.waitFor(() => expect(signals[0]!.aborted).toBe(true));
  });
});
