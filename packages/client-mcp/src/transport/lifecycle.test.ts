/**
 * The life of an MCP transport: two starts or stops at one time, a start after a stop, the end of
 * the input, the leave of a client, and the tool list that follows the registry.
 */

import { PassThrough } from "node:stream";
import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema, type CreateTaskResult } from "@modelcontextprotocol/sdk/types.js";
import { ProcedureRegistry, ProcedureServer, createProcedure, handleScopeOf, type ProcedureContext } from "@procedures/client";
import { log } from "../log.js";
import type { McpServerTransportOptions } from "../types.js";
import { McpServerTransport } from "./mcp-transport.js";
import { cleanupAfterEach, until } from "../../test/support.js";

const cleanups = cleanupAfterEach();

const NONE = { reads: [], writes: [] };

function tool(name: string, handler: (input: unknown, ctx: ProcedureContext) => unknown, meta: Record<string, unknown> = {}) {
  return createProcedure()
    .path(["test", name])
    .input(z.object({}).passthrough())
    .output(z.any())
    .meta({ description: name, effects: NONE, ...meta } as never)
    .handler((async (input: unknown, ctx: ProcedureContext) => handler(input, ctx)) as never)
    .build();
}

function registryOf(...tools: ReturnType<typeof tool>[]): ProcedureRegistry {
  const registry = new ProcedureRegistry();
  for (const one of tools) registry.register(one);
  return registry;
}

function transportOf(registry: ProcedureRegistry, options: McpServerTransportOptions = {}): { transport: McpServerTransport; connect: () => Promise<McpClient> } {
  const server = new ProcedureServer({ registry, autoRegister: true });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const transport = new McpServerTransport(server, { registry, sdkTransport: serverSide, ...options });
  cleanups.push(() => transport.stop());
  return {
    transport,
    connect: async () => {
      const client = new McpClient({ name: "test", version: "0" }, { capabilities: { tasks: {} } });
      await client.connect(clientSide);
      cleanups.push(() => client.close());
      return client;
    },
  };
}

/** The number of the listeners that a registry has from now on. */
function listenersOf(registry: ProcedureRegistry): () => number {
  const on = vi.spyOn(registry, "on");
  const off = vi.spyOn(registry, "off");
  return () => on.mock.calls.length - off.mock.calls.length;
}

describe("the start and the stop", () => {
  it("joins two starts at one time: one set of listeners, which the stop removes", async () => {
    const registry = registryOf();
    const listeners = listenersOf(registry);
    const { transport } = transportOf(registry);
    await Promise.all([transport.start(), transport.start()]);
    expect(listeners()).toBe(2);
    await transport.stop();
    expect(listeners()).toBe(0);
  });

  it("joins two stops at one time: each waits for the end, and the stop runs one time", async () => {
    const { transport } = transportOf(registryOf());
    await transport.start();
    const first = transport.stop();
    expect(transport.stop()).toBe(first);
    await first;
    expect(transport.isRunning()).toBe(false);
  });

  it("stops a transport whose start is in progress", async () => {
    const registry = registryOf();
    const listeners = listenersOf(registry);
    const { transport } = transportOf(registry);
    const started = transport.start();
    await transport.stop();
    await started;
    expect(transport.isRunning()).toBe(false);
    expect(listeners()).toBe(0);
  });

  it("takes tasks again after a stop and a start", async () => {
    const registry = registryOf(tool("work", () => "done", { taskSupport: "optional" }));
    const { transport } = transportOf(registry, { transport: "http", sdkTransport: undefined, tasks: {} } as never);
    const request = { method: "tools/call", params: { name: "test.work" } };
    await transport.start();
    await transport.getTaskStore()!.createTask({}, 1, request);
    await transport.stop();
    await expect(transport.getTaskStore()!.createTask({}, 1, request)).rejects.toThrow("is stopping");
    await transport.start();
    await expect(transport.getTaskStore()!.createTask({}, 1, request)).resolves.toMatchObject({ status: "working" });
  });

  it("keeps the default of an option with the value undefined", async () => {
    const registry = registryOf();
    const transport = new McpServerTransport(new ProcedureServer({ registry }), { registry, transport: undefined, serverInfo: undefined } as never);
    expect(transport.getState().transport).toBe("stdio");
  });
});

describe("the end of the input of stdio", () => {
  const stdio = async (): Promise<{ stdin: PassThrough; ends: () => number }> => {
    const stdin = new PassThrough();
    let ends = 0;
    const registry = registryOf();
    const transport = new McpServerTransport(new ProcedureServer({ registry }), { registry, stdio: { stdin, stdout: new PassThrough(), onEnd: () => void ends++ } });
    await transport.start();
    cleanups.push(() => transport.stop());
    return { stdin, ends: () => ends };
  };

  it("sees an input that closes without an end", async () => {
    const { stdin, ends } = await stdio();
    stdin.destroy();
    await until(() => ends() > 0);
    expect(ends()).toBe(1);
  });

  it("calls onEnd one time for an input that ends and then closes", async () => {
    const { stdin, ends } = await stdio();
    const closed = new Promise((resolve) => stdin.once("close", resolve));
    stdin.end();
    await closed;
    await until(() => ends() > 0);
    expect(ends()).toBe(1);
  });
});

describe("the objects and the tasks of the local face", () => {
  const parts = () => {
    const seen = { closed: 0, aborted: false };
    const open = tool("open", (_input, ctx) => handleScopeOf(ctx).open("test.Object", {}, { label: "one", close: () => void seen.closed++ }));
    const work = tool(
      "work",
      (_input, ctx) =>
        new Promise((resolve) => {
          ctx.signal!.addEventListener("abort", () => {
            seen.aborted = true;
            resolve("stopped");
          });
        }),
      { taskSupport: "optional" },
    );
    return { seen, registry: registryOf(open, work) };
  };

  it("closes the objects at the stop, and the stop waits for it", async () => {
    const { seen, registry } = parts();
    const { transport, connect } = transportOf(registry);
    await transport.start();
    await (await connect()).callTool({ name: "test.open", arguments: {} });
    await transport.stop();
    expect(seen.closed).toBe(1);
  });

  it("closes the objects and cancels the tasks when the client leaves and the host runs on", async () => {
    const { seen, registry } = parts();
    const { transport, connect } = transportOf(registry, { tasks: {} });
    await transport.start();
    const client = await connect();
    await client.callTool({ name: "test.open", arguments: {} });
    const { task } = (await client.request({ method: "tools/call", params: { name: "test.work", arguments: {}, task: {} } }, z.any() as never)) as CreateTaskResult;
    expect(task.status).toBe("working");
    await client.close();
    await until(() => seen.closed === 1 && seen.aborted);
    expect(transport.isRunning()).toBe(true);
    await until(() => transport.getTaskStore()!.running().length === 0);
  });
});

describe("the tool list", () => {
  it("makes the list one time for a burst of registrations", async () => {
    const registry = registryOf();
    const { transport } = transportOf(registry);
    await transport.start();
    const reads = vi.spyOn(registry, "getAll");
    for (let index = 0; index < 50; index++) registry.register(tool(`t${index}`, () => index));
    expect(reads).not.toHaveBeenCalled();
    expect(transport.getTools()).toHaveLength(50);
    expect(transport.getState().toolCount).toBe(50);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(reads).toHaveBeenCalledTimes(1);
  });

  it("reports a collision of names one time, not at each registration", async () => {
    const registry = registryOf(tool("a", () => 1), tool("b", () => 2));
    const lines: string[] = [];
    const logger = { log: (level: string, message: string) => void (level === "error" && lines.push(message)) };
    const { transport } = transportOf(registry, { toolName: (path) => (path[1]!.length === 1 ? "same" : path.join(".")), logger: logger as never });
    await transport.start();
    registry.register(tool("other", () => 3));
    expect(transport.getTools().map((one) => one.name)).toEqual(["test.other"]);
    registry.register(tool("more", () => 4));
    expect(transport.getTools()).toHaveLength(2);
    expect(lines).toHaveLength(1);
  });

  it("tells no server without a connection in the HTTP mode, and writes no warning", async () => {
    const warn = vi.spyOn(log, "warn");
    cleanups.push(() => warn.mockRestore());
    const registry = registryOf();
    const lines: string[] = [];
    const { transport } = transportOf(registry, { transport: "http", sdkTransport: undefined, debug: true, logger: { log: (_level: string, message: string) => void lines.push(message) } } as never);
    await transport.start();
    registry.register(tool("late", () => 1));
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(warn).not.toHaveBeenCalled();
    expect(lines.filter((line) => line.includes("list_changed failed"))).toEqual([]);
  });
});

describe("the result of a call", () => {
  const call = async (handler: (input: unknown, ctx: ProcedureContext) => unknown, options: McpServerTransportOptions = {}, output: z.ZodType = z.any()) => {
    const registry = new ProcedureRegistry();
    registry.register({ ...tool("value", handler), output } as never);
    const { transport, connect } = transportOf(registry, options);
    await transport.start();
    const client = await connect();
    await client.listTools();
    return CallToolResultSchema.parse(await client.callTool({ name: "test.value", arguments: {} }));
  };

  it("writes a large integer as its decimal text", async () => {
    const result = await call(() => ({ id: 2n ** 70n, list: [1n] }));
    expect(result.isError).toBeFalsy();
    expect(JSON.parse((result.content[0] as { text: string }).text)).toEqual({ id: "1180591620717411303424", list: ["1"] });
  });

  it("says that the work is done when the result has no JSON form", async () => {
    const error = vi.spyOn(log, "error");
    cleanups.push(() => error.mockRestore());
    const result = await call(() => {
      const ring: Record<string, unknown> = {};
      ring["self"] = ring;
      return ring;
    });
    expect(result.isError).toBe(true);
    expect((result.content[0] as { text: string }).text).toContain("The tool did its work");
    expect(result._meta).toMatchObject({ retryable: false });
    expect(error).toHaveBeenCalledWith("The result of a tool has no JSON form", expect.any(TypeError), { "mcp.tool.name": "test.value" });
  });

  it("keeps the structured content of the default when the content hook gives none", async () => {
    // The client of the SDK refuses the result of a tool with an output schema without it
    const result = await call(() => ({ count: 2 }), { content: () => ({ content: [{ type: "text", text: "two" }] }) }, z.object({ count: z.number() }));
    expect(result.content).toEqual([{ type: "text", text: "two" }]);
    expect(result.structuredContent).toEqual({ count: 2 });
  });

  it("gives the procedure the id of the MCP request", async () => {
    const ids: unknown[] = [];
    const registry = registryOf(tool("id", (_input, ctx) => void ids.push(ctx.metadata["mcpRequestId"])));
    const { transport, connect } = transportOf(registry);
    await transport.start();
    const client = await connect();
    await client.callTool({ name: "test.id", arguments: {} });
    await client.callTool({ name: "test.id", arguments: {} });
    // The SDK client counts its requests: initialize has the id 0
    expect(ids).toEqual(["1", "2"]);
  });
});
