/**
 * The result of a stream: the last items, the line that tells how many are missing, and the limits
 * of the items, the time and the bytes.
 */

import { describe, expect, it } from "vitest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ProcedureRegistry, ProcedureServer, defineProcedure, outputSchema } from "@procedures/client";
import type { McpServerTransportOptions } from "../types.js";
import { McpServerTransport } from "./mcp-transport.js";
import { createStreamBlocks } from "./stream-blocks.js";
import { cleanupAfterEach } from "../../test/support.js";

const cleanups = cleanupAfterEach();

type Result = { content: Array<{ text: string }>; isError?: boolean };

/** A client of one streaming tool, `test.stream`. */
async function start(stream: () => AsyncIterable<unknown>, unbounded: boolean, streamLimits?: McpServerTransportOptions["streamLimits"]) {
  const registry = new ProcedureRegistry();
  registry.register(
    defineProcedure({
      path: ["test", "stream"],
      input: outputSchema<Record<string, unknown>>(),
      output: outputSchema<unknown>(),
      metadata: { description: "a stream", stream: { unbounded } },
      handler: async function* () {
        yield* stream();
      },
    }),
  );
  const server = new ProcedureServer({ registry, autoRegister: true });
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

/** A stream of `count` numbers from 1, and then `end`. */
async function* numbers(count: number, end?: () => unknown): AsyncGenerator<number> {
  for (let item = 1; item <= count; item++) yield item;
  await end?.();
}

const texts = (result: Result): string[] => result.content.map((block) => block.text);

describe("the result of a stream", () => {
  it("gives the last 100 items of a long stream, and says how many are missing", async () => {
    const client = await start(() => numbers(101), false);
    const shown = texts((await client.callTool({ name: "test.stream", arguments: {} })) as Result);
    expect(shown).toHaveLength(101);
    expect(shown[0]).toBe("(101 items: the first 1 are not shown)");
    expect([shown[1], shown[100]]).toEqual(["2", "101"]);
  });

  it("says it also when a long stream ends with an error", async () => {
    const client = await start(
      () =>
        numbers(101, () => {
          throw new Error("the source failed");
        }),
      false,
    );
    const result = (await client.callTool({ name: "test.stream", arguments: {} })) as Result;
    expect(result.isError).toBe(true);
    const shown = texts(result);
    expect(shown).toHaveLength(102);
    expect(shown[0]).toBe("(101 items: the first 1 are not shown)");
    expect(shown[101]).toContain("the source failed");
  });

  it("stops at the item limit at once, without a wait for one more item", async () => {
    // The source gives three items and then never the next one
    const client = await start(() => numbers(3, () => new Promise(() => undefined)), true, { items: 3 });
    const result = (await client.callTool({ name: "test.stream", arguments: {} }, undefined, { timeout: 3_000 })) as Result;
    expect(texts(result).slice(0, 3)).toEqual(["1", "2", "3"]);
    expect(texts(result)[3]).toContain("stopped it after 3 items");
  });

  it("gives each item that the host permits, also above 100", async () => {
    const client = await start(() => numbers(1_000), true, { items: 250 });
    const shown = texts((await client.callTool({ name: "test.stream", arguments: {} })) as Result);
    expect(shown).toHaveLength(251);
    expect([shown[0], shown[249]]).toEqual(["1", "250"]);
  });

  it("cuts the oldest items above the limit of the bytes", async () => {
    const client = await start(() => numbers(5), false, { bytes: 3 });
    expect(texts((await client.callTool({ name: "test.stream", arguments: {} })) as Result)).toEqual(["(5 items: the first 2 are not shown)", "3", "4", "5"]);
  });

  it("cuts the message of a progress between two characters", async () => {
    // The cut at 1000 is between the two halves of a surrogate pair
    const client = await start(async function* () {
      yield `a${"\u{1F600}".repeat(600)}`;
    }, false);
    const messages: string[] = [];
    await client.callTool({ name: "test.stream", arguments: {} }, undefined, { onprogress: (update) => void messages.push(update.message ?? "") });
    expect(messages).toHaveLength(1);
    expect(messages[0]!.length).toBeLessThanOrEqual(1_000);
    expect(messages[0]!.isWellFormed()).toBe(true);
  });

  it.each([{ items: Number.NaN }, { items: 0 }, { items: 1.5 }, { bytes: Number.NaN }, { bytes: 0 }, { time: { value: Number.NaN, unit: "ms" } as never }])("refuses the limits %o", (streamLimits) => {
    const registry = new ProcedureRegistry();
    const server = new ProcedureServer({ registry });
    expect(() => new McpServerTransport(server, { registry, streamLimits })).toThrow();
  });
});

describe("createStreamBlocks", () => {
  it("shows the last items in their limits, for each number of items and each limit", () => {
    const sizes = [0, 1, 2, 3, 5, 8];
    for (let items = 0; items <= 12; items++) {
      for (let maxBlocks = 1; maxBlocks <= 5; maxBlocks++) {
        for (const maxBytes of [1, 4, 9, 30, Infinity]) {
          const blocks = createStreamBlocks(maxBlocks, maxBytes);
          const all = Array.from({ length: items }, (_, index) => "é".repeat(sizes[index % sizes.length]!));
          for (const text of all) blocks.add(text);
          const given = blocks.result("end").map((block) => block.text);
          expect(given.pop()).toBe("end");
          const lead = given[0]?.startsWith("(") ? given.shift() : undefined;
          // The shown items are the end of the stream, and the line counts the others
          expect(given).toEqual(all.slice(items - given.length));
          expect(lead).toBe(given.length === items ? undefined : `(${items} items: the first ${items - given.length} are not shown)`);
          expect(given.length).toBeLessThanOrEqual(maxBlocks);
          const bytes = Buffer.byteLength(given.join(""));
          if (given.length > 1) expect(bytes).toBeLessThanOrEqual(maxBytes);
          // No item is missing without a reason: with one more, a limit is exceeded
          if (given.length < items && given.length < maxBlocks) expect(bytes + Buffer.byteLength(all[items - given.length - 1]!)).toBeGreaterThan(maxBytes);
        }
      }
    }
  });
});
