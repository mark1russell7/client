/**
 * The MCP transport over the SDK's in-memory transport: a 3-segment tool answers (deep dive
 * architecture review 3.3), and a change of the registry sends notifications/tools/list_changed
 * (deep dive roadmap 0.4).
 */

import { describe, it, expect, afterEach } from "vitest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ToolListChangedNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import * as z from "zod";
import { ProcedureRegistry, ProcedureServer, defineProcedure, outputSchema, type Effects } from "@procedures/client";
import type { McpServerTransportOptions } from "../types.js";
import { McpServerTransport } from "./mcp-transport.js";

function echo(path: string[], tag: string) {
  return defineProcedure({
    path,
    input: outputSchema<Record<string, unknown>>(),
    output: outputSchema<unknown>(),
    metadata: { description: `echo ${tag}` },
    handler: (input: unknown) => ({ tag, input }),
  });
}

let cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup().catch(() => {});
  cleanups = [];
});

/** The parts of a tool that a client keeps, next to its name and its description. */
interface ToolParts {
  input?: z.ZodTypeAny;
  output?: z.ZodTypeAny;
  metadata?: { title?: string; effects?: Effects; taskSupport?: "optional" | "required" };
}

/** This function gives the procedure `notes.save` with other parts and always the same description. */
function save({ input = z.object({ a: z.string() }), output = z.object({ id: z.string() }), metadata = {} }: ToolParts = {}) {
  return defineProcedure({
    path: ["notes", "save"],
    input,
    output,
    metadata: { description: "Save a note", effects: { reads: [], writes: [] }, ...metadata },
    handler: () => ({ id: "1" }),
  });
}

async function start(registry: ProcedureRegistry, options: McpServerTransportOptions = {}): Promise<{ client: McpClient; changes: () => number }> {
  const server = new ProcedureServer({ registry, autoRegister: true });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const transport = new McpServerTransport(server, { registry, sdkTransport: serverSide, ...options });
  server.addTransport(transport);
  await server.start();
  const client = new McpClient({ name: "test", version: "0" });
  let changes = 0;
  client.setNotificationHandler(ToolListChangedNotificationSchema, async () => {
    changes++;
  });
  await client.connect(clientSide);
  cleanups.push(async () => {
    await client.close();
    await server.stop();
  });
  return { client, changes: () => changes };
}

async function waitFor(check: () => boolean, ms = 2000): Promise<void> {
  const until = Date.now() + ms;
  while (!check()) {
    if (Date.now() > until) throw new Error("timed out");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("McpServerTransport", () => {
  it("calls a tool of a 3-segment procedure", async () => {
    const registry = new ProcedureRegistry();
    registry.register(echo(["conf", "nested", "echo"], "v1"));
    const { client } = await start(registry);
    const { tools } = await client.listTools();
    const name = tools.find((tool) => tool.description === "echo v1")?.name;
    expect(name).toBeDefined();
    const result = (await client.callTool({ name: name!, arguments: { n: 1 } })) as { content: Array<{ text: string }>; isError?: boolean };
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0]!.text)).toEqual({ tag: "v1", input: { n: 1 } });
  });

  it("sends list_changed once for a burst of registrations, and lists the new tools", async () => {
    const registry = new ProcedureRegistry();
    registry.register(echo(["conf", "first"], "first"));
    const { client, changes } = await start(registry);
    expect((await client.listTools()).tools).toHaveLength(1);

    registry.register(echo(["conf", "second"], "second"));
    registry.register(echo(["conf", "third"], "third"));
    await waitFor(() => changes() === 1);
    expect((await client.listTools()).tools).toHaveLength(3);

    registry.unregister(["conf", "second"]);
    await waitFor(() => changes() === 2);
    expect((await client.listTools()).tools).toHaveLength(2);
  });

  it("serves a tool that was registered after the start", async () => {
    const registry = new ProcedureRegistry();
    const { client, changes } = await start(registry);
    registry.register(echo(["conf", "late"], "late"));
    await waitFor(() => changes() === 1);
    const name = (await client.listTools()).tools[0]!.name;
    const result = (await client.callTool({ name, arguments: {} })) as { content: Array<{ text: string }>; isError?: boolean };
    expect(result.isError).toBeFalsy();
    expect(JSON.parse(result.content[0]!.text)).toEqual({ tag: "late", input: {} });
  });

  it.each<[part: string, parts: ToolParts, listed: Record<string, unknown>]>([
    ["input schema", { input: z.object({ b: z.string() }) }, { inputSchema: { required: ["b"] } }],
    ["output schema", { output: z.object({ key: z.string() }) }, { outputSchema: { required: ["key"] } }],
    ["hints", { metadata: { effects: { reads: [], writes: ["fs"] } } }, { annotations: { readOnlyHint: false } }],
    ["title", { metadata: { title: "Keep a note" } }, { title: "Keep a note" }],
    ["task support", { metadata: { taskSupport: "optional" } }, { execution: { taskSupport: "optional" } }],
  ])("sends list_changed when only the %s of a tool changes", async (_part, parts, listed) => {
    const registry = new ProcedureRegistry();
    registry.register(save());
    const { client, changes } = await start(registry, { tasks: {} });
    expect((await client.listTools()).tools[0]).not.toMatchObject(listed);

    registry.register(save(parts), { override: true });
    await waitFor(() => changes() === 1);
    expect((await client.listTools()).tools[0]).toMatchObject(listed);
  });

  it("sends no list_changed when the list stays the same", async () => {
    const registry = new ProcedureRegistry();
    registry.register(save());
    const { client, changes } = await start(registry);
    // The same tool again, a tool that comes and goes, and a part that the list does not give:
    // this transport has no task store, so the list has no task support
    registry.register(save(), { override: true });
    registry.register(echo(["conf", "short"], "short"));
    registry.unregister(["conf", "short"]);
    registry.register(save({ metadata: { taskSupport: "optional" } }), { override: true });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(changes()).toBe(0);
    expect((await client.listTools()).tools).toHaveLength(1);
  });
});
