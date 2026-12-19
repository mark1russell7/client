/**
 * The status of the span of a served call (the rule of OpenTelemetry for a server span): an error
 * of the caller, a code of the HTTP class 4xx, leaves the status unset. An error of the server, or
 * an error with no 4xx code, gives the status of an error. Each failed span keeps the code of the
 * error in its attributes, and its exception event. A nested call and a client call keep the status
 * of an error for each failure.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import type { ReadableSpan } from "@opentelemetry/sdk-trace";
import { Client } from "../client/client.js";
import type { Message, ResponseItem, Transport } from "../client/types.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { ProcedureServer } from "../server/procedure-server.js";
import { pathToMethod } from "../server/method.js";
import { isCallerErrorCode, KNOWN_ERROR_CODES } from "../client/errors/known-codes.js";
import type { ErrorCode } from "../client/errors/codes.js";
import { errorCodeToHTTPStatus } from "../client/errors/http-errors.js";

const READS = { effects: { reads: [], writes: [] } };

const registry = createRegistry({
  name: "server-span-status",
  procedures: [
    createProcedure()
      .path(["test", "fails"])
      .input(z.object({ code: z.string().optional() }))
      .output(z.number())
      .meta(READS)
      .handler(async ({ code }) => {
        throw code === undefined ? new RangeError("out of range") : Object.assign(new Error(`failed with ${code}`), { code });
      })
      .build(),
    createProcedure()
      .path(["test", "outer"])
      .input(z.object({ code: z.string() }))
      .output(z.number())
      .meta({ ...READS, calls: ["test.fails"] })
      .handler(async ({ code }, ctx) => ctx.client.call(["test", "fails"], { code }) as Promise<number>)
      .build(),
  ],
});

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

/** This function sends one call to a server with a tracing interceptor, and gives the spans of the call. */
async function spansOfCall(operation: string, payload: unknown): Promise<readonly ReadableSpan[]> {
  const server = new ProcedureServer({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] });
  server.registerFromRegistry();
  await server.start();
  try {
    await server.handle({ id: "1", method: pathToMethod(["test", operation]), payload, metadata: {} });
  } finally {
    await server.stop();
  }
  return capture.spans();
}

/** This function gives the one span of `kind` in `spans` */
function only(spans: readonly ReadableSpan[], kind: SpanKind): ReadableSpan {
  const found = spans.filter((span) => span.kind === kind);
  expect(found).toHaveLength(1);
  return found[0]!;
}

describe("the status of the span of a served call", () => {
  it.each(["VALIDATION_ERROR", "FORBIDDEN", "NOT_FOUND", "UNPROCESSABLE_ENTITY", "RATE_LIMITED"])("leaves the status unset for the caller error %s, and keeps its code", async (code) => {
    const host = only(await spansOfCall("fails", { code }), SpanKind.SERVER);
    expect(host.status.code).toBe(SpanStatusCode.UNSET);
    expect(host.attributes).toMatchObject({ "error.type": code, "rpc.status_code": code, "procedure.error.code": code });
    expect(host.events.map((event) => event.name)).toContain("exception");
  });

  it.each(["INTERNAL_ERROR", "UNAVAILABLE", "TIMEOUT", "a_code_of_an_application"])("gives the server error %s the status of an error", async (code) => {
    const host = only(await spansOfCall("fails", { code }), SpanKind.SERVER);
    expect(host.status.code).toBe(SpanStatusCode.ERROR);
    expect(host.attributes).toMatchObject({ "error.type": code, "rpc.status_code": code });
  });

  it("gives a thrown error with no code the status of an error", async () => {
    const host = only(await spansOfCall("fails", {}), SpanKind.SERVER);
    expect(host.status.code).toBe(SpanStatusCode.ERROR);
    expect(host.attributes["error.type"]).toBe("RangeError");
  });

  it("gives a nested call with a caller error the status of an error: the server made the bad call", async () => {
    const spans = await spansOfCall("outer", { code: "VALIDATION_ERROR" });
    const nested = only(spans, SpanKind.INTERNAL);
    expect(nested.status.code).toBe(SpanStatusCode.ERROR);
    expect(nested.attributes["error.type"]).toBe("VALIDATION_ERROR");
  });
});

describe("the status of the span of a client call", () => {
  it("gives a caller error the status of an error", async () => {
    const transport: Transport = {
      name: "test",
      send: (async function* (message: Message<unknown>): AsyncGenerator<ResponseItem<unknown>> {
        yield { id: message.id, status: { type: "error", code: "VALIDATION_ERROR", message: "bad input", retryable: false }, payload: null, metadata: {} };
      }) as Transport["send"],
      close: async () => undefined,
    };
    await expect(new Client(transport).call({ service: "test", operation: "fails" }, {})).rejects.toThrow();
    const call = only(await capture.spans(), SpanKind.CLIENT);
    expect(call.status.code).toBe(SpanStatusCode.ERROR);
    expect(call.attributes["error.type"]).toBe("VALIDATION_ERROR");
  });
});

describe("isCallerErrorCode", () => {
  it("is true for a code of the HTTP class 4xx, and false for a 5xx code or an unknown code", () => {
    for (const code of ["VALIDATION_ERROR", "FORBIDDEN", "NOT_FOUND", "UNAUTHORIZED", "CONFLICT", "BAD_REQUEST", "ABORTED"]) expect(isCallerErrorCode(code), code).toBe(true);
    for (const code of ["INTERNAL_ERROR", "HANDLER_ERROR", "UNAVAILABLE", "TIMEOUT", "OUTPUT_VALIDATION_ERROR", "invalid_argument", ""]) expect(isCallerErrorCode(code), code).toBe(false);
  });

  // The server engine cannot import `http-errors.ts`, so the two functions are apart
  it("agrees with errorCodeToHTTPStatus for each known code", () => {
    const is4xx = (code: string): boolean => {
      const status: number = errorCodeToHTTPStatus(code as ErrorCode);
      return status >= 400 && status < 500;
    };
    expect([...KNOWN_ERROR_CODES].filter(isCallerErrorCode)).toEqual([...KNOWN_ERROR_CODES].filter(is4xx));
  });
});
