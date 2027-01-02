/**
 * The metric of each served call: `rpc.server.call.duration`, with the procedure and the status of the call.
 * A point has only attributes of low cardinality. The gate compares the keys of each point with a closed list, so a
 * user id, a session id, a request id or an address on a point fails it.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { COMMON_CONTEXT_KEYS, withContext } from "@mark1russell7/otel-ts/context";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createProcedure, defineProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { outputSchema } from "../procedures/core/schemas.js";
import { invokePath } from "../procedures/invoke.js";
import { ProcedureRegistry } from "../procedures/registry.js";
import type { AnyProcedure } from "../procedures/types.js";
import { metricsInterceptor, tracingInterceptor } from "../procedures/interceptors.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { pathToMethod } from "../server/method.js";
import { CALL_DURATION, metricStatusOf } from "./call-metrics.js";

const READS = { effects: { reads: [], writes: [] } };

const registry = createRegistry({
  name: "call-metrics",
  procedures: [
    createProcedure()
      .path(["test", "outer"])
      .input(z.object({}))
      .output(z.number())
      .meta({ ...READS, calls: ["test.inner"] })
      .handler(async (_input, ctx) => ctx.client.call(["test", "inner"], {}) as Promise<number>)
      .build(),
    createProcedure().path(["test", "inner"]).input(z.object({})).output(z.number()).meta(READS).handler(async () => 7).build(),
    createProcedure()
      .path(["test", "fails"])
      .input(z.object({ code: z.string() }))
      .output(z.number())
      .meta(READS)
      .handler(async ({ code }) => {
        throw Object.assign(new Error("the text of user u-1"), { code });
      })
      .build(),
  ],
});

/** The keys that a point of this package can have */
const ALLOWED: ReadonlySet<string> = new Set(["rpc.system.name", "rpc.method", "rpc.status_code", "error.type", "service.version"]);
const foreignKeys = (attributes: Readonly<Record<string, unknown>>): string[] => Object.keys(attributes).filter((key) => !ALLOWED.has(key));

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

/** One request of the user `alice` to a server with a tracing interceptor; gives the points of the metric */
async function pointsOfCall(operation: string, payload: unknown, interceptors = [tracingInterceptor({ onSpan: () => undefined })]): Promise<Array<Readonly<Record<string, unknown>>>> {
  const server = new ProcedureServer({ registry, interceptors, principalOf: () => ({ principal: { id: "alice", via: "cookie" } }) });
  server.registerFromRegistry();
  await server.start();
  try {
    await withContext({ "session.id": "s-1", "record.id": "n-1" }, () =>
      server.handle({ id: "1", method: pathToMethod(["test", operation]), payload, metadata: {}, credentials: { bearer: "x" } }),
    );
  } finally {
    await server.stop();
  }
  return (await capture.metricPoints()).filter((point) => point.name === CALL_DURATION).map((point) => point.attributes);
}

describe("the metric of a served call", () => {
  it("has the procedure and the status OK, one point for the call and none for its nested call", async () => {
    expect(await pointsOfCall("outer", {})).toEqual([{ "rpc.system.name": "procedures", "rpc.method": "test.outer", "rpc.status_code": "OK" }]);
  });

  it("has the code of a failed call as its status and its error.type", async () => {
    const [point, ...others] = await pointsOfCall("fails", { code: "NOT_FOUND" });
    expect(others).toEqual([]);
    expect(point).toMatchObject({ "rpc.method": "test.fails" });
    expect(point!["rpc.status_code"]).not.toBe("OK");
    expect(point!["error.type"]).toBe(point!["rpc.status_code"]);
  });

  it("has no key of high cardinality, while the span of the call has them", async () => {
    const points = [...(await pointsOfCall("outer", {})), ...(await pointsOfCall("fails", { code: "NOT_FOUND" }))];
    expect(points).toHaveLength(2);
    expect(points.flatMap(foreignKeys)).toEqual([]);
    for (const key of COMMON_CONTEXT_KEYS.rules.keys()) for (const point of points) expect(point).not.toHaveProperty([key]);
    const spans = await capture.spans();
    expect(spans.some((span) => span.attributes["enduser.id"] === "alice" && span.attributes["request.id"] !== undefined)).toBe(true);
    // The gate itself finds a key of high cardinality
    expect(foreignKeys({ "rpc.method": "test.outer", "client.address": "192.0.2.7" })).toEqual(["client.address"]);
  });

  it("has one point for a stream, when the stream ends or when the reader closes it before its first item", async () => {
    const streams = new ProcedureRegistry();
    const any = outputSchema<unknown>();
    const handler = async function* () {
      yield 1;
      yield 2;
    };
    streams.register(defineProcedure({ path: ["test", "items"], input: any, output: any, handler: handler as never }) as AnyProcedure);
    const open = async () => {
      const output = await invokePath(["test", "items"], {}, { registry: streams, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
      if (output.kind !== "stream") throw new Error("expected a stream");
      return output.items;
    };
    /** The count of the calls after the last collection (the capture collects with the delta temporality) */
    const counts = async () => {
      const found = (await capture.metricPoints()).filter((point) => point.name === CALL_DURATION);
      return found.map((point) => (point.value as { count: number }).count);
    };

    const items = await open();
    expect(await counts()).toEqual([]);
    for await (const item of items) void item;
    expect(await counts()).toEqual([1]);
    await (await open()).return(undefined);
    expect(await counts()).toEqual([1]);
  });

  it("has the status OK, and its span has no error, for a stream that its reader stopped at a limit", async () => {
    const streams = new ProcedureRegistry();
    const any = outputSchema<unknown>();
    const handler = async function* () {
      yield 1;
      await new Promise<never>(() => undefined);
    };
    streams.register(defineProcedure({ path: ["test", "silent"], input: any, output: any, handler: handler as never }) as AnyProcedure);
    const ends: Array<{ status: unknown; error: unknown }> = [];
    for (const name of ["ReaderStop", "Error"]) {
      const controller = new AbortController();
      const output = await invokePath(["test", "silent"], {}, { registry: streams, signal: controller.signal, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
      if (output.kind !== "stream") throw new Error("expected a stream");
      await output.items.next();
      const end = output.items.next().catch(() => undefined);
      controller.abort(Object.assign(new Error("stop"), { name }));
      await end;
      const [point] = (await capture.metricPoints()).filter((one) => one.name === CALL_DURATION);
      const span = (await capture.spans()).at(-1)!;
      ends.push({ status: point!.attributes["rpc.status_code"], error: span.attributes["error.type"] });
      await capture.reset();
    }
    // The second stop has another reason, so it is an error
    expect(ends).toEqual([
      { status: "OK", error: undefined },
      { status: "ABORTED", error: "ABORTED" },
    ]);
  });

  it("has no point for an interceptor that makes no signals of the API", async () => {
    expect(await pointsOfCall("outer", {}, [metricsInterceptor().interceptor])).toEqual([]);
  });
});

describe("metricStatusOf", () => {
  it("gives OK, the code, the name of the class, or _OTHER for a code that is not a short name", () => {
    expect(metricStatusOf(undefined)).toBe("OK");
    expect(metricStatusOf({ code: "ERR_HTTP2_STREAM" })).toBe("ERR_HTTP2_STREAM");
    expect(metricStatusOf(new RangeError("x"))).toBe("RangeError");
    for (const code of ["no user u-1", "a/b", "x".repeat(65), "6f1c2b1e-0d5a-4b7e-9a57-1f1f3c0b2a11", "order_1234567"]) expect(metricStatusOf({ code }), code).toBe("_OTHER");
  });
});
