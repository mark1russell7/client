/**
 * The metric of each try that a client sends: `rpc.client.call.duration`. A point has the procedure, the status
 * of the try and the address of the server. Its attributes have low cardinality.
 * The gate compares the keys of each point with a closed list, so a user id, a session id or a request id fails it.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { withContext } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client } from "../client/client.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { createRetryMiddleware } from "../client/middleware/retry.js";
import { createTimeoutMiddleware } from "../client/middleware/timeout.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { LocalTransport } from "../adapters/local/client/transport.js";
import { HttpTransport } from "../adapters/http/client/transport.js";
import { ms } from "../duration.js";
import { CALL_DURATION, CLIENT_CALL_DURATION } from "./call-metrics.js";

const registry = createRegistry({
  name: "client-call-metrics",
  procedures: [
    createProcedure()
      .path(["test", "read"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: [] } })
      .handler(async () => 7)
      .build(),
  ],
});

const READ = { service: "test", operation: "read" };

/** The keys that a point of a client can have */
const ALLOWED: ReadonlySet<string> = new Set(["rpc.system.name", "rpc.method", "rpc.status_code", "error.type", "server.address", "server.port", "service.version"]);

const success = <T>(message: Message<unknown>, payload: T): ResponseItem<T> => ({ id: message.id, status: { type: "success", code: 200 }, payload, metadata: {} });
const failure = <T>(message: Message<unknown>, code: string, retryable = false): ResponseItem<T> => ({
  id: message.id,
  status: { type: "error", code, message: `failed with ${code}`, retryable },
  payload: null as T,
  metadata: {},
});

/** A transport whose `send` is `send`, with no address */
const transportOf = (send: (message: Message<unknown>) => AsyncIterable<ResponseItem<unknown>>): Transport => ({
  name: "test",
  send: send as Transport["send"],
  close: async () => undefined,
});

const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;

beforeAll(() => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await capture.reset();
});

afterAll(async () => {
  await telemetry?.shutdown();
});

/** The attributes of the points of the histogram `name` since the last reset */
const pointsOf = async (name: string = CLIENT_CALL_DURATION): Promise<Array<Readonly<Record<string, unknown>>>> =>
  (await capture.metricPoints()).filter((point) => point.name === name).map((point) => point.attributes);

/** The count and the sum of each point of the client histogram after the last collection */
const valuesOf = async (): Promise<Array<{ count: number; sum: number | undefined }>> => {
  const { resourceMetrics } = await capture.metricReader.collect();
  const found = resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics).filter((metric) => metric.descriptor.name === CLIENT_CALL_DURATION);
  return found.flatMap((metric) => metric.dataPoints.map((point) => point.value as { count: number; sum?: number }).map(({ count, sum }) => ({ count, sum })));
};

describe("the metric of a try of a client", () => {
  it("has the procedure and the status OK, next to the point of the server", async () => {
    const client = new Client(new LocalTransport({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
    expect(await client.call(READ, {})).toBe(7);
    const points = await capture.metricPoints();
    expect(points.filter((point) => point.name === CLIENT_CALL_DURATION).map((point) => point.attributes)).toEqual([
      { "rpc.system.name": "procedures", "rpc.method": "test.read", "rpc.status_code": "OK" },
    ]);
    expect(points.filter((point) => point.name === CALL_DURATION)).toHaveLength(1);
  });

  it("has the address of the server, and the status of a failed HTTP try as its error.type", async () => {
    const fetch = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof globalThis.fetch;
    const client = new Client(new HttpTransport({ baseUrl: "http://127.0.0.1:4567/api", fetch }));
    await expect(client.call(READ, {})).rejects.toThrow();
    const [point, ...others] = await pointsOf();
    expect(others).toEqual([]);
    expect(point).toMatchObject({ "rpc.method": "test.read", "server.address": "127.0.0.1", "server.port": 4567 });
    expect(point!["rpc.status_code"]).not.toBe("OK");
    expect(point!["error.type"]).toBe(point!["rpc.status_code"]);
  });

  it("has the class of a thrown error of the transport", async () => {
    const client = new Client(
      transportOf(async function* () {
        throw new RangeError("the text of user u-1");
      }),
    );
    await expect(client.call(READ, {})).rejects.toThrow(RangeError);
    expect(await pointsOf()).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.read", "rpc.status_code": "RangeError", "error.type": "RangeError" }]);
  });

  it("has one point for each try of a retried call, with the status of that try", async () => {
    let tries = 0;
    const client = new Client(
      transportOf(async function* (message) {
        yield tries++ === 0 ? failure(message, "UNAVAILABLE", true) : success(message, 1);
      }),
    ).use(createRetryMiddleware({ maxRetries: 2, retryDelay: ms(1), jitter: 0, idempotent: () => true }));
    expect(await client.call(READ, {})).toBe(1);
    expect((await pointsOf()).map((point) => point["rpc.status_code"]).sort()).toEqual(["OK", "UNAVAILABLE"]);
  });

  it("records the time of a try in seconds, from the send to the end", async () => {
    let now = 1000;
    vi.spyOn(performance, "now").mockImplementation(() => now);
    const client = new Client(
      transportOf(async function* (message) {
        now += 250;
        yield success(message, 1);
      }),
    );
    await client.call(READ, {});
    expect(await valuesOf()).toEqual([{ count: 1, sum: 0.25 }]);
  });

  it("has one point for a stream, when the stream ends or when the reader stops early", async () => {
    const client = new Client(
      transportOf(async function* (message) {
        yield success(message, 1);
        yield success(message, 2);
      }),
    );
    const counts = async (): Promise<number[]> => (await valuesOf()).map((value) => value.count);
    const items = client.stream(READ, {})[Symbol.asyncIterator]();
    await items.next();
    expect(await counts()).toEqual([]);
    await items.next();
    await items.next();
    expect(await counts()).toEqual([1]);
    for await (const item of client.stream(READ, {})) {
      void item;
      break;
    }
    expect(await counts()).toEqual([1]);
  });

  it("has a point for a try that a timeout stops, with the status that its span has", async () => {
    const client = new Client(
      transportOf(async function* (message) {
        await new Promise<void>((resolve) => message.signal!.addEventListener("abort", () => resolve(), { once: true }));
        yield failure(message, "ABORTED");
      }),
    ).use(createTimeoutMiddleware({ perAttempt: ms(5) }));
    await expect(client.call(READ, {})).rejects.toMatchObject({ code: "TIMEOUT" });
    // The transport ends in the background after the timeout
    await vi.waitFor(async () => expect(await capture.spans()).toHaveLength(1));
    const [span] = await capture.spans();
    expect((await pointsOf()).map((point) => point["rpc.status_code"])).toEqual([span!.attributes["rpc.status_code"]]);
  });

  it("has no key of high cardinality, while the context of the call has them", async () => {
    const client = new Client(new LocalTransport({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
    await withContext({ "session.id": "s-1", "record.id": "n-1", "enduser.id": "alice" }, () => client.call(READ, {}));
    const points = await pointsOf();
    expect(points).toHaveLength(1);
    expect(points.flatMap((point) => Object.keys(point).filter((key) => !ALLOWED.has(key)))).toEqual([]);
  });

  it("counts each try, and each failed try has error.type, for each order of outcomes", async () => {
    const outcome = fc.constantFrom("OK", "UNAVAILABLE", "NOT_FOUND", "thrown");
    await fc.assert(
      fc.asyncProperty(fc.array(outcome, { minLength: 1, maxLength: 8 }), async (outcomes) => {
        await capture.reset();
        let next = 0;
        const client = new Client(
          transportOf(async function* (message) {
            const status = outcomes[next++]!;
            if (status === "thrown") throw new TypeError("cut");
            yield status === "OK" ? success(message, 1) : failure(message, status);
          }),
        );
        for (let call = 0; call < outcomes.length; call++) await client.call(READ, {}).catch(() => undefined);
        const counted = new Map<string, number>();
        const { resourceMetrics } = await capture.metricReader.collect();
        for (const metric of resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics)) {
          if (metric.descriptor.name !== CLIENT_CALL_DURATION) continue;
          for (const point of metric.dataPoints) {
            const status = String(point.attributes["rpc.status_code"]);
            expect(point.attributes["error.type"]).toBe(status === "OK" ? undefined : status);
            counted.set(status, (counted.get(status) ?? 0) + (point.value as { count: number }).count);
          }
        }
        const expected = new Map<string, number>();
        for (const status of outcomes.map((each) => (each === "thrown" ? "TypeError" : each))) expected.set(status, (expected.get(status) ?? 0) + 1);
        expect(counted).toEqual(expected);
      }),
      { seed: seedOf("client-call-metrics"), numRuns: 40 },
    );
  });
});
