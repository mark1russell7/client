/**
 * The faces of the procedures: one call of `stack.setup.setupScript` over HTTP, as an MCP tool and
 * as a CLI command. Each face gives the script of the home, byte for byte. A script has quotes, line
 * breaks and backslashes, so a face that changes one character breaks the setup of a host.
 */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import * as home from "@mark1russell7/stack-setup";
import { SAMPLE_STACK } from "@mark1russell7/system-stack";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createProcedureCli } from "@procedures/cli-kit";
import { Client, createRegistry, ProcedureServer } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { HttpServerTransport } from "@procedures/client/node";
import { createMcpHost } from "@procedures/mcp-server";
import express from "express";
import { afterEach, describe, expect, it } from "vitest";
import { stackSetupModule } from "./module.js";

const INPUT = { layer: home.SAMPLE_SETUP, stack: SAMPLE_STACK, host: "cloud-host" };
const EXPECTED = home.setupScript(INPUT.layer, INPUT.stack, INPUT.host);

const cleanups: (() => Promise<unknown>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe("the faces of stack.setup.setupScript", () => {
  it("gives the script over HTTP", async () => {
    const app = express();
    const http = createServer(app);
    const server = new ProcedureServer({ registry: createRegistry(stackSetupModule) });
    server.registerFromRegistry();
    server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
    await server.start();
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    cleanups.push(async () => {
      await server.stop();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    });
    const { port } = http.address() as AddressInfo;
    const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(port)}/api` }));
    expect(EXPECTED.ok).toBe(true);
    expect(await client.call({ service: "stack.setup", operation: "setupScript" }, INPUT)).toEqual(EXPECTED);
  });

  it("gives the script as an MCP tool", async () => {
    const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
    const host = createMcpHost({ modules: [stackSetupModule], faces: { sdk: serverSide } });
    await host.start();
    const mcp = new McpClient({ name: "stack-setup-test", version: "0" });
    await mcp.connect(clientSide);
    cleanups.push(async () => {
      await mcp.close();
      await host.stop();
    });
    const result = await mcp.callTool({ name: "stack.setup.setupScript", arguments: INPUT });
    expect(result.isError ?? false).toBe(false);
    expect(result.structuredContent ?? JSON.parse((result.content as { text: string }[])[0]!.text)).toEqual(EXPECTED);
  });

  it("gives the script as a CLI command, with its input from a file", async () => {
    const out: string[] = [];
    const print = {
      info: (text: string) => out.push(text),
      success: (text: string) => out.push(text),
      warning: () => undefined,
      error: () => undefined,
      table: () => undefined,
      spin: (text: string) => ({ stop: () => undefined, succeed: () => undefined, fail: () => undefined, text }),
    };
    const program = createProcedureCli({
      name: "setup",
      version: "0",
      procedures: [...stackSetupModule.procedures],
      print,
      terminal: { stdinIsTTY: false, stdoutIsTTY: false, env: {} },
      readFile: () => JSON.stringify(INPUT),
    });
    expect(await program.run(["stack", "setup", "setupScript", "--data", "@input.json", "--json"])).toBe(0);
    expect(JSON.parse(out.join("\n"))).toEqual(EXPECTED);
  });
});
