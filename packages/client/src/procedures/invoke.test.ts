/**
 * invokeProcedure() and streaming through the in-process hosts (ARCHITECTURE-PROPOSALS P1, P3).
 *
 * Regressions: BUGS-2026-07 H9 (a generator handler was never detected: `await handler()` gave
 * the generator object as the output) and H8 (the `out` config of a route leaf did nothing).
 */

import { getEventListeners } from "node:events";
import { describe, it, expect } from "vitest";
import * as z from "zod";
import { Client } from "../client/client.js";
import type { ClientOptions } from "../client/types.js";
import { LocalTransport } from "../adapters/local/client/index.js";
import { ProcedureRegistry } from "./registry.js";
import { defineProcedure } from "./define.js";
import { outputSchema } from "./core/schemas.js";
import { coreProcedures } from "./core/index.js";
import { InvocationError, invokeProcedure, invokePath, outputItems, outputValue } from "./invoke.js";
import type { ProcedureContext } from "./types.js";
import { createRefScope, scopeOf, withScope } from "./ref.js";
import { metricsInterceptor } from "./interceptors.js";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Fixture {
  registry: ProcedureRegistry;
  closed: string[];
}

function makeRegistry(): Fixture {
  const closed: string[] = [];
  const registry = new ProcedureRegistry();
  for (const procedure of coreProcedures) registry.register(procedure);
  registry.register(
    defineProcedure({
      path: ["test", "count"],
      input: z.object({ to: z.number() }),
      output: outputSchema<number>(),
      handler: async function* (input: { to: number }) {
        try {
          for (let n = 1; n <= input.to; n++) {
            await sleep(1);
            yield n;
          }
        } finally {
          closed.push("count");
        }
      },
    }),
  );
  registry.register(
    defineProcedure({
      path: ["test", "forever"],
      input: outputSchema<Record<string, never>>(),
      output: outputSchema<number>(),
      handler: async function* () {
        try {
          for (let n = 0; ; n++) {
            await sleep(2);
            yield n;
          }
        } finally {
          closed.push("forever");
        }
      },
    }),
  );
  registry.register(
    defineProcedure({
      path: ["test", "badItem"],
      input: outputSchema<Record<string, never>>(),
      output: z.number(),
      handler: async function* () {
        yield 1;
        yield "two" as unknown as number;
      },
    }),
  );
  registry.register(
    defineProcedure({
      path: ["test", "failAfterOne"],
      input: outputSchema<Record<string, never>>(),
      output: outputSchema<number>(),
      handler: async function* () {
        yield 1;
        throw new Error("broke after one");
      },
    }),
  );
  registry.register(
    defineProcedure({
      path: ["test", "sumOfCount"],
      input: z.object({ to: z.number() }),
      output: outputSchema<number>(),
      // A procedure that reads another procedure's stream through its context
      handler: async (input: { to: number }, ctx: ProcedureContext) => {
        let sum = 0;
        for await (const n of ctx.client.stream!<{ to: number }, number>(["test", "count"], input)) sum += n;
        return sum;
      },
    }),
  );
  return { registry, closed };
}

const stubTransport = { name: "stub", send: async function* () {}, close: async () => {} } as unknown as ConstructorParameters<typeof Client>[0];

async function collect<T>(items: AsyncIterable<T>): Promise<T[]> {
  const all: T[] = [];
  for await (const item of items) all.push(item);
  return all;
}

describe("invokeProcedure", () => {
  it("detects a generator handler and gives a stream (H9)", async () => {
    const { registry } = makeRegistry();
    const output = await invokePath<number>(["test", "count"], { to: 3 }, { registry });
    expect(output.kind).toBe("stream");
    expect(await collect(outputItems(output))).toEqual([1, 2, 3]);
  });

  it("gives the last item in the sponge mode, and an error for an empty stream", async () => {
    const { registry } = makeRegistry();
    expect(await outputValue(await invokePath<number>(["test", "count"], { to: 3 }, { registry }))).toBe(3);
    await expect(outputValue(await invokePath(["test", "count"], { to: 0 }, { registry }), ["test", "count"])).rejects.toMatchObject({
      code: "NO_OUTPUT",
    });
  });

  it("validates the input before the handler, and each item of a stream", async () => {
    const { registry } = makeRegistry();
    await expect(invokePath(["test", "count"], { to: "three" }, { registry })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const output = await invokePath(["test", "badItem"], {}, { registry });
    const items: unknown[] = [];
    await expect(
      (async () => {
        for await (const item of outputItems(output)) items.push(item);
      })(),
    ).rejects.toMatchObject({ code: "OUTPUT_VALIDATION_ERROR" });
    expect(items).toEqual([1]);
  });

  it("ends the handler's generator when the reader stops early", async () => {
    const { registry, closed } = makeRegistry();
    const output = await invokePath<number>(["test", "forever"], {}, { registry });
    const items: number[] = [];
    for await (const item of outputItems(output)) {
      items.push(item);
      if (items.length === 3) break;
    }
    expect(items).toEqual([0, 1, 2]);
    expect(closed).toEqual(["forever"]);
  });

  it("stops a stream when the signal aborts", async () => {
    const { registry } = makeRegistry();
    const controller = new AbortController();
    const output = await invokePath<number>(["test", "forever"], {}, { registry, signal: controller.signal });
    const items: number[] = [];
    await expect(
      (async () => {
        for await (const item of outputItems(output)) {
          items.push(item);
          if (items.length === 2) controller.abort();
        }
      })(),
    ).rejects.toMatchObject({ code: "ABORTED" });
    expect(items).toEqual([0, 1]);
  });

  it("gives a nested call the stream of another procedure through ctx.client.stream", async () => {
    const { registry } = makeRegistry();
    expect(await outputValue(await invokePath(["test", "sumOfCount"], { to: 4 }, { registry }))).toBe(10);
  });

  it("refuses a nested call of a data-driven procedure to a procedure outside the expose rule", async () => {
    const { registry } = makeRegistry();
    const chain = registry.get(["client", "chain"])!;
    const expose = (path: string[]): boolean => path[0] === "client";
    await expect(
      invokeProcedure(chain, { steps: [{ $proc: ["test", "count"], input: { to: 1 } }] }, { registry, expose }),
    ).rejects.toBeInstanceOf(InvocationError);
  });
});

describe("streams that share one signal (roadmap CLI-90)", () => {
  it("a read of an item adds no listener to the shared signal, and an abort of it ends each stream", async () => {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    const registry = new ProcedureRegistry();
    registry.register(
      defineProcedure({
        path: ["test", "waiting"],
        input: outputSchema<Record<string, never>>(),
        output: outputSchema<number>(),
        handler: async function* () {
          await released;
          yield 1;
          await new Promise<never>(() => undefined);
        },
      }),
    );
    const controller = new AbortController();
    const listeners = (): number => getEventListeners(controller.signal, "abort").length;
    const streams = await Promise.all(
      Array.from({ length: 5 }, async () => outputItems(await invokePath<number>(["test", "waiting"], {}, { registry, signal: controller.signal }))[Symbol.asyncIterator]()),
    );
    const before = listeners();
    const reads = streams.map((stream) => stream.next());
    // Before this fix, each read added a listener here, so one publish to n streams cost n x n
    expect(listeners()).toBe(before);
    release();
    expect((await Promise.all(reads)).map((read) => read.value)).toEqual([1, 1, 1, 1, 1]);
    const waits = streams.map((stream) => stream.next());
    expect(listeners()).toBe(before);
    controller.abort();
    for (const wait of waits) await expect(wait).rejects.toMatchObject({ code: "ABORTED" });
  });
});

describe("a silent stream that its reader stops through the signal", () => {
  async function stoppedWith(reason: unknown, handlerThrows = false) {
    const registry = new ProcedureRegistry();
    registry.register(
      defineProcedure({
        path: ["test", "silent"],
        input: outputSchema<Record<string, never>>(),
        output: outputSchema<number>(),
        handler: async function* (_input: unknown, context: ProcedureContext) {
          yield 1;
          if (handlerThrows) context.signal!.throwIfAborted();
          await new Promise<never>((_, reject) => {
            if (handlerThrows) context.signal!.addEventListener("abort", () => reject(new Error("cut")), { once: true });
          });
        },
      }),
    );
    const controller = new AbortController();
    const metrics = metricsInterceptor();
    const output = await invokePath<number>(["test", "silent"], {}, { registry, signal: controller.signal, interceptors: [metrics.interceptor] });
    const stream = outputItems(output)[Symbol.asyncIterator]();
    await stream.next();
    const end = stream.next().catch((error: unknown) => error);
    controller.abort(reason);
    return { end: await end, errors: metrics.snapshot()["test.silent"]?.errors };
  }
  const readerStop = Object.assign(new Error("limit"), { name: "ReaderStop" });

  it("ends with no error, also when its handler throws at the abort", async () => {
    for (const handlerThrows of [false, true]) {
      expect(await stoppedWith(readerStop, handlerThrows)).toEqual({ end: { done: true, value: undefined }, errors: 0 });
    }
  });

  it("gives a nested stream the error, so its reader does not take a cut list for a complete one", async () => {
    const registry = new ProcedureRegistry();
    const stream = { input: outputSchema<Record<string, never>>(), output: outputSchema<number>() };
    const ends: string[] = [];
    registry.register(
      defineProcedure({
        path: ["test", "rows"],
        ...stream,
        handler: async function* () {
          yield 1;
          await new Promise<never>(() => undefined);
        },
      }),
    );
    registry.register(
      defineProcedure({
        path: ["test", "export"],
        ...stream,
        handler: async function* (_input: unknown, context: ProcedureContext) {
          try {
            for await (const row of context.client.stream!<unknown, number>(["test", "rows"], {})) yield row;
            ends.push("complete");
          } catch (error) {
            ends.push((error as { code: string }).code);
            throw error;
          }
        },
      }),
    );
    const controller = new AbortController();
    const items = outputItems(await invokePath<number>(["test", "export"], {}, { registry, signal: controller.signal }))[Symbol.asyncIterator]();
    expect((await items.next()).value).toBe(1);
    const end = items.next();
    controller.abort(readerStop);
    expect(await end).toEqual({ done: true, value: undefined });
    await expect.poll(() => ends).toEqual(["ABORTED"]);
  });

  it("keeps an error of the handler that came before the stop", async () => {
    const fault = new Error("the connection is lost");
    const controller = new AbortController();
    const registry = new ProcedureRegistry();
    registry.register(
      defineProcedure({
        path: ["test", "lost"],
        input: outputSchema<Record<string, never>>(),
        output: outputSchema<number>(),
        handler: (() => ({
          [Symbol.asyncIterator]: () => ({
            next: () => {
              // The stop comes after the error of the handler and before its reader sees the error
              queueMicrotask(() => queueMicrotask(() => controller.abort(readerStop)));
              return Promise.reject(fault);
            },
          }),
        })) as never,
      }),
    );
    const items = outputItems(await invokePath<number>(["test", "lost"], {}, { registry, signal: controller.signal }))[Symbol.asyncIterator]();
    await expect(items.next()).rejects.toBe(fault);
    expect(controller.signal.aborted).toBe(true);
  });

  it("ends with ABORTED for each other reason", async () => {
    for (const reason of [undefined, null, new Error("gone")]) {
      expect(await stoppedWith(reason)).toMatchObject({ end: { code: "ABORTED" }, errors: 1 });
    }
  });
});

describe("Client with streaming procedures", () => {
  it("exec() gives the last item, execStream() gives each item", async () => {
    const { registry } = makeRegistry();
    const client = new Client(stubTransport).useRegistry(registry);
    expect(await client.exec(["test", "count"], { to: 3 })).toBe(3);
    expect(await collect(client.execStream(["test", "count"], { to: 3 }))).toEqual([1, 2, 3]);
    expect(await collect(client.execStream(["client", "identity"], { value: "one" }))).toEqual(["one"]);
  });

  it("execStream() ends the handler when the reader stops", async () => {
    const { registry, closed } = makeRegistry();
    const client = new Client(stubTransport).useRegistry(registry);
    for await (const n of client.execStream<number>(["test", "forever"], {})) {
      if (n === 2) break;
    }
    expect(closed).toEqual(["forever"]);
  });
});

describe("the input of a nested call", () => {
  it("is validated, also when the call of the host has inputValidated", async () => {
    const registry = new ProcedureRegistry();
    const seen: unknown[] = [];
    registry.register(
      defineProcedure({
        path: ["test", "inner"],
        input: z.object({ to: z.number() }),
        output: outputSchema<null>(),
        handler: (input: { to: number }) => {
          seen.push(input);
          return null;
        },
      }),
    );
    registry.register(
      defineProcedure({
        path: ["test", "outer"],
        input: z.object({ to: z.unknown() }),
        output: outputSchema<null>(),
        handler: async (input: { to: unknown }, ctx: ProcedureContext) => {
          await ctx.client.call(["test", "inner"], { to: input.to });
          return null;
        },
      }),
    );
    // The flag is about the input of the host call only
    await expect(invokePath(["test", "outer"], { to: "three" }, { registry, inputValidated: true })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      path: ["test", "inner"],
    });
    expect(seen).toEqual([]);
    await outputValue(await invokePath(["test", "outer"], { to: 3 }, { registry, inputValidated: true }));
    expect(seen).toEqual([{ to: 3 }]);
  });
});

describe("LocalTransport with a registry", () => {
  it("runs a procedure by path: one item for a value, one item for each value of a stream", async () => {
    const { registry } = makeRegistry();
    const client = new Client(new LocalTransport({ registry }));
    expect(await client.call({ service: "client", operation: "identity" }, { value: 5 })).toBe(5);
    expect(await collect(client.stream({ service: "test", operation: "count" }, { to: 3 }))).toEqual([1, 2, 3]);
    expect(await client.call({ service: "test", operation: "count" }, { to: 3 })).toBe(3);
  });

  it("splits the method on dots in both conventions", async () => {
    const registry = new ProcedureRegistry();
    registry.register(
      defineProcedure({
        path: ["mongo", "documents", "find"],
        input: outputSchema<Record<string, never>>(),
        output: outputSchema<string>(),
        handler: () => "found",
      }),
    );
    const client = new Client(new LocalTransport({ registry }));
    expect(await client.call({ service: "mongo", operation: "documents.find" }, {})).toBe("found");
    expect(await client.call({ service: "mongo.documents", operation: "find" }, {})).toBe("found");
  });

  it("ends a stream with an error item when the handler throws", async () => {
    const { registry } = makeRegistry();
    const client = new Client(new LocalTransport({ registry }));
    const items: unknown[] = [];
    await expect(
      (async () => {
        for await (const item of client.stream({ service: "test", operation: "failAfterOne" }, {})) items.push(item);
      })(),
    ).rejects.toThrow("broke after one");
    expect(items).toEqual([1]);
  });

  it("validates the input: an invalid input gives a VALIDATION_ERROR", async () => {
    const { registry } = makeRegistry();
    const client = new Client(new LocalTransport({ registry }));
    await expect(client.call({ service: "test", operation: "count" }, { to: "x" })).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("finds a handler that the constructor got as \"service.operation\" (before, it was never found)", async () => {
    const client = new Client(new LocalTransport({ handlers: { "math.double": (n: unknown) => (n as number) * 2 } }));
    expect(await client.call({ service: "math", operation: "double" }, 21)).toBe(42);
  });
});

describe("route() output configs (H8)", () => {
  it("out: stream gives the items as an AsyncIterable", async () => {
    const { registry } = makeRegistry();
    const client = new Client(stubTransport).useRegistry(registry);
    const response = (await client.route({ route: { test: { count: { in: { to: 3 }, out: { type: "stream" } } } } })) as unknown as {
      test: { count: { success: boolean; data: AsyncIterable<number> } };
    };
    expect(response.test.count.success).toBe(true);
    expect(await collect(response.test.count.data)).toEqual([1, 2, 3]);
  });

  it("out: sponge gives the last item, or accumulate of all items", async () => {
    const { registry } = makeRegistry();
    const client = new Client(stubTransport).useRegistry(registry);
    const last = (await client.route({ route: { test: { count: { in: { to: 4 } } } } })) as unknown as {
      test: { count: { data: number } };
    };
    expect(last.test.count.data).toBe(4);
    const accumulate = <T>(previous: T[], current: T): T => [...previous, current] as unknown as T;
    const all = (await client.route({
      route: { test: { count: { in: { to: 3 }, out: { type: "sponge", accumulate } } } },
    })) as unknown as { test: { count: { data: number[] } } };
    expect(all.test.count.data).toEqual([1, 2, 3]);
  });

  it("out: handlers calls progress for each item but the last, then complete", async () => {
    const { registry } = makeRegistry();
    const client = new Client(stubTransport).useRegistry(registry);
    const progress: number[] = [];
    const complete: number[] = [];
    const response = (await client.route({
      route: {
        test: {
          count: {
            in: { to: 3 },
            out: { progress: (n: unknown) => void progress.push(n as number), complete: (n: unknown) => void complete.push(n as number) },
          },
        },
      },
    })) as unknown as { test: { count: { success: boolean; data: number } } };
    expect(progress).toEqual([1, 2]);
    expect(complete).toEqual([3]);
    expect(response.test.count).toEqual({ success: true, data: 3 });
  });

  it("out: handlers calls error, and the result is a failure", async () => {
    const { registry } = makeRegistry();
    const client = new Client(stubTransport).useRegistry(registry);
    const errors: string[] = [];
    const response = (await client.route({
      route: { test: { failAfterOne: { in: {}, out: { error: (error: Error) => void errors.push(error.message) } } } },
    })) as unknown as { test: { failAfterOne: { success: boolean } } };
    expect(errors).toEqual(["broke after one"]);
    expect(response.test.failAfterOne.success).toBe(false);
  });
});

describe("the scope of a raw input survives input validation (docs review DOC-10)", () => {
  it("a procedure with a Zod schema gets the scope of its input", async () => {
    const scope = createRefScope();
    scope.outputs.set("outer", 42);
    let seen: unknown;
    const procedure = defineProcedure({
      path: ["test", "runner"],
      input: z.object({ x: z.number() }),
      output: outputSchema<unknown>(),
      handler: (input: { x: number }) => {
        seen = scopeOf(input)?.outputs.get("outer");
        return input.x;
      },
    });
    const value = await outputValue(await invokeProcedure(procedure, withScope({ x: 1 }, scope)));
    expect(value).toBe(1);
    expect(seen).toBe(42);
  });
});

describe("the caller of a nested call (roadmap R33)", () => {
  it("is the procedure of the parent invocation, and a call of a host has none", async () => {
    const registry = new ProcedureRegistry();
    const seen: unknown[] = [];
    registry.register(
      defineProcedure({
        path: ["test", "inner"],
        input: outputSchema<Record<string, never>>(),
        output: outputSchema<null>(),
        handler: (_input: Record<string, never>, ctx: ProcedureContext) => {
          seen.push(ctx.caller);
          return null;
        },
      }),
    );
    registry.register(
      defineProcedure({
        path: ["test", "outer"],
        input: outputSchema<Record<string, never>>(),
        output: outputSchema<null>(),
        handler: async (_input: Record<string, never>, ctx: ProcedureContext) => {
          seen.push(ctx.caller);
          await ctx.client.call(["test", "inner"], {});
          return null;
        },
      }),
    );
    // The caller is the procedure of the registry, so a host can compare it by identity
    const outer = registry.get(["test", "outer"]);
    await outputValue(await invokePath(["test", "outer"], {}, { registry }));
    expect(seen).toEqual([undefined, outer]);
    expect(seen[1]).toBe(outer);

    seen.length = 0;
    const client = new Client(new LocalTransport({ registry })).useRegistry(registry);
    await client.call({ service: "test", operation: "outer" }, {});
    expect(seen[0]).toBeUndefined();
    expect(seen[1]).toBe(outer);
  });
});

describe("the depth limit of the nested calls", () => {
  /** A registry with test.down: it calls itself with the input n - 1 until n is 0. `runs` keeps the n of each run. */
  function recursive(): { registry: ProcedureRegistry; runs: number[] } {
    const registry = new ProcedureRegistry();
    const runs: number[] = [];
    registry.register(
      defineProcedure({
        path: ["test", "down"],
        input: z.object({ n: z.number() }),
        output: outputSchema<number>(),
        handler: async (input: { n: number }, ctx: ProcedureContext) => {
          runs.push(input.n);
          if (input.n === 0) return 0;
          return 1 + (await ctx.client.call<{ n: number }, number>(["test", "down"], { n: input.n - 1 }));
        },
      }),
    );
    return { registry, runs };
  }

  /** The value of a call of test.down, or its error. */
  const down = async (registry: ProcedureRegistry, n: number, maxDepth?: number): Promise<unknown> => {
    try {
      return await outputValue(await invokePath(["test", "down"], { n }, { registry, ...(maxDepth !== undefined ? { maxDepth } : {}) }));
    } catch (error) {
      return error;
    }
  };

  it("refuses a nested call over maxDepth with FORBIDDEN and the reason depth, and its handler does not start", async () => {
    const { registry, runs } = recursive();
    const error = await down(registry, 10, 3);
    expect(error).toBeInstanceOf(InvocationError);
    expect(error).toMatchObject({ code: "FORBIDDEN", reason: "depth", path: ["test", "down"] });
    expect((error as Error).message).toBe("The call of test.down is at the depth 4 of nested calls, over the limit 3");
    // The depths 0 to 3 ran, and the depth 4 did not start
    expect(runs).toEqual([10, 9, 8, 7]);
  });

  it("runs a call tree at the limit, and maxDepth 0 refuses each nested call", async () => {
    const { registry, runs } = recursive();
    expect(await down(registry, 3, 3)).toBe(3);
    expect(runs).toEqual([3, 2, 1, 0]);
    expect(await down(registry, 0, 0)).toBe(0);
    expect(await down(registry, 1, 0)).toMatchObject({ code: "FORBIDDEN", reason: "depth" });
  });

  it("refuses a maxDepth that is not a whole number of 0 or more", async () => {
    const { registry, runs } = recursive();
    for (const maxDepth of [-1, 1.5, Number.NaN]) {
      const error = await down(registry, 1, maxDepth);
      expect(error).toBeInstanceOf(TypeError);
      expect((error as Error).message).toBe(`The option maxDepth is a whole number of 0 or more, not ${String(maxDepth)}`);
    }
    expect(runs).toEqual([]);
  });

  it("refuses a nested call over the depth 64 without maxDepth, and its handler does not start", async () => {
    const { registry, runs } = recursive();
    expect(await down(registry, 64)).toBe(64);
    expect(runs).toHaveLength(65);
    runs.length = 0;
    const error = await down(registry, 70);
    expect(error).toBeInstanceOf(InvocationError);
    expect(error).toMatchObject({ code: "FORBIDDEN", reason: "depth", path: ["test", "down"] });
    expect((error as Error).message).toBe("The call of test.down is at the depth 65 of nested calls, over the limit 64");
    // The depths 0 to 64 ran, and the depth 65 did not start
    expect(runs).toHaveLength(65);
    expect(runs.at(-1)).toBe(6);
  });

  it("runs a call tree deeper than 64 with a larger maxDepth", async () => {
    const { registry, runs } = recursive();
    expect(await down(registry, 70, 100)).toBe(70);
    expect(runs).toHaveLength(71);
  });

  it("gives the maxDepth of a Client and of a LocalTransport to their local calls", async () => {
    const { registry } = recursive();
    const transport = stubTransport as unknown as ClientOptions["transport"];
    expect(await new Client({ transport, maxDepth: 100 }).useRegistry(registry).exec(["test", "down"], { n: 70 })).toBe(70);
    await expect(new Client({ transport, maxDepth: 2 }).useRegistry(registry).exec(["test", "down"], { n: 5 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(new Client({ transport }).useRegistry(registry).exec(["test", "down"], { n: 70 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const local = (maxDepth: number) => new Client(new LocalTransport({ registry, maxDepth }));
    expect(await local(100).call({ service: "test", operation: "down" }, { n: 70 })).toBe(70);
    await expect(local(2).call({ service: "test", operation: "down" }, { n: 5 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
