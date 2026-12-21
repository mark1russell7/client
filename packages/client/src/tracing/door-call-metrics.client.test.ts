/**
 * A call that a server refuses before the handler of its procedure starts is a point of `rpc.server.call.duration` too.
 * Examples are a path with no procedure, a call without credentials and a path outside the expose rule of the principal.
 * A call that its signal stops before the interceptors is a point too. Thus the error rate of a host shows these calls.
 * Each call gives exactly one point. A path with no procedure gives the method `_OTHER`, so a caller cannot make one
 * series for each text that it sends.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { metricsInterceptor, tracingInterceptor } from "../procedures/interceptors.js";
import type { Interceptor } from "../procedures/invoke.js";
import { IDEMPOTENCY_KEY_METADATA } from "../procedures/idempotency.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { pathToMethod } from "../server/method.js";
import type { ServerRequest } from "../server/types.js";
import { CALL_DURATION, OTHER_METHOD } from "./call-metrics.js";

const READS = { effects: { reads: [], writes: [] } };
let writes = 0;

const registry = createRegistry({
  name: "door-call-metrics",
  procedures: [
    createProcedure().path(["door", "open"]).input(z.object({})).output(z.number()).meta(READS).handler(async () => 1).build(),
    createProcedure().path(["door", "secret"]).input(z.object({})).output(z.number()).meta(READS).handler(async () => 2).build(),
    createProcedure()
      .path(["door", "write"])
      .input(z.object({}))
      .output(z.number())
      .meta({ effects: { reads: [], writes: ["door"] } })
      .handler(async () => ++writes)
      .build(),
    createProcedure()
      .path(["door", "fails"])
      .input(z.object({}))
      .output(z.number())
      .meta(READS)
      .handler(async () => {
        throw Object.assign(new Error("the handler failed"), { code: "CONFLICT" });
      })
      .build(),
  ],
});

/** The keys that a point of this package can have */
const ALLOWED: ReadonlySet<string> = new Set(["rpc.system.name", "rpc.method", "rpc.status_code", "error.type", "service.version"]);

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

/** The kinds of request of the tests, and the status that each one gets */
const KINDS = {
  ok: { method: "door.open", status: "OK" },
  failing: { method: "door.fails", status: "CONFLICT" },
  missing: { method: OTHER_METHOD, status: "NOT_FOUND" },
  anonymous: { method: "door.open", status: "UNAUTHORIZED" },
  hidden: { method: "door.secret", status: "NOT_FOUND" },
  aborted: { method: "door.open", status: "ABORTED" },
} as const;
type Kind = keyof typeof KINDS;

/** One request of the kind `kind`. The principal `alice` cannot see `door.secret`. */
function requestOf(kind: Kind, id: string): ServerRequest<unknown> {
  const credentials = kind === "anonymous" ? undefined : { bearer: "x" };
  const path = kind === "missing" ? ["door", `missing-${id}`] : kind === "hidden" ? ["door", "secret"] : kind === "failing" ? ["door", "fails"] : ["door", "open"];
  return {
    id,
    method: pathToMethod(path),
    payload: {},
    metadata: {},
    ...(credentials ? { credentials } : {}),
    ...(kind === "aborted" ? { signal: AbortSignal.abort() } : {}),
  };
}

/** This function sends the requests `kinds` to one server with `interceptors`. It gives the attributes of each point of the metric. */
async function pointsOf(kinds: readonly Kind[], interceptors: Interceptor[] = [tracingInterceptor({ onSpan: () => undefined })]): Promise<Array<Readonly<Record<string, unknown>>>> {
  const server = new ProcedureServer({
    registry,
    interceptors,
    principalOf: () => ({ principal: { id: "alice", via: "cookie" } }),
    exposeTo: () => (path) => path[1] !== "secret",
  });
  server.registerFromRegistry();
  await server.start();
  try {
    for (const [index, kind] of kinds.entries()) await server.handle(requestOf(kind, String(index)));
  } finally {
    await server.stop();
  }
  return (await countsOf()).flatMap(({ attributes, count }) => Array.from({ length: count }, () => attributes));
}

/** Each series of the metric after the last collection, with its count of calls (the capture collects with the delta temporality) */
async function countsOf(): Promise<Array<{ attributes: Readonly<Record<string, unknown>>; count: number }>> {
  const { resourceMetrics } = await capture.metricReader.collect();
  const found = resourceMetrics.scopeMetrics.flatMap((scope) => scope.metrics).filter((metric) => metric.descriptor.name === CALL_DURATION);
  return found.flatMap((metric) => metric.dataPoints.map((point) => ({ attributes: point.attributes, count: (point.value as { count: number }).count })));
}

/** The attributes of the one point of a request of `kind` */
const pointOf = (kind: Kind): Record<string, string> => {
  const { method, status } = KINDS[kind];
  return { "rpc.system.name": "procedures", "rpc.method": method, "rpc.status_code": status, ...(status === "OK" ? {} : { "error.type": status }) };
};

describe("the metric of a call that the server refuses before its handler", () => {
  it("gives a path with no procedure one point with the method _OTHER and the status NOT_FOUND", async () => {
    expect(await pointsOf(["missing"])).toEqual([pointOf("missing")]);
  });

  it("gives a call without credentials one point with its procedure and the status UNAUTHORIZED", async () => {
    expect(await pointsOf(["anonymous"])).toEqual([pointOf("anonymous")]);
  });

  it("gives a path outside the expose rule of the principal one point with the status NOT_FOUND", async () => {
    expect(await pointsOf(["hidden"])).toEqual([pointOf("hidden")]);
  });

  it("gives a call that its signal stops before the interceptors one point with the status ABORTED", async () => {
    expect(await pointsOf(["aborted"])).toEqual([pointOf("aborted")]);
  });

  it("gives the repeat of a keyed call one point too, while the handler runs one time", async () => {
    const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
    server.registerFromRegistry();
    await server.start();
    const before = writes;
    try {
      for (const id of ["1", "2"]) {
        await server.handle({ id, method: pathToMethod(["door", "write"]), payload: {}, metadata: { [IDEMPOTENCY_KEY_METADATA]: "k-1" } });
      }
    } finally {
      await server.stop();
    }
    expect(writes - before).toBe(1);
    expect(await countsOf()).toEqual([{ attributes: { "rpc.system.name": "procedures", "rpc.method": "door.write", "rpc.status_code": "OK" }, count: 2 }]);
  });

  it("gives no point without a tracing interceptor that makes the signals of the API", async () => {
    expect(await pointsOf(["missing", "anonymous", "hidden", "aborted"], [metricsInterceptor().interceptor])).toEqual([]);
  });

  it("gives each request exactly one point, with only keys of low cardinality (a property over mixes of requests)", async () => {
    const kinds = Object.keys(KINDS) as Kind[];
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom(...kinds), { minLength: 1, maxLength: 8 }), async (mix) => {
        const points = await pointsOf(mix);
        await capture.reset();
        // One point for each request: the same multiset of series, in any order
        const sorted = (list: ReadonlyArray<Readonly<Record<string, unknown>>>) => list.map((point) => JSON.stringify(Object.entries(point).sort())).sort();
        expect(sorted(points)).toEqual(sorted(mix.map(pointOf)));
        expect(points.flatMap((point) => Object.keys(point).filter((key) => !ALLOWED.has(key)))).toEqual([]);
      }),
      { seed: seedOf("door-call-metrics"), numRuns: 20 },
    );
  });
});
