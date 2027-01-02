/**
 * The MCP transport over Streamable HTTP (roadmap R26), with the client of the MCP SDK: the tool
 * list, a tool call, the token, and the refusal of a web page of another origin. The endpoint has
 * no listener (CLI-11): the test mounts it on a server of `node:http`.
 */

import { describe, it, expect, afterEach } from "vitest";
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import * as z from "zod";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ProcedureServer, createProcedure, createRegistry } from "@procedures/client";
import { McpServerTransport } from "./mcp-transport.js";

let cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup().catch(() => {});
  cleanups = [];
});

async function start(token?: string): Promise<string> {
  const registry = createRegistry({
    name: "http",
    procedures: [
      createProcedure()
        .path(["demo", "echo"])
        .input(z.object({ text: z.string() }))
        .output(z.object({ text: z.string() }))
        .meta({ description: "echo", effects: { reads: [], writes: [] } })
        .handler(async (input) => ({ text: input.text }))
        .build(),
    ],
  });
  // The token is the token of the server: its admission checks each HTTP request one time (CLI-2b)
  const server = new ProcedureServer({ registry, autoRegister: true, ...(token ? { token } : {}) });
  const mcp = new McpServerTransport(server, { registry, transport: "http" });
  server.addTransport(mcp);
  await server.start();
  cleanups.push(() => server.stop());
  expect(mcp.getState()).toMatchObject({ transport: "http", url: "/mcp" });
  // The listener of the test: the endpoint answers its path, and the listener answers the rest
  const listener = createServer((req, res) => {
    if (mcp.handleHttp(req, res)) return;
    res.statusCode = 404;
    res.end();
  });
  await new Promise<void>((resolve) => listener.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise<void>((resolve) => {
    listener.close(() => resolve());
    listener.closeAllConnections();
  }));
  return `http://127.0.0.1:${(listener.address() as AddressInfo).port}/mcp`;
}

async function connect(url: string, headers: Record<string, string> = {}): Promise<McpClient> {
  const client = new McpClient({ name: "test", version: "0" });
  // The SDK types do not agree with exactOptionalPropertyTypes
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }) as never);
  cleanups.push(() => client.close());
  return client;
}

describe("MCP over Streamable HTTP (R26)", () => {
  it("lists the tools and calls one", async () => {
    const client = await connect(await start());
    const { tools } = await client.listTools();
    const echo = tools.find((tool) => tool.description === "echo");
    expect(echo).toBeDefined();
    const result = (await client.callTool({ name: echo!.name, arguments: { text: "hi" } })) as { content: Array<{ text: string }> };
    expect(JSON.parse(result.content[0]!.text)).toEqual({ text: "hi" });
  });

  it("refuses a request without the token, and serves one with it", async () => {
    const url = await start("secret-token-0123");
    await expect(connect(url)).rejects.toThrow();
    const client = await connect(url, { Authorization: "Bearer secret-token-0123" });
    expect((await client.listTools()).tools.some((tool) => tool.description === "echo")).toBe(true);
  });

  it("refuses a token of the HTTP options: the face has no token check of its own (CLI-2b)", async () => {
    const registry = createRegistry();
    const server = new ProcedureServer({ registry, autoRegister: true });
    const mcp = new McpServerTransport(server, { registry, transport: "http", httpOptions: { token: "secret-token-0123" } });
    server.addTransport(mcp);
    await expect(server.start()).rejects.toThrow(/checks no token of its own/);
    await server.stop().catch(() => undefined);
  });

  it("gives a request for another path to its listener, also for a path that is not a URL", async () => {
    const { port } = new URL(await start());
    const get = (path: string): Promise<{ status: number | undefined; body: string }> =>
      new Promise((resolve, reject) => {
        const sent = request({ host: "127.0.0.1", port, path, agent: false }, (res) => {
          let body = "";
          res.setEncoding("utf8").on("data", (text: string) => (body += text)).on("end", () => resolve({ status: res.statusCode, body }));
        });
        sent.on("error", reject).end();
      });
    // Before, the parser of the URL threw in the listener: one request without a token ended the process
    for (const path of ["//", "//x/mcp", "///", "http://", "http://[/mcp", "/mcp/", "/mcp//"]) expect(await get(path), path).toEqual({ status: 404, body: "" });
    // The endpoint answers its own path, also with a query and in the absolute form of a proxy
    for (const path of ["/mcp", "/mcp?x=//", "http://127.0.0.1/mcp"]) expect((await get(path)).body, path).toContain("SESSION_NOT_FOUND");
  });

  it("refuses a web page of another origin", async () => {
    const url = await start();
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", origin: "https://evil.example" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(response.status).toBe(403);
    // The core gives FORBIDDEN of wire v1 (CLI-4): before, the code was FORBIDDEN_ORIGIN
    expect(((await response.json()) as { error: { data: unknown } }).error.data).toEqual({ code: "FORBIDDEN", reason: "origin-not-allowed" });
  });
});
