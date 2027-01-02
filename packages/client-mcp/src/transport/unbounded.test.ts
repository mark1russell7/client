/**
 * A stream that can run without an end on MCP (roadmap R15): the tool stops it at the stream
 * limits and gives the items that it has. Before, the call ended only at the time limit of the
 * tool call (10 minutes).
 */

import { describe, it, expect, afterEach } from "vitest";
import * as z from "zod";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ProcedureRegistry, ProcedureServer, createProcedure, defineProcedure, metricsInterceptor, outputSchema, ms, type Interceptor } from "@procedures/client";
import { McpServerTransport } from "./mcp-transport.js";
import { readStream } from "./stream-read.js";

let cleanups: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const cleanup of cleanups.reverse()) await cleanup().catch(() => {});
  cleanups = [];
});

/** A stream without an end: one tick each 5 ms. `stopped` is true when its reader stopped it. */
function ticker(unbounded: boolean, state: { stopped: boolean }) {
  return defineProcedure({
    path: ["test", unbounded ? "ticks" : "finite"],
    input: outputSchema<Record<string, unknown>>(),
    output: outputSchema<number>(),
    metadata: { description: unbounded ? "ticks" : "finite", stream: { unbounded } },
    handler: async function* () {
      try {
        for (let tick = 1; unbounded || tick <= 3; tick++) {
          await new Promise((resolve) => setTimeout(resolve, 5));
          yield tick;
        }
      } finally {
        state.stopped = true;
      }
    },
  });
}

async function start(registry: ProcedureRegistry, streamLimits: { items?: number; time?: ReturnType<typeof ms> }, interceptors: Interceptor[] = []) {
  const server = new ProcedureServer({ registry, autoRegister: true, interceptors });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  server.addTransport(new McpServerTransport(server, { registry, sdkTransport: serverSide, streamLimits }));
  await server.start();
  const client = new McpClient({ name: "test", version: "0" });
  await client.connect(clientSide);
  cleanups.push(async () => {
    await client.close();
    await server.stop();
  });
  return client;
}

type ToolResult = { content: Array<{ text: string }>; isError?: boolean };

describe("an unbounded stream on MCP (R15)", () => {
  it("stops at the item limit and says why", async () => {
    const state = { stopped: false };
    const registry = new ProcedureRegistry();
    registry.register(ticker(true, state));
    const client = await start(registry, { items: 3 });
    const { tools } = await client.listTools();
    const result = (await client.callTool({ name: tools[0]!.name, arguments: {} })) as ToolResult;
    expect(result.content.slice(0, 3).map((block) => block.text)).toEqual(["1", "2", "3"]);
    expect(result.content[3]!.text).toContain("stopped it after 3 items");
    expect(state.stopped).toBe(true);
  });

  it("stops at the time limit", async () => {
    const registry = new ProcedureRegistry();
    registry.register(ticker(true, { stopped: false }));
    const client = await start(registry, { items: 10_000, time: ms(60) });
    const { tools } = await client.listTools();
    const result = (await client.callTool({ name: tools[0]!.name, arguments: {} })) as ToolResult;
    expect(result.content[result.content.length - 1]!.text).toContain("stopped it after");
  });

  it("reads a finite stream to its end", async () => {
    const registry = new ProcedureRegistry();
    registry.register(ticker(false, { stopped: false }));
    const client = await start(registry, { items: 2 });
    const { tools } = await client.listTools();
    const result = (await client.callTool({ name: tools[0]!.name, arguments: {} })) as ToolResult;
    expect(result.content.map((block) => block.text)).toEqual(["1", "2", "3"]);
  });
});

/** A stream that gives some lines and is then silent until its signal aborts. */
function silent(lines: number, state: { aborted: boolean }) {
  return createProcedure()
    .path(["test", "silent"])
    .input(z.object({}))
    .output(z.object({ line: z.number() }))
    .meta({ description: "silent", stream: { unbounded: true }, effects: { reads: [], writes: [] } })
    .handler((async function* (_input: unknown, context: { signal?: AbortSignal }) {
      for (let line = 1; line <= lines; line++) yield { line };
      await new Promise<void>((resolve) => context.signal?.addEventListener("abort", () => resolve(), { once: true }));
      state.aborted = true;
    }) as never)
    .build();
}

describe("a stream of objects and a silent stream on MCP", () => {
  for (const lines of [0, 2]) {
    it(`stops at the time limit after ${lines} items, gives them, and aborts the procedure`, async () => {
      const state = { aborted: false };
      const registry = new ProcedureRegistry();
      registry.register(silent(lines, state));
      const client = await start(registry, { time: ms(60) });
      const { tools } = await client.listTools();
      const result = (await client.callTool({ name: tools[0]!.name, arguments: {} }, undefined, { timeout: 3_000 })) as ToolResult;
      const texts = result.content.map((block) => block.text);
      expect(texts.slice(0, lines).map((text) => JSON.parse(text) as unknown)).toEqual([{ line: 1 }, { line: 2 }].slice(0, lines));
      expect(texts[lines]).toContain("stopped it after");
      expect(result.isError).not.toBe(true);
      await expect.poll(() => state.aborted).toBe(true);
    });
  }

  it("counts a stream that stopped at the time limit as a call with no error", async () => {
    const registry = new ProcedureRegistry();
    registry.register(silent(1, { aborted: false }));
    const metrics = metricsInterceptor();
    const client = await start(registry, { time: ms(60) }, [metrics.interceptor]);
    const { tools } = await client.listTools();
    await client.callTool({ name: tools[0]!.name, arguments: {} }, undefined, { timeout: 3_000 });
    await expect.poll(() => metrics.snapshot()["test.silent"]).toMatchObject({ calls: 1, errors: 0 });
  });

  it("gives the items and the cause for a stream that the procedure does not declare", async () => {
    const registry = new ProcedureRegistry();
    registry.register(
      createProcedure()
        .path(["test", "hidden"])
        .input(z.object({}))
        .output(z.object({ line: z.number() }))
        .meta({ description: "hidden", effects: { reads: [], writes: [] } })
        // A plain function: nothing tells before the call that its result is a stream
        .handler((() =>
          (async function* () {
            yield { line: 1 };
          })()) as never)
        .build()
    );
    const client = await start(registry, {});
    const { tools } = await client.listTools();
    expect(tools[0]).toHaveProperty("outputSchema");
    const result = (await client.callTool({ name: tools[0]!.name, arguments: {} })) as ToolResult;
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]!.text)).toEqual({ line: 1 });
    expect(result.content[1]!.text).toContain("does not declare one");
  });

  it("has no output schema, so a client takes a stream of objects", async () => {
    const registry = new ProcedureRegistry();
    registry.register(
      createProcedure()
        .path(["test", "objects"])
        .input(z.object({}))
        .output(z.object({ line: z.number() }))
        .meta({ description: "objects", streaming: true, effects: { reads: [], writes: [] } } as never)
        .handler((async function* () {
          yield { line: 1 };
        }) as never)
        .build()
    );
    const client = await start(registry, {});
    // The client checks each result against the schemas of this list
    const { tools } = await client.listTools();
    expect(tools[0]).not.toHaveProperty("outputSchema");
    const result = (await client.callTool({ name: tools[0]!.name, arguments: {} })) as ToolResult;
    expect(JSON.parse(result.content[0]!.text)).toEqual({ line: 1 });
  });
});

describe("readStream", () => {
  async function* numbers(count: number, state: { ended: boolean }) {
    try {
      for (let n = 1; n <= count; n++) yield n;
    } finally {
      state.ended = true;
    }
  }

  it("does not stop a stream with exactly as many items as the limit", async () => {
    const items: unknown[] = [];
    const limits = { items: 3, timeMs: 5_000 };
    expect(await readStream(numbers(3, { ended: false }), limits, (item) => void items.push(item))).toBeUndefined();
    expect(items).toEqual([1, 2, 3]);
  });

  it("ends the iterator when the reader of an item throws", async () => {
    const state = { ended: false };
    const fault = new Error("no room");
    await expect(
      readStream(numbers(3, state), undefined, () => {
        throw fault;
      })
    ).rejects.toBe(fault);
    expect(state.ended).toBe(true);
  });

  it("does not wait for an iterator that does not end at its item limit", async () => {
    const stuck: AsyncIterable<number> = {
      [Symbol.asyncIterator]: () => ({ next: async () => ({ done: false, value: 1 }), return: () => new Promise(() => undefined) }),
    };
    let aborts = 0;
    expect(await readStream(stuck, { items: 1, timeMs: 50 }, () => undefined, () => void aborts++)).toBe("items");
    expect(aborts).toBe(1);
  });

  it("does not abort the work of a stream that ends at its item limit", async () => {
    let aborts = 0;
    expect(await readStream(numbers(5, { ended: false }), { items: 1, timeMs: 5_000 }, () => undefined, () => void aborts++)).toBe("items");
    expect(aborts).toBe(0);
  });

  it("stops at the time limit while the reader of an item waits", async () => {
    const state = { ended: false };
    let aborts = 0;
    const stop = await readStream(numbers(3, state), { items: 3, timeMs: 50 }, () => new Promise<void>(() => undefined), () => void aborts++);
    expect(stop).toBe("time");
    expect(aborts).toBe(1);
    expect(state.ended).toBe(true);
  });

  it("stops at the time limit for a stream that never pauses", async () => {
    const state = { ended: false };
    let items = 0;
    // The count ends the test when the time limit does not hold
    expect(await readStream(numbers(3_000_000, state), { items: 10_000_000, timeMs: 20 }, () => void items++)).toBe("time");
    expect(items).toBeGreaterThan(0);
    await expect.poll(() => state.ended).toBe(true);
  });

  it("takes a time limit that is longer than the longest timer", async () => {
    const items: unknown[] = [];
    const slow = (async function* () {
      await new Promise((resolve) => setTimeout(resolve, 20));
      yield 1;
    })();
    expect(await readStream(slow, { items: 3, timeMs: 2 ** 40 }, (item) => void items.push(item))).toBeUndefined();
    expect(items).toEqual([1]);
  });
});
