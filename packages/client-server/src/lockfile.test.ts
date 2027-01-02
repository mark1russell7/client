/**
 * The shared lockfile module (deep dive CLI-3, CLI-4, CLI-14): a server counts only when its
 * `host.info` answers with the peer id of its lockfile, and a client uses only a server of
 * its own folder and build. The tests use a temporary home folder, never the real ~/.mark.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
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

describe("the safety rules of a lockfile", () => {
  const folder = join(home, ".mark", "servers");
  const fileOf = (port: number): string => join(folder, `${port}.lock`);

  it.skipIf(process.platform === "win32")("gives the rights of the token to its user only, also for a file and a folder that were there before", () => {
    mkdirSync(folder, { recursive: true });
    chmodSync(folder, 0o755);
    writeFileSync(fileOf(7001), "{}");
    chmodSync(fileOf(7001), 0o644);
    lockfile.writeLockfile(lock(7001));
    expect([statSync(fileOf(7001)).mode & 0o777, statSync(folder).mode & 0o777]).toEqual([0o600, 0o700]);
    expect(lockfile.readLockfileForPort(7001)?.token).toBe("t");
    lockfile.removeLockfileForPort(7001);
  });

  it("writes in one step: a write that fails leaves no part of a file", () => {
    mkdirSync(fileOf(7002), { recursive: true });
    writeFileSync(join(fileOf(7002), "keep"), "");
    expect(() => lockfile.writeLockfile(lock(7002))).toThrow();
    expect(readdirSync(folder)).toEqual(["7002.lock"]);
    rmSync(fileOf(7002), { recursive: true });
  });

  it("skips each file that is not a lockfile", async () => {
    lockfile.writeLockfile(lock(healthPort));
    const texts = ["null", "3", '"text"', "[]", "{", "", '{"port":"7003"}'];
    for (const [index, text] of texts.entries()) writeFileSync(fileOf(7100 + index), text);
    expect(lockfile.readAllLockfiles().map(({ port }) => port)).toEqual([healthPort]);
    for (const index of texts.keys()) expect(lockfile.readLockfileForPort(7100 + index)).toBeNull();
    expect((await lockfile.findServer({ cwd: "/work", build: "build-1" }))?.port).toBe(healthPort);
    for (const index of texts.keys()) lockfile.removeLockfileForPort(7100 + index);
    lockfile.removeLockfileForPort(healthPort);
  });

  it("lets the handle of a host remove its own lockfile, and not the lockfile of the next host on the port", () => {
    const first = lockfile.lockfileHandle(lock(7004, { peerId: "first" }));
    first.connect();
    lockfile.lockfileHandle(lock(7004, { peerId: "next" })).connect();
    first.close();
    expect(lockfile.readLockfileForPort(7004)?.peerId).toBe("next");
    lockfile.lockfileHandle(lock(7004, { peerId: "next" })).close();
    expect(existsSync(fileOf(7004))).toBe(false);
  });

  it("removes the single lockfile of older versions only for its own port", () => {
    const legacy = join(home, ".mark", "server.lock");
    writeFileSync(legacy, JSON.stringify(lock(7005)));
    lockfile.removeLockfileForPort(7006);
    expect(existsSync(legacy)).toBe(true);
    lockfile.removeLockfileForPort(7005);
    expect(existsSync(legacy)).toBe(false);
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
    expect(await lockfile.checkServer(lock(1))).toBe("dead");
  });

  it("findServer: only a server of this folder and build, and it removes a dead server's lockfile", async () => {
    lockfile.writeLockfile(lock(healthPort));
    lockfile.writeLockfile(lock(1));
    expect((await lockfile.findServer({ cwd: "/work", build: "build-1" }))?.port).toBe(healthPort);
    expect(await lockfile.findServer({ cwd: "/elsewhere", build: "build-1" })).toBeNull();
    expect(await lockfile.findServer({ cwd: "/work", build: "build-2" })).toBeNull();
    expect(lockfile.readLockfileForPort(1)).toBeNull();
    lockfile.removeLockfileForPort(healthPort);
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
