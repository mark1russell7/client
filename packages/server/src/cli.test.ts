/**
 * The server CLI starts and answers `host.info` with its token (a smoke test for deep dive CLI-6,
 * where the CLI crashed at startup). It runs the built dist/cli.js. The server needs a token by
 * default and serves only the procedures of `--expose` (docs review of 2026-10-08: the
 * standalone server had no token and no expose rule).
 */

import { afterEach, describe, it, expect } from "vitest";
import { childServerGroup, type ChildServer } from "@mark1russell7/rigor-testkit/child";
import { fileURLToPath } from "node:url";

const CLI = fileURLToPath(new URL("../dist/cli.js", import.meta.url));

const servers = childServerGroup();
afterEach(() => servers.stopAll());

/** This function starts the CLI on a free port, and waits until it reports the port and its last line. */
const startServer = (args: string[]): Promise<ChildServer> =>
  servers.start({
    command: process.execPath,
    args: [CLI, "--port", "0", ...args],
    env: { ...process.env, SERVER_TOKEN: "" },
    report: { from: "stdout", pattern: /\[http\] http:\/\/127\.0\.0\.1:(\d+)/ },
    ready: /Press Ctrl\+C/,
    timeoutMs: 30_000,
  });

/** A procedure call over HTTP, with or without a token. */
async function call(port: number, path: string, token?: string): Promise<number> {
  const response = await fetch(`http://127.0.0.1:${port}/api/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: "{}",
  });
  await response.arrayBuffer();
  return response.status;
}

describe("server CLI", () => {
  it("starts, and answers host.info with its token: it has no /health route (CLI-7)", async () => {
    const { port, output } = await startServer([]);
    const token = /Token \(random, for this run\): ([0-9a-f]+)/.exec(output())?.[1];
    expect(await call(port, "host/info", token)).toBe(200);
    const health = await fetch(`http://127.0.0.1:${port}/health`);
    await health.arrayBuffer();
    expect(health.status).toBe(404);
  }, 60000);

  it("needs a token by default: a random one that it prints", async () => {
    const { port, output } = await startServer([]);
    const token = /Token \(random, for this run\): ([0-9a-f]+)/.exec(output())?.[1];
    expect(token).toBeDefined();
    expect(await call(port, "server/connections")).toBe(401);
    expect(await call(port, "server/connections", token)).toBe(200);
  }, 60000);

  it("serves only the procedures of --expose, and takes the token of --token", async () => {
    const { port } = await startServer(["--token", "s3cret", "--expose", "server.connections"]);
    expect(await call(port, "server/connections", "s3cret")).toBe(200);
    expect(await call(port, "server/status", "s3cret")).toBe(404);
    expect(await call(port, "server/connections", "wrong")).toBe(401);
  }, 60000);

  it("serves without a token only with --no-token", async () => {
    const { port, output } = await startServer(["--no-token"]);
    expect(output()).toContain("No token");
    expect(await call(port, "server/connections")).toBe(200);
  }, 60000);
});
