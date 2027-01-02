/**
 * The host factory (CLI-10): one `createMcpHost()` call builds what the dev-tools server, the
 * app host and `mcp.serve` built by hand. The tests use the in-memory transport of the SDK, and
 * the stdio face on streams of the test.
 */

import { describe, it, expect, vi } from "vitest";
import { once } from "node:events";
import { PassThrough } from "node:stream";
import * as z from "zod";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createProcedure, createRegistry, defineModule, type AnyProcedure, type Interceptor, type ProcedurePath } from "@procedures/client";
import { createMcpHost, redirectConsoleToStderr, type McpHost } from "./host.js";
import { log } from "./log.js";
import { cleanupAfterEach } from "../test/support.js";

const read = (path: string[], text: string): AnyProcedure =>
  createProcedure()
    .path(path)
    .input(z.object({}).passthrough())
    .output(z.object({ text: z.string() }))
    .meta({ description: `read ${text}`, effects: { reads: ["store"], writes: [] } })
    .handler(async () => ({ text }))
    .build();

const write = (path: string[]): AnyProcedure =>
  createProcedure()
    .path(path)
    .input(z.object({}).passthrough())
    .output(z.object({ ok: z.boolean() }))
    .meta({ description: "write", effects: { reads: [], writes: ["store"] } })
    .handler(async () => ({ ok: true }))
    .build();

/** A module of an app: app.* procedures, and one procedure of another namespace. */
const appModule = defineModule("app-test", [
  read(["app", "get"], "doc"),
  write(["app", "set"]),
  read(["admin", "dump"], "secret"),
]);

const cleanups = cleanupAfterEach();

async function connect(host: McpHost, clientSide: InMemoryTransport): Promise<McpClient> {
  await host.start();
  const client = new McpClient({ name: "test", version: "0" });
  await client.connect(clientSide);
  cleanups.push(async () => {
    await client.close();
    await host.stop();
  });
  return client;
}

describe("createMcpHost", () => {
  it("builds an app host in one call: a surface, read only, and the policy", async () => {
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    // The whole app host after CLI-10:
    const host = createMcpHost({
      registry: createRegistry(appModule),
      surface: { namespaces: ["app"] },
      readOnly: true,
      name: "app",
      version: "0.1.0",
      faces: { sdk: serverSide },
    });
    const client = await connect(host, clientSide);

    expect(client.getServerVersion()).toMatchObject({ name: "app", version: "0.1.0" });
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["app.get"]);
    expect(host.tools().map((tool) => tool.name)).toEqual(["app.get"]);
    expect(host.policy.strictCalls).toBe(true);
    const result = (await client.callTool({ name: "app.get", arguments: {} })) as { content: Array<{ text: string }>; structuredContent?: unknown };
    expect(result.structuredContent).toEqual({ text: "doc" });
    // A tool outside the list does not answer, and the server refuses a write in read-only mode
    const refused = (await client.callTool({ name: "app.set", arguments: {} })) as { isError?: boolean };
    expect(refused.isError).toBe(true);
    const direct = await host.server.handle({ id: "w", method: { service: "app", operation: "set" }, payload: {}, metadata: {} });
    expect(direct.status.type).toBe("error");
  });

  it("serves a subset of tools by key, and the instructions of the server", async () => {
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const host = createMcpHost({
      modules: [appModule],
      surface: ["app.set", "admin.*"],
      exclude: ["admin.dump"],
      instructions: "Use app.set to change a document.",
      faces: { sdk: serverSide },
    });
    const client = await connect(host, clientSide);
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(["app.set"]);
    expect(client.getInstructions()).toBe("Use app.set to change a document.");
  });

  it("keeps the tool names of a server that moves to the host", async () => {
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const host = createMcpHost({
      modules: [appModule],
      surface: { namespaces: ["app"] },
      toolName: (path) => path.join("_"),
      faces: { sdk: serverSide },
    });
    const client = await connect(host, clientSide);
    expect((await client.listTools()).tools.map((tool) => tool.name).sort()).toEqual(["app_get", "app_set"]);
    expect(host.tools().map((tool) => tool.name).sort()).toEqual(["app_get", "app_set"]);
    const result = (await client.callTool({ name: "app_get", arguments: {} })) as { structuredContent?: unknown };
    expect(result.structuredContent).toEqual({ text: "doc" });
  });

  it("lists the three search tools with listing search, and finds only the tools of the surface", async () => {
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const host = createMcpHost({
      modules: [appModule],
      surface: { namespaces: ["app"] },
      listing: "search",
      faces: { sdk: serverSide },
    });
    const client = await connect(host, clientSide);
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(["search_tools", "describe_tool", "call_tool"]);
    const search = (await client.callTool({ name: "search_tools", arguments: { query: "app dump get" } })) as { structuredContent?: { hits: { name: string }[] } };
    expect(search.structuredContent!.hits.map((hit) => hit.name)).not.toContain("admin.dump");
    expect(search.structuredContent!.hits.map((hit) => hit.name)).toContain("app.get");
    const called = (await client.callTool({ name: "call_tool", arguments: { name: "app.get" } })) as { structuredContent?: unknown };
    expect(called.structuredContent).toEqual({ text: "doc" });
    const refused = (await client.callTool({ name: "call_tool", arguments: { name: "admin.dump" } })) as { isError?: boolean };
    expect(refused.isError).toBe(true);
  });

  it("gives the interceptors the registry and the expose rule of the host", async () => {
    let seen: { expose?: ((path: ProcedurePath) => boolean) | undefined; calls: number } = { calls: 0 };
    const counter: Interceptor = (_invocation, next) => {
      seen.calls++;
      return next();
    };
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const host = createMcpHost({
      modules: [appModule],
      surface: { namespaces: ["app"] },
      interceptors: ({ expose }) => {
        seen = { expose, calls: 0 };
        return [counter];
      },
      faces: { sdk: serverSide },
    });
    const client = await connect(host, clientSide);
    expect(seen.expose?.(["app", "get"])).toBe(true);
    expect(seen.expose?.(["admin", "dump"])).toBe(false);
    await client.callTool({ name: "app.get", arguments: {} });
    expect(seen.calls).toBe(1);
  });

  it("stops when the input of stdio ends", async () => {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const lines: string[] = [];
    stdout.on("data", (chunk: Buffer) => lines.push(...chunk.toString("utf8").split("\n").filter(Boolean)));
    const host = createMcpHost({
      modules: [appModule],
      surface: { namespaces: ["app"] },
      faces: { stdio: { stdin, stdout, redirectConsole: false } },
    });
    await host.start();
    expect(host.state()).toMatchObject({ running: true, faces: [{ transport: "stdio", running: true }] });
    stdin.write(
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } }) + "\n",
    );
    await new Promise<void>((resolve) => {
      const wait = (): void => (lines.length > 0 ? resolve() : void setTimeout(wait, 5));
      wait();
    });
    expect(JSON.parse(lines[0]!)).toMatchObject({ id: 1, result: { serverInfo: { name: "procedure-server" } } });
    stdin.end();
    await host.closed;
    expect(host.state()).toMatchObject({ running: false, faces: [{ running: false }] });
    await expect(host.start()).rejects.toThrow("stops one time");
  });

  it("serves the tools over stdio with a token in the policy: stdio is a local face (CLI-1)", async () => {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    const lines: string[] = [];
    stdout.on("data", (chunk: Buffer) => lines.push(...chunk.toString("utf8").split("\n").filter(Boolean)));
    const host = createMcpHost({
      modules: [appModule],
      surface: { namespaces: ["app"] },
      policy: { token: "stdio-host-token-0123456789" },
      faces: { stdio: { stdin, stdout, stopOnEnd: false, redirectConsole: false } },
    });
    cleanups.push(() => host.stop());
    await host.start();
    const answerTo = async (id: number): Promise<Record<string, unknown>> => {
      const until = Date.now() + 5000;
      for (;;) {
        const line = lines.map((text) => JSON.parse(text) as Record<string, unknown>).find((message) => message["id"] === id);
        if (line) return line;
        if (Date.now() > until) throw new Error(`no answer to ${id}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
    };
    const send = (message: Record<string, unknown>): void => void stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
    send({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "0" } } });
    await answerTo(1);
    send({ method: "notifications/initialized" });
    send({ id: 2, method: "tools/call", params: { name: "app.get", arguments: {} } });
    const result = (await answerTo(2))["result"] as { isError?: boolean; structuredContent?: unknown };
    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ text: "doc" });
  });

  it("keeps running at the end of stdio without stopOnEnd", async () => {
    const stdin = new PassThrough();
    const host = createMcpHost({ modules: [appModule], faces: { stdio: { stdin, stdout: new PassThrough(), stopOnEnd: false, redirectConsole: false } } });
    cleanups.push(() => host.stop());
    await host.start();
    const ended = once(stdin, "end");
    stdin.end();
    await ended;
    // A stop at the end closes an idle host in the same turn of the event loop
    await new Promise((resolve) => setImmediate(resolve));
    expect(host.state().running).toBe(true);
  });

  it("keeps the strict calls of the host with an undefined value in the policy", () => {
    expect(createMcpHost({ modules: [appModule], policy: { strictCalls: undefined } }).policy.strictCalls).toBe(true);
    expect(createMcpHost({ modules: [appModule], policy: { strictCalls: false } }).policy.strictCalls).toBe(false);
  });

  it("gives its HTTP handler the stage of the mount, so a listener keeps the face through the drain", () => {
    expect(createMcpHost({ modules: [appModule], faces: { http: {} } }).handleHttp).toHaveProperty("until", "close transports");
    expect(createMcpHost({ modules: [appModule], faces: { sdk: [] } }).handleHttp).not.toHaveProperty("until");
  });

  it("closes the faces that started when another face does not start, and gives the first error", async () => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    const broken = Object.assign(InMemoryTransport.createLinkedPair()[0], {
      start: async () => {
        throw new Error("the port is in use");
      },
    });
    const closed = vi.fn();
    clientSide.onclose = closed;
    const host = createMcpHost({ modules: [appModule], faces: { sdk: [serverSide, broken] } });
    await expect(host.start()).rejects.toThrow("the port is in use");
    expect(closed).toHaveBeenCalledTimes(1);
    expect(host.state()).toMatchObject({ running: false, faces: [{ running: false }, { running: false }] });
  });

  it("writes the error of a stop at the end of stdio to the log", async () => {
    const written = vi.spyOn(log, "error");
    cleanups.push(() => written.mockRestore());
    const stdin = new PassThrough();
    const host = createMcpHost({ modules: [appModule], faces: { stdio: { stdin, stdout: new PassThrough(), redirectConsole: false } } });
    const failure = new Error("the storage did not close");
    vi.spyOn(host.server, "closeStorages").mockRejectedValue(failure);
    await host.start();
    stdin.end();
    await host.closed;
    await vi.waitFor(() => expect(written).toHaveBeenCalledWith(expect.stringContaining("end of its input"), failure));
  });
});

describe("redirectConsoleToStderr", () => {
  it("sends each console method that writes to stdout to stderr", () => {
    const names = ["log", "info", "debug", "dir", "dirxml", "table", "group", "groupCollapsed", "groupEnd", "count", "countReset", "time", "timeLog", "timeEnd"] as const;
    const before = names.map((name) => console[name]);
    cleanups.push(() => names.forEach((name, at) => Object.assign(console, { [name]: before[at] })));
    const lines: string[] = [];
    const stderr = vi.spyOn(process.stderr, "write").mockImplementation((chunk) => lines.push(String(chunk)) > 0);
    const stdout = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    try {
      redirectConsoleToStderr();
      const redirected = console.log;
      redirectConsoleToStderr();
      expect(console.log).toBe(redirected);
      console.log("a %s", "log");
      console.info("an info");
      console.debug("a debug");
      console.dir({ a: "dir" });
      console.dirxml("a dirxml");
      console.table([{ a: "table" }]);
      console.group("a group");
      console.groupEnd();
      console.groupCollapsed("a closed group");
      console.groupEnd();
      console.count("a count");
      console.time("a time");
      console.timeLog("a time");
      console.timeEnd("a time");
      expect(stdout).not.toHaveBeenCalled();
    } finally {
      stderr.mockRestore();
      stdout.mockRestore();
    }
    const text = lines.join("");
    for (const part of ["a log", "an info", "a debug", "dir", "a dirxml", "table", "a group", "a closed group", "a count: 1", "a time: "]) expect(text).toContain(part);
  });
});
