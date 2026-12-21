/**
 * The metrics of the depth of a call. They are its nested calls, its refusals by reason, its deadline hits and the
 * time of its handler. A client gives its retries and the wait in its queue. A point has only attributes of low
 * cardinality: the gate compares the keys of each point with a closed list.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { withContext } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { fakeClock } from "@mark1russell7/service/testing";
import { createProcedure, defineProcedure } from "../procedures/define.js";
import { outputSchema } from "../procedures/core/schemas.js";
import { InvocationError, invokePath, outputValue, type InvokeOptions } from "../procedures/invoke.js";
import { ProcedureRegistry } from "../procedures/registry.js";
import type { AnyProcedure, ProcedureContext } from "../procedures/types.js";
import { metricsInterceptor, timeoutAfterMs, tracingInterceptor } from "../procedures/interceptors.js";
import { Client } from "../client/client.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { createRetryMiddleware } from "../client/middleware/retry.js";
import { createRateLimitMiddleware } from "../client/middleware/rate-limit.js";
import { ms } from "../duration.js";
import {
  CALL_DEADLINE_HITS,
  CALL_DEPTH,
  CALL_DURATION,
  CALL_NESTED,
  CALL_REFUSALS,
  CLIENT_QUEUE_DURATION,
  CLIENT_RETRIES,
  HANDLER_DURATION,
} from "./call-metrics.js";

const READS = { effects: { reads: [], writes: [] } };

/** A procedure at `test.<name>` with no input check */
const procedure = (name: string, handler: (input: unknown, ctx: ProcedureContext) => unknown, meta: Record<string, unknown> = READS): AnyProcedure =>
  createProcedure()
    .path(["test", name])
    .input(z.unknown())
    .output(z.unknown())
    .meta(meta as never)
    .handler(handler as never)
    .build() as AnyProcedure;

/** A procedure that calls itself `depth` more times, and `fan` leaves at the last level */
const tree = procedure(
  "tree",
  async (input, ctx) => {
    const { depth, fan } = input as { depth: number; fan: number };
    if (depth === 0) {
      for (let leaf = 0; leaf < fan; leaf++) await ctx.client.call(["test", "leaf"], {});
      return 0;
    }
    return ctx.client.call(["test", "tree"], { depth: depth - 1, fan });
  },
  { ...READS, calls: ["test.tree", "test.leaf"] },
);

const registry = new ProcedureRegistry();
for (const each of [
  tree,
  procedure("leaf", () => 1),
  // A nested call that a rule of a module refuses: the caller sends the error up
  procedure("guarded", async (_input, ctx) => ctx.client.call(["test", "refuses"], {}), { ...READS, calls: ["test.refuses"] }),
  procedure("refuses", () => {
    throw new InvocationError("FORBIDDEN", "The rule of the collection does not permit the write", ["test", "refuses"], "write-not-allowed");
  }),
  // A nested call that the caller does not declare: the policy of the host refuses it
  procedure("undeclared", async (_input, ctx) => ctx.client.call(["test", "leaf"], {}), { ...READS, calls: ["test.tree"] }),
  procedure("writes", () => 1, { effects: { reads: [], writes: ["db"] } }),
  procedure("slow", async (_input, ctx) => {
    await new Promise<void>((resolve) => ctx.signal?.addEventListener("abort", () => resolve(), { once: true }));
    return 0;
  }),
]) {
  registry.register(each);
}
const items = outputSchema<unknown>();
registry.register(
  defineProcedure({
    path: ["test", "items"],
    input: items,
    output: items,
    handler: async function* () {
      yield 1;
      yield 2;
    } as never,
  }) as AnyProcedure,
);

/** The keys that a point of these metrics can have */
const ALLOWED: ReadonlySet<string> = new Set([
  "rpc.system.name",
  "rpc.method",
  "rpc.status_code",
  "error.type",
  "server.address",
  "server.port",
  "service.version",
  "procedures.refusal.reason",
  "procedures.call.nested",
  "procedures.queue.name",
]);

const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;

beforeAll(() => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
});

afterEach(async () => {
  await capture.reset();
});

afterAll(async () => {
  await telemetry?.shutdown();
});

/** One point of a metric after the last collection: its attributes, and its value (a sum, or the count, sum and max of a histogram) */
interface Point {
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly value: number | { count: number; sum?: number; max?: number };
}

/** The points of each metric after the last collection (the capture collects with the delta temporality) */
async function collect(): Promise<Map<string, Point[]>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const found = new Map<string, Point[]>();
  for (const metric of resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics)) {
    const points = metric.dataPoints.map((point) => ({ attributes: point.attributes, value: point.value as Point["value"] }));
    found.set(metric.descriptor.name, [...(found.get(metric.descriptor.name) ?? []), ...points]);
  }
  return found;
}

/** The interceptors of a host that makes the signals of the API */
const traced = () => [tracingInterceptor({ onSpan: () => undefined })];

/** One call of the host, with the options. The function gives the value or the error. */
async function call(name: string, input: unknown, options: InvokeOptions = {}): Promise<unknown> {
  try {
    return await outputValue(await invokePath(["test", name], input, { registry, interceptors: traced(), ...options }));
  } catch (error) {
    return error;
  }
}

const foreignKeys = (points: readonly Point[]): string[] => points.flatMap((point) => Object.keys(point.attributes).filter((key) => !ALLOWED.has(key)));

describe("the nested calls of a served call", () => {
  it("has the deepest level and the count of its nested calls, one point for each call of the host", async () => {
    expect(await call("tree", { depth: 2, fan: 3 })).toBe(0);
    const found = await collect();
    // tree(2) -> tree(1) -> tree(0) -> 3 leaves: the leaves are at the depth 3, and 5 calls are nested
    expect(found.get(CALL_DEPTH)).toEqual([{ attributes: { "rpc.system.name": "procedures", "rpc.method": "test.tree" }, value: expect.objectContaining({ count: 1, sum: 3 }) }]);
    expect(found.get(CALL_NESTED)).toEqual([{ attributes: { "rpc.system.name": "procedures", "rpc.method": "test.tree" }, value: expect.objectContaining({ count: 1, sum: 5 }) }]);
  });

  it("gives the depth 0 and the count 0 to a call with no nested call", async () => {
    await call("leaf", {});
    const found = await collect();
    expect(found.get(CALL_DEPTH)?.map((point) => point.value)).toEqual([expect.objectContaining({ count: 1, sum: 0 })]);
    expect(found.get(CALL_NESTED)?.map((point) => point.value)).toEqual([expect.objectContaining({ count: 1, sum: 0 })]);
  });

  it("has the depth and the count of each shape of a call tree", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 6 }), fc.integer({ min: 0, max: 4 }), async (depth, fan) => {
        await collect();
        await call("tree", { depth, fan });
        const found = await collect();
        const deepest = depth + (fan > 0 ? 1 : 0);
        expect(found.get(CALL_DEPTH)?.map((point) => (point.value as { sum: number }).sum)).toEqual([deepest]);
        expect(found.get(CALL_NESTED)?.map((point) => (point.value as { sum: number }).sum)).toEqual([depth + fan]);
      }),
      { seed: seedOf("call-depth-metrics"), numRuns: 30 },
    );
  });

  it("has no point for an interceptor that makes no signals of the API", async () => {
    await call("tree", { depth: 1, fan: 1 }, { interceptors: [metricsInterceptor().interceptor] });
    const found = await collect();
    expect(found.get(CALL_DEPTH) ?? []).toEqual([]);
    expect(found.get(CALL_NESTED) ?? []).toEqual([]);
  });
});

describe("the refusals of a call, by reason", () => {
  const refusals = async (): Promise<Array<Readonly<Record<string, unknown>>>> => ((await collect()).get(CALL_REFUSALS) ?? []).flatMap((point) => Array(point.value as number).fill(point.attributes));

  it("counts a refusal one time at the call that a rule refused, also when its caller sends the error up", async () => {
    expect(await call("guarded", {})).toMatchObject({ code: "FORBIDDEN", reason: "write-not-allowed" });
    expect(await refusals()).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.refuses", "procedures.refusal.reason": "write-not-allowed", "procedures.call.nested": true }]);
  });

  it("counts a call over the depth limit, which the invocation refuses before its interceptors", async () => {
    expect(await call("tree", { depth: 1, fan: 0 }, { maxDepth: 0 })).toMatchObject({ code: "FORBIDDEN", reason: "depth" });
    expect(await refusals()).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.tree", "procedures.refusal.reason": "depth", "procedures.call.nested": true }]);
  });

  it("counts a call whose effects the capability does not permit", async () => {
    expect(await call("writes", {}, { capability: { effects: { reads: [], writes: [] } } })).toMatchObject({ code: "FORBIDDEN" });
    const [point, ...others] = await refusals();
    expect(others).toEqual([]);
    expect(point).toMatchObject({ "rpc.method": "test.writes", "procedures.call.nested": false });
    expect(point!["procedures.refusal.reason"]).toMatch(/^effects-/);
  });

  it("counts a nested call that the call policy of the host refuses", async () => {
    expect(await call("undeclared", {}, { expose: () => false })).toMatchObject({ code: "NOT_DECLARED" });
    expect(await refusals()).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.leaf", "procedures.refusal.reason": "not-declared", "procedures.call.nested": true }]);
  });

  it("gives _OTHER to a reason that is not a short name, and counts no other error", async () => {
    const odd = procedure("odd", () => {
      throw new InvocationError("FORBIDDEN", "no", ["test", "odd"], "no write of user u-1" as never);
    });
    const plain = procedure("plain", () => {
      throw Object.assign(new Error("not found"), { code: "NOT_FOUND" });
    });
    registry.register(odd);
    registry.register(plain);
    await call("odd", {});
    await call("plain", {});
    expect((await refusals()).map((point) => point["procedures.refusal.reason"])).toEqual(["_OTHER"]);
  });
});

describe("the deadline hits of a call", () => {
  const hits = async (): Promise<Array<Readonly<Record<string, unknown>>>> => ((await collect()).get(CALL_DEADLINE_HITS) ?? []).flatMap((point) => Array(point.value as number).fill(point.attributes));

  it("counts a call that its timeout ends", async () => {
    expect(await call("slow", {}, { interceptors: [timeoutAfterMs({ ms: 5 }), ...traced()] })).toMatchObject({ code: "TIMEOUT" });
    expect(await hits()).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.slow", "procedures.call.nested": false }]);
  });

  it("counts a call whose capability has a deadline in the past, and no call that ends in time", async () => {
    expect(await call("leaf", {}, { capability: { deadline: Date.now() - 1 } })).toMatchObject({ code: "TIMEOUT" });
    expect(await call("leaf", {}, { interceptors: [timeoutAfterMs({ ms: 60_000 }), ...traced()] })).toBe(1);
    expect(await hits()).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.leaf", "procedures.call.nested": false }]);
  });
});

describe("the time of the handler of a served call", () => {
  it("has one point for each call of the host with a value, not longer than the call, and none for a nested call", async () => {
    await withContext({ "session.id": "s-1" }, () => call("tree", { depth: 1, fan: 1 }));
    const found = await collect();
    const handler = found.get(HANDLER_DURATION) ?? [];
    expect(handler.map((point) => point.attributes)).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.tree", "rpc.status_code": "OK" }]);
    const [served] = found.get(CALL_DURATION) ?? [];
    expect((handler[0]!.value as { sum: number }).sum).toBeLessThanOrEqual((served!.value as { sum: number }).sum);
  });

  it("has the status of a handler that throws, and no point for a stream", async () => {
    await call("refuses", {});
    await call("items", {});
    expect(((await collect()).get(HANDLER_DURATION) ?? []).map((point) => point.attributes)).toEqual([
      { "rpc.system.name": "procedures", "rpc.method": "test.refuses", "rpc.status_code": "FORBIDDEN", "error.type": "FORBIDDEN" },
    ]);
  });
});

const success = <T>(message: Message<unknown>, payload: T): ResponseItem<T> => ({ id: message.id, status: { type: "success", code: 200 }, payload, metadata: {} });
const failure = <T>(message: Message<unknown>, code: string): ResponseItem<T> => ({ id: message.id, status: { type: "error", code, message: code, retryable: true }, payload: null as T, metadata: {} });
const transportOf = (send: (message: Message<unknown>) => AsyncIterable<ResponseItem<unknown>>): Transport => ({ name: "test", send: send as Transport["send"], close: async () => undefined });
const LEAF = { service: "test", operation: "leaf" };

describe("the retries and the queue wait of a client", () => {
  it("counts each try after the first try of a call", async () => {
    let tries = 0;
    const client = new Client(
      transportOf(async function* (message) {
        yield tries++ < 2 ? failure(message, "UNAVAILABLE") : success(message, 1);
      }),
    ).use(createRetryMiddleware({ maxRetries: 3, retryDelay: ms(1), jitter: 0, idempotent: () => true }));
    expect(await client.call(LEAF, {})).toBe(1);
    const points = (await collect()).get(CLIENT_RETRIES) ?? [];
    expect(points).toEqual([{ attributes: { "rpc.system.name": "procedures", "rpc.method": "test.leaf" }, value: 2 }]);
  });

  it("has no retry point for a call with one try", async () => {
    const client = new Client(transportOf(async function* (message) { yield success(message, 1); }));
    await client.call(LEAF, {});
    expect((await collect()).get(CLIENT_RETRIES) ?? []).toEqual([]);
  });

  it("records the wait of a call in the queue of the rate limit, on the clock of the limit", async () => {
    const clock = fakeClock();
    const client = new Client(transportOf(async function* (message) { yield success(message, 1); })).use(
      createRateLimitMiddleware({ maxRequests: 1, window: ms(1000), strategy: "queue", clock }),
    );
    const calls = [client.call(LEAF, {}), client.call(LEAF, {})];
    await calls[0];
    await clock.advance(1000);
    await Promise.all(calls);
    const points = (await collect()).get(CLIENT_QUEUE_DURATION) ?? [];
    // The first call takes the token at once: only the second one waits, 1 s
    expect(points).toEqual([{ attributes: { "rpc.system.name": "procedures", "procedures.queue.name": "rate_limit" }, value: expect.objectContaining({ count: 1, sum: 1 }) }]);
  });
});

describe("the keys of the points", () => {
  it("has no key of high cardinality on a point of these metrics", async () => {
    await withContext({ "session.id": "s-1", "enduser.id": "alice" }, async () => {
      await call("tree", { depth: 2, fan: 2 });
      await call("guarded", {});
      await call("slow", {}, { interceptors: [timeoutAfterMs({ ms: 5 }), ...traced()] });
    });
    const found = await collect();
    const names = [CALL_DEPTH, CALL_NESTED, CALL_REFUSALS, CALL_DEADLINE_HITS, HANDLER_DURATION];
    for (const name of names) expect(found.get(name)?.length ?? 0, name).toBeGreaterThan(0);
    expect(names.flatMap((name) => foreignKeys(found.get(name) ?? []))).toEqual([]);
    // The gate itself finds a key of high cardinality
    expect(foreignKeys([{ attributes: { "rpc.method": "test.tree", "enduser.id": "alice" }, value: 1 }])).toEqual(["enduser.id"]);
  });
});
