/**
 * The store of the idempotency keys of a server. A server keeps the results of its keyed writes in
 * a store, and a new server on that store is a host after a restart: a second send of a key gets
 * the first result, and the write does not run again.
 */

import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SpanKind } from "@opentelemetry/api";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import fc from "fast-check";
import * as z from "zod";
import { ms } from "../duration.js";
import type { LogFields, Logger } from "../logger.js";
import { createProcedure } from "../procedures/define.js";
import { IDEMPOTENCY_KEY_METADATA, IdempotencyCache } from "../procedures/idempotency.js";
import { durableResults, type IdempotencyStore, type KeptResult } from "../procedures/idempotency-store.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { createRegistry } from "../procedures/module.js";
import { IDEMPOTENCY_HITS, IDEMPOTENCY_STORE_FAILURES } from "../tracing/call-metrics.js";
import { pathToMethod } from "./method.js";
import { ProcedureServer, type ProcedureServerOptions } from "./procedure-server.js";
import type { ServerResponse } from "./types.js";

const capture = captureTelemetry();
const unregister = capture.register();

beforeEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

/** A store in memory that a test keeps while it makes new servers. Each function is asynchronous, as with a remote store. */
function memoryStore(): IdempotencyStore & { readonly rows: Map<string, KeptResult> } {
  const rows = new Map<string, KeptResult>();
  return {
    rows,
    get: async (key) => rows.get(key),
    set: async (key, result) => void rows.set(key, result),
    delete: async (key) => void rows.delete(key),
  };
}

/** The writes of the tests, and what the next write does. */
class Writes {
  runs = 0;
  next: "ok" | "error" | "retryable" | "bigint" = "ok";
  wait: Promise<void> | undefined;
}

function registryOf(writes: Writes) {
  const base = (name: string) => createProcedure().path(["orders", name]).input(z.object({}));
  const failure = (retryable: boolean): Error => Object.assign(new Error("no"), { code: "NO_STOCK", retryable });
  return createRegistry({
    name: "orders",
    procedures: [
      base("create")
        .output(z.any())
        .meta({ effects: { writes: ["orders"] } })
        .handler(async (_input, ctx) => {
          writes.runs++;
          const run = writes.runs;
          if (writes.wait) {
            await Promise.race([writes.wait, new Promise((_, reject) => ctx.signal?.addEventListener("abort", () => reject(new Error("stopped")), { once: true }))]);
          }
          if (writes.next === "error") throw failure(false);
          if (writes.next === "retryable") throw failure(true);
          return writes.next === "bigint" ? { order: BigInt(run) } : { order: run, by: ctx.principal?.id };
        })
        .build(),
      base("lines")
        .output(z.any())
        .meta({ effects: { writes: ["orders"] } })
        .handler(async () =>
          (async function* () {
            writes.runs++;
            yield 1;
            if (writes.next === "error") throw failure(false);
            yield 2;
          })(),
        )
        .build(),
    ],
  });
}

/** A new server on `store`: a host after a restart. */
async function hostOf(writes: Writes, store: IdempotencyStore | undefined, options: { now?: () => number; ttl?: number; server?: ProcedureServerOptions } = {}): Promise<ProcedureServer> {
  const server = new ProcedureServer({
    registry: registryOf(writes),
    interceptors: [tracingInterceptor({ onSpan: () => undefined })],
    idempotency: { store: store && durableResults(store), ...(options.now ? { now: options.now } : {}), ...(options.ttl === undefined ? {} : { ttl: ms(options.ttl) }) },
    ...options.server,
  });
  server.registerFromRegistry();
  await server.start();
  return server;
}

let sent = 0;
async function send(server: ProcedureServer, key: string, more: { name?: string; bearer?: string; signal?: AbortSignal; metadata?: Record<string, unknown> } = {}): Promise<ServerResponse<unknown>> {
  return server.handle({
    id: `request-${++sent}`,
    method: pathToMethod(["orders", more.name ?? "create"]),
    payload: {},
    metadata: { [IDEMPOTENCY_KEY_METADATA]: key, ...more.metadata },
    ...(more.signal ? { signal: more.signal } : {}),
    ...(more.bearer ? { credentials: { bearer: more.bearer } } : {}),
  });
}

async function itemsOf(response: ServerResponse<unknown>): Promise<unknown[]> {
  const items: unknown[] = [];
  for await (const item of response.stream!) items.push(item);
  return items;
}

/** The points of a counter: its attributes and its count. */
async function pointsOf(name: string): Promise<Array<Record<string, unknown>>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  return resourceMetrics.scopeMetrics
    .flatMap((scope) => scope.metrics)
    .filter((metric) => metric.descriptor.name === name)
    .flatMap((metric) => metric.dataPoints.map((point) => ({ ...point.attributes, count: point.value })));
}

describe("a server with a store of its idempotency keys", () => {
  it("runs a write one time when the host restarts between two sends of a key", async () => {
    const writes = new Writes();
    const store = memoryStore();
    const before = await hostOf(writes, store);
    const first = await send(before, "k");
    await before.stop();
    const after = await hostOf(writes, store);
    const second = await send(after, "k");
    expect(writes.runs).toBe(1);
    expect(second).toEqual({ ...first, id: second.id });
    expect(second.id).not.toBe(first.id);
    // A new key is a new write
    expect((await send(after, "other")).payload).toEqual({ order: 2 });
  });

  it("runs the write again after a restart without a store", async () => {
    const writes = new Writes();
    await send(await hostOf(writes, undefined), "k");
    await send(await hostOf(writes, undefined), "k");
    expect(writes.runs).toBe(2);
  });

  it("starts one run for two sends at the same time", async () => {
    const writes = new Writes();
    const server = await hostOf(writes, memoryStore());
    const [a, b] = await Promise.all([send(server, "k"), send(server, "k")]);
    expect(writes.runs).toBe(1);
    expect(a.payload).toEqual(b.payload);
  });

  it("keeps the time to live of the first run after a restart", async () => {
    const writes = new Writes();
    const store = memoryStore();
    let now = 1000;
    const options = { now: () => now, ttl: 100 };
    await send(await hostOf(writes, store, options), "k");
    now = 1099;
    const after = await hostOf(writes, store, options);
    await send(after, "k");
    expect(writes.runs).toBe(1);
    // The read of the store at 1099 does not start a new time to live
    now = 1100;
    await send(after, "k");
    expect(writes.runs).toBe(2);
  });

  it("keeps the results of each principal and each procedure apart after a restart", async () => {
    const writes = new Writes();
    const store = memoryStore();
    const server: ProcedureServerOptions = { principalOf: ({ bearer }) => (bearer ? { principal: { id: bearer, via: "test" } } : undefined) };
    await send(await hostOf(writes, store, { server }), "k", { bearer: "alice" });
    const after = await hostOf(writes, store, { server });
    expect((await send(after, "k", { bearer: "bob" })).payload).toEqual({ order: 2, by: "bob" });
    expect((await send(after, "k", { bearer: "alice" })).payload).toEqual({ order: 1, by: "alice" });
    expect((await itemsOf(await send(after, "k", { bearer: "alice", name: "lines" })))).toEqual([1, 2]);
    expect(writes.runs).toBe(3);
  });

  it("gives a final error again after a restart, and runs again after a retryable error", async () => {
    const writes = new Writes();
    const store = memoryStore();
    writes.next = "error";
    const first = await send(await hostOf(writes, store), "final");
    expect((await send(await hostOf(writes, store), "final")).status).toEqual(first.status);
    expect(writes.runs).toBe(1);
    writes.next = "retryable";
    await send(await hostOf(writes, store), "again");
    await send(await hostOf(writes, store), "again");
    expect(writes.runs).toBe(3);
  });

  it("keeps no result of a run that the stop of the server cuts", async () => {
    const writes = new Writes();
    const store = memoryStore();
    writes.wait = new Promise(() => undefined);
    const before = await hostOf(writes, store);
    const cut = send(before, "k");
    await expect.poll(() => writes.runs).toBe(1);
    await before.close();
    expect((await cut).status.type).toBe("error");
    expect(store.rows.size).toBe(0);
    writes.wait = undefined;
    expect((await send(await hostOf(writes, store), "k")).payload).toEqual({ order: 2 });
  });
});

describe("the store and the streams", () => {
  it("refuses the repeat of a complete stream after a restart, as before the restart", async () => {
    const writes = new Writes();
    const store = memoryStore();
    const before = await hostOf(writes, store);
    expect(await itemsOf(await send(before, "k", { name: "lines" }))).toEqual([1, 2]);
    const same = await send(before, "k", { name: "lines" });
    const after = await send(await hostOf(writes, store), "k", { name: "lines" });
    expect(same.status).toMatchObject({ type: "error", code: "DUPLICATE", retryable: false });
    expect(after.status).toEqual(same.status);
    expect(writes.runs).toBe(1);
  });

  it("keeps the end of a stream with a final error", async () => {
    const writes = new Writes();
    const store = memoryStore();
    writes.next = "error";
    await expect(itemsOf(await send(await hostOf(writes, store), "k", { name: "lines" }))).rejects.toThrow("no");
    expect((await send(await hostOf(writes, store), "k", { name: "lines" })).status).toMatchObject({ code: "DUPLICATE" });
  });

  it("keeps nothing of a stream that its reader stops early", async () => {
    const writes = new Writes();
    const store = memoryStore();
    const response = await send(await hostOf(writes, store), "k", { name: "lines" });
    for await (const item of response.stream!) {
      expect(item).toBe(1);
      break;
    }
    expect(store.rows.size).toBe(0);
  });
});

describe("a store that fails", () => {
  const broken = (operation: keyof IdempotencyStore): IdempotencyStore => ({
    ...memoryStore(),
    [operation]: () => {
      throw new Error("disk full");
    },
  });

  it.each(["get", "set"] as const)("does not fail the call when %s fails, and gives a log line and a point", async (operation) => {
    const writes = new Writes();
    const lines: Array<[string, LogFields]> = [];
    const logger: Logger = { log: (_level, message, fields) => void lines.push([message, fields]) };
    const server = await hostOf(writes, broken(operation), { server: { logger } });
    expect((await send(server, "k")).payload).toEqual({ order: 1 });
    // The memory of the process still holds the result
    expect((await send(server, "k")).payload).toEqual({ order: 1 });
    expect(writes.runs).toBe(1);
    const failures = lines.filter(([message]) => message.startsWith("The idempotency store failed"));
    expect(failures).toEqual([[`The idempotency store failed at ${operation}: disk full`, { operation }]]);
    expect(await pointsOf(IDEMPOTENCY_STORE_FAILURES)).toEqual([{ "rpc.system.name": "procedures", "procedures.idempotency.operation": operation, count: 1 }]);
  });

  it("runs the call again when the text of the store is not JSON", async () => {
    const writes = new Writes();
    const store = memoryStore();
    await send(await hostOf(writes, store), "k");
    for (const [key, kept] of store.rows) store.rows.set(key, { ...kept, text: "{" });
    const logger: Logger = { log: () => undefined };
    expect((await send(await hostOf(writes, store, { server: { logger } }), "k")).payload).toEqual({ order: 2 });
  });
});

describe("the telemetry of a hit", () => {
  const caller = { traceId: "0af7651916cd43dd8448eb211c80319c", spanId: "b7ad6b7169203331" };
  const metadata = { traceparent: `00-${caller.traceId}-${caller.spanId}-01` };

  it("counts each hit by its procedure and its source, and gives the hit a span in the trace of its caller", async () => {
    const writes = new Writes();
    const store = memoryStore();
    const before = await hostOf(writes, store);
    await send(before, "k");
    await send(before, "k", { metadata });
    await send(await hostOf(writes, store), "k", { metadata });
    const point = { "rpc.system.name": "procedures", "rpc.method": "orders.create" };
    expect(await pointsOf(IDEMPOTENCY_HITS)).toEqual([
      { ...point, "procedures.idempotency.source": "memory", count: 1 },
      { ...point, "procedures.idempotency.source": "store", count: 1 },
    ]);
    const spans = (await capture.spans()).filter((span) => span.events.some((event) => event.name === IDEMPOTENCY_HITS));
    expect(spans.map((span) => [span.name, span.kind, span.spanContext().traceId, span.parentSpanContext?.spanId, span.events[0]?.attributes])).toEqual(
      ["memory", "store"].map((source) => ["orders.create", SpanKind.SERVER, caller.traceId, caller.spanId, { "procedures.idempotency.source": source }]),
    );
  });

  it("does not count a first run, or a wait that its caller stops", async () => {
    const writes = new Writes();
    let release = (): void => undefined;
    writes.wait = new Promise((resolve) => (release = resolve));
    const server = await hostOf(writes, memoryStore());
    const first = send(server, "k");
    const stop = new AbortController();
    const second = send(server, "k", { signal: stop.signal });
    stop.abort();
    expect((await second).status).toMatchObject({ code: "ABORTED" });
    release();
    expect((await first).payload).toEqual({ order: 1 });
    expect(await pointsOf(IDEMPOTENCY_HITS)).toEqual([]);
  });

  it("gives the error of a run that throws to its repeat, and ends the span of the repeat", async () => {
    const server = await hostOf(new Writes(), undefined);
    let fail = (_error: Error): void => undefined;
    vi.spyOn(server as unknown as { run(): Promise<never> }, "run").mockReturnValue(new Promise((_, reject) => (fail = reject)));
    const first = send(server, "k").catch(() => undefined);
    const second = send(server, "k");
    fail(Object.assign(new Error("no"), { code: "NO_STOCK" }));
    await first;
    expect((await second).status).toMatchObject({ type: "error", code: "NO_STOCK" });
    expect((await capture.spans()).map((span) => [span.name, span.attributes["error.type"]])).toEqual([["orders.create", "NO_STOCK"]]);
  });

  it("gives no point and no span of a hit without a tracing interceptor", async () => {
    const writes = new Writes();
    const server = await hostOf(writes, memoryStore(), { server: { interceptors: [] } });
    await send(server, "k");
    await send(server, "k");
    expect(writes.runs).toBe(1);
    expect(await pointsOf(IDEMPOTENCY_HITS)).toEqual([]);
    expect(await capture.spans()).toEqual([]);
  });
});

describe("IdempotencyCache with a store", () => {
  it("keeps a result without JSON text in memory only", async () => {
    const store = memoryStore();
    const failures: string[] = [];
    const cache = new IdempotencyCache<unknown>({ store: durableResults(store) }, { log: (_message, { operation }) => failures.push(String(operation)), metrics: false });
    expect(await cache.run("a", async () => 1n, () => true).result).toBe(1n);
    expect(await cache.run("a", async () => 2n, () => true).result).toBe(1n);
    expect(store.rows.size).toBe(0);
    expect(failures).toEqual(["set"]);
  });

  it("removes a result from the store with forget, but only the result of the key", async () => {
    const store = memoryStore();
    const cache = new IdempotencyCache<number>({ store: durableResults(store) });
    const { result } = cache.run("a", async () => 1, () => true);
    await result;
    await cache.forget("a", Promise.resolve(1));
    await cache.settle("a", Promise.resolve(1), 5);
    expect(store.rows.get("a")?.text).toBe("1");
    await cache.settle("a", result, 7);
    expect(store.rows.get("a")?.text).toBe("7");
    await cache.forget("a", result);
    expect(store.rows.size).toBe(0);
  });

  it("starts as many runs as a cache that never restarts (a property over sends, restarts and time)", async () => {
    const step = fc.oneof(
      { weight: 5, arbitrary: fc.record({ send: fc.constantFrom("a", "b", "c"), kept: fc.boolean() }) },
      { weight: 2, arbitrary: fc.constant("restart" as const) },
      { weight: 2, arbitrary: fc.record({ wait: fc.integer({ min: 0, max: 120 }) }) },
    );
    await fc.assert(
      fc.asyncProperty(fc.array(step, { maxLength: 40 }), async (steps) => {
        let now = 0;
        const options = { ttl: ms(100), now: () => now };
        const store = memoryStore();
        const model = new IdempotencyCache<number>(options);
        let cache = new IdempotencyCache<number>({ ...options, store: durableResults(store) });
        const runs = { model: 0, cache: 0 };
        for (const one of steps) {
          if (one === "restart") cache = new IdempotencyCache<number>({ ...options, store: durableResults(store) });
          else if ("wait" in one) now += one.wait;
          else {
            const expected = await model.run(one.send, async () => ++runs.model, () => one.kept).result;
            expect(await cache.run(one.send, async () => ++runs.cache, () => one.kept).result).toBe(expected);
          }
        }
        expect(runs.cache).toBe(runs.model);
      }),
      { seed: seedOf("idempotency-store"), numRuns: 200 },
    );
  });
});
