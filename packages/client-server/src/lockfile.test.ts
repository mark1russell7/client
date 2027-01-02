/**
 * The shared lockfile module (deep dive CLI-3, CLI-4, CLI-14): a server counts only when its
 * `host.info` answers with the peer id of its lockfile, and a client uses only a server of
 * its own folder and build. The tests use a temporary home folder, never the real ~/.mark.
 */

import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type * as Lockfile from "./lockfile.js";

const home = mkdtempSync(join(tmpdir(), "mark-home-"));
process.env["HOME"] = home;
process.env["USERPROFILE"] = home;

let lockfile: typeof Lockfile;
let health: Server;
let healthPort = 0;

beforeAll(async () => {
  lockfile = await import("./lockfile.js");
  // host.info of a peer: a POST with the token of the lockfile (CLI-7)
  health = createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.method !== "POST" || req.url !== "/api/host/info") {
      res.statusCode = 404;
      res.end(JSON.stringify({ code: "NOT_FOUND" }));
      return;
    }
    if (req.headers.authorization !== "Bearer t") {
      res.statusCode = 401;
      res.end(JSON.stringify({ code: "UNAUTHORIZED" }));
      return;
    }
    res.end(JSON.stringify({ peerId: "peer-live" }));
  });
  await new Promise<void>((resolve) => health.listen(0, "127.0.0.1", () => resolve()));
  const address = health.address();
  healthPort = typeof address === "object" && address ? address.port : 0;
});

afterAll(async () => {
  await new Promise<void>((resolve) => health.close(() => resolve()));
  rmSync(home, { recursive: true, force: true });
});

function lock(port: number, overrides: Partial<Lockfile.LockfileData> = {}): Lockfile.LockfileData {
  return {
    pid: process.pid,
    port,
    transport: "http",
    endpoint: `http://127.0.0.1:${port}/api`,
    startedAt: new Date().toISOString(),
    token: "t",
    cwd: "/work",
    build: "build-1",
    peerId: "peer-live",
    ...overrides,
  };
}

/** The start of a server that had the time to open its port. */
const LONG_AGO = new Date(Date.now() - 3_600_000).toISOString();
const MATCH = { cwd: "/work", build: "build-1" };

/** A server with this handler on a free port. It gives the port. */
async function serverWith(handler: RequestListener): Promise<number> {
  const server = createServer(handler);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  servers.push(server);
  return (server.address() as AddressInfo).port;
}
const servers: Server[] = [];
afterEach(async () => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  for (const each of lockfile.readAllLockfiles()) lockfile.removeLockfileForPort(each.port);
});

describe("a server with no answer", () => {
  it("is silent and not dead when it is busy, and findServer finds it again later", async () => {
    let busy = true;
    const port = await serverWith((_request, response) => {
      // A busy server takes the connection, and it answers later
      if (!busy) response.end(JSON.stringify({ peerId: "peer-live" }));
    });
    lockfile.writeLockfile(lock(port, { startedAt: LONG_AGO }));
    expect(await lockfile.checkServer(lock(port), 100)).toBe("silent");
    expect(await lockfile.findServer(MATCH)).toBeNull();
    expect(lockfile.readLockfileForPort(port)?.token).toBe("t");
    busy = false;
    expect((await lockfile.findServer(MATCH))?.port).toBe(port);
  });

  it("is silent when the connection breaks, and dead when its process is gone too", async () => {
    const broken = await serverWith((request) => request.socket.destroy());
    const half = await serverWith((_request, response) => {
      response.write('{"peerId":');
      setTimeout(() => response.destroy(), 20);
    });
    for (const port of [broken, half]) expect(await lockfile.checkServer(lock(port))).toBe("silent");
    expect(await lockfile.checkServer(lock(broken, { pid: 2_147_483_000 }))).toBe("dead");
    const text = await serverWith((_request, response) => void response.end("no JSON"));
    expect(await lockfile.checkServer(lock(text))).toBe("other");
  });
});

describe("a server with only a WebSocket face", () => {
  const atSocket = (port: number, overrides: Partial<Lockfile.LockfileData> = {}) => lock(port, { transport: "websocket", endpoint: `ws://127.0.0.1:${port}/ws`, ...overrides });

  it("is alive with its token and its peer id, and other without them", async () => {
    const { createPeer } = await import("./peer/index.js");
    const { ProcedureRegistry } = await import("@procedures/client");
    const peer = await createPeer({ id: "peer-live", registry: new ProcedureRegistry(), transports: [{ type: "websocket", port: 0, host: "127.0.0.1", path: "/ws", token: "t" }] });
    await peer.start();
    try {
      const port = Number(new URL(peer.getEndpoints()[0]!.address).port);
      expect(await lockfile.checkServer(atSocket(port))).toBe("alive");
      expect(await lockfile.checkServer(atSocket(port, { peerId: "peer-old" }))).toBe("other");
      expect(await lockfile.checkServer(atSocket(port, { token: "wrong" }))).toBe("other");
      // The callers of findServer speak HTTP
      lockfile.writeLockfile(atSocket(port));
      expect(await lockfile.findServer(MATCH)).toBeNull();
      expect(lockfile.readLockfileForPort(port)).not.toBeNull();
    } finally {
      await peer.stop();
    }
  });

  it("is dead when its port is closed, also when another process has its id, and silent when it is busy", async () => {
    expect(await lockfile.checkServer(atSocket(await closedPort(), { startedAt: LONG_AGO }))).toBe("dead");
    expect(await lockfile.checkServer(atSocket(await serverWith(() => undefined)), 100)).toBe("silent");
    expect(await lockfile.checkServer(atSocket(await serverWith((_request, response) => void response.end("a page"))))).toBe("other");
  });
});

/** A port that refuses each connection. */
async function closedPort(): Promise<number> {
  const port = await serverWith(() => undefined);
  await new Promise<void>((resolve) => servers.pop()!.close(() => resolve()));
  return port;
}

describe("the lockfile of a server that starts, or of its successor", () => {
  it("stays while the process lives and had no time to open its port", async () => {
    const port = await closedPort();
    lockfile.writeLockfile(lock(port));
    expect(await lockfile.checkServer(lock(port))).toBe("dead");
    expect(await lockfile.findServer(MATCH)).toBeNull();
    expect(lockfile.readLockfileForPort(port)).not.toBeNull();
    // The process is gone: the start failed
    lockfile.writeLockfile(lock(port, { pid: 2_147_483_000 }));
    expect(await lockfile.findServer(MATCH)).toBeNull();
    expect(lockfile.readLockfileForPort(port)).toBeNull();
  });

  it("stays when the successor wrote it during the check of the old server", async () => {
    const old = lock(0, { startedAt: LONG_AGO, peerId: "peer-old" });
    const port = await serverWith((request) => {
      // The old server goes, and a new one takes the port: its lockfile is there before the check ends
      lockfile.writeLockfile(lock(port, { startedAt: LONG_AGO, peerId: "peer-new" }));
      request.socket.destroy();
    });
    lockfile.writeLockfile({ ...old, port, endpoint: `http://127.0.0.1:${port}/api`, pid: 2_147_483_000 });
    expect(await lockfile.findServer(MATCH)).toBeNull();
    expect(lockfile.readLockfileForPort(port)?.peerId).toBe("peer-new");
  });

  it("goes when the caller knows that the server ran", async () => {
    const port = await closedPort();
    const mine = lock(port);
    expect(lockfile.removeStaleLockfile(mine)).toBe(false);
    lockfile.writeLockfile(mine);
    expect(lockfile.removeStaleLockfile(mine)).toBe(false);
    expect(lockfile.removeStaleLockfile({ ...mine, peerId: "peer-old" }, { started: true })).toBe(false);
    expect(lockfile.removeStaleLockfile(mine, { started: true })).toBe(true);
    expect(lockfile.readLockfileForPort(port)).toBeNull();
  });
});

describe("lockfiles", () => {
  it("writes into the temporary home, not the real one", () => {
    lockfile.writeLockfile(lock(healthPort));
    expect(existsSync(join(home, ".mark", "servers", `${healthPort}.lock`))).toBe(true);
    lockfile.removeLockfileForPort(healthPort);
  });

  it("checkServer: alive only when host.info answers the lockfile's token with its peer id", async () => {
    expect(await lockfile.checkServer(lock(healthPort))).toBe("alive");
    expect(await lockfile.checkServer(lock(healthPort, { peerId: "another-peer" }))).toBe("other");
    expect(await lockfile.checkServer(lock(healthPort, { token: "wrong" }))).toBe("other");
    expect(await lockfile.checkServer(lock(await closedPort()))).toBe("dead");
  });

  it("findServer: only a server of this folder and build, and it removes a dead server's lockfile", async () => {
    lockfile.writeLockfile(lock(healthPort));
    const dead = await closedPort();
    lockfile.writeLockfile(lock(dead, { startedAt: LONG_AGO }));
    expect((await lockfile.findServer({ cwd: "/work", build: "build-1" }))?.port).toBe(healthPort);
    expect(await lockfile.findServer({ cwd: "/elsewhere", build: "build-1" })).toBeNull();
    expect(await lockfile.findServer({ cwd: "/work", build: "build-2" })).toBeNull();
    // findServer stops at the first live server, so the dead one is read for certain only when it is alone
    lockfile.removeLockfileForPort(healthPort);
    expect(await lockfile.findServer({ cwd: "/work", build: "build-1" })).toBeNull();
    expect(lockfile.readLockfileForPort(dead)).toBeNull();
  });

  it("findServer: only a server with the same fs root, and a caller without a root only a server without one", async () => {
    lockfile.writeLockfile(lock(healthPort, { fsRoot: "/work/data" }));
    expect((await lockfile.findServer({ cwd: "/work", build: "build-1", fsRoot: "/work/data" }))?.port).toBe(healthPort);
    expect(await lockfile.findServer({ cwd: "/work", build: "build-1", fsRoot: "/work/other" })).toBeNull();
    expect(await lockfile.findServer({ cwd: "/work", build: "build-1" })).toBeNull();
    lockfile.writeLockfile(lock(healthPort));
    expect(await lockfile.findServer({ cwd: "/work", build: "build-1", fsRoot: "/work/data" })).toBeNull();
    expect((await lockfile.findServer({ cwd: "/work", build: "build-1" }))?.port).toBe(healthPort);
    lockfile.removeLockfileForPort(healthPort);
  });

  it("findServer: never a server without a token (a lockfile of an older version)", async () => {
    const { token: _token, ...withoutToken } = lock(healthPort);
    lockfile.writeLockfile(withoutToken);
    expect(await lockfile.findServer({ cwd: "/work", build: "build-1" })).toBeNull();
    lockfile.removeLockfileForPort(healthPort);
  });
});
