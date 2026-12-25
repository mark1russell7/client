/** An interceptor that sees each failure of a call: the error of a value, and the error of a step of a stream. */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { trace } from "@opentelemetry/api";
import { startNodeTelemetry } from "@mark1russell7/otel-ts/node";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { defineProcedure } from "./define.js";
import { outputSchema } from "./core/schemas.js";
import { invokePath, outputItems, outputValue, type Interceptor, type ProcedureOutput } from "./invoke.js";
import { tracingInterceptor } from "./interceptors.js";
import { ProcedureRegistry } from "./registry.js";
import type { AnyProcedure } from "./types.js";
import { watchFailure } from "./watch-failure.js";

const any = outputSchema<unknown>();
const broken = new Error("broken");
/** The calls of the `finally` of the stream. */
let closed = 0;

const registry = new ProcedureRegistry();
const add = (path: string[], handler: () => unknown): void => registry.register(defineProcedure({ path, input: any, output: any, handler }) as AnyProcedure);
add(["w", "value"], () => 1);
add(["w", "fails"], () => {
  throw broken;
});
add(["w", "stream"], async function* () {
  try {
    yield 1;
    yield 2;
    throw broken;
  } finally {
    closed++;
  }
});

const capture = captureTelemetry({ sdk: "external" });
let telemetry: ReturnType<typeof startNodeTelemetry> | undefined;
beforeAll(() => {
  telemetry = startNodeTelemetry({ enabled: true, stopOnSignals: false, env: {}, traceExporter: capture.spanExporter, logExporter: capture.logExporter, metricReaders: [capture.metricReader] });
});
afterEach(async () => {
  closed = 0;
  await capture.reset();
});
afterAll(async () => {
  await telemetry?.shutdown();
});

/** This function calls a procedure with a watcher, and gives the output and the errors that the watcher got. */
async function watched(name: string, extra: readonly Interceptor[] = [], failed: (error: unknown) => void = () => undefined) {
  const errors: unknown[] = [];
  const watcher: Interceptor = (_invocation, next) =>
    watchFailure(next, (error) => {
      errors.push(error);
      failed(error);
    });
  const output = invokePath(["w", name], {}, { registry, interceptors: [...extra, watcher] });
  return { errors, output };
}

/** This function reads each item until the end or the error. */
async function read(output: ProcedureOutput<unknown>): Promise<{ items: unknown[]; error: unknown }> {
  const items: unknown[] = [];
  try {
    for await (const item of outputItems(output)) items.push(item);
    return { items, error: undefined };
  } catch (error) {
    return { items, error };
  }
}

describe("watchFailure", () => {
  it("gives a value and tells no failure", async () => {
    const { errors, output } = await watched("value");
    expect([await outputValue(await output), errors]).toEqual([1, []]);
  });

  it("tells the failure of a call, and the caller gets the error too", async () => {
    const { errors, output } = await watched("fails");
    const error = await output.then(() => undefined, (thrown: unknown) => thrown);
    expect(errors).toEqual([error]);
    expect(String(error)).toContain("broken");
  });

  it("tells the failure of a stream after its first items one time, and the reader gets the error too", async () => {
    const { errors, output } = await watched("stream");
    const { items, error } = await read(await output);
    expect(items).toEqual([1, 2]);
    expect(errors).toEqual([error]);
    expect(String(error)).toContain("broken");
  });

  it("sees more than a catch around next(), which sees no failure of the stream", async () => {
    const caught: unknown[] = [];
    const plain: Interceptor = async (_invocation, next) => {
      try {
        return await next();
      } catch (error) {
        caught.push(error);
        throw error;
      }
    };
    const { errors, output } = await watched("stream", [plain]);
    await read(await output);
    expect([caught.length, errors.length]).toEqual([0, 1]);
  });

  it("closes the source when the reader stops, and tells no failure", async () => {
    const { errors, output } = await watched("stream");
    for await (const item of outputItems(await output)) {
      expect(item).toBe(1);
      break;
    }
    expect([closed, errors]).toEqual([1, []]);
  });

  it("gives each close and each thrown error to the source", async () => {
    const calls: unknown[] = [];
    const source = {
      next: async () => ({ done: true as const, value: undefined }),
      return: async (value: unknown) => {
        calls.push(["return", value]);
        return { done: true as const, value: undefined };
      },
      throw: async (error: unknown) => {
        calls.push(["throw", error]);
        throw error;
      },
    } as unknown as AsyncGenerator<number, void, undefined>;
    const failures: unknown[] = [];
    const output = await watchFailure(async () => ({ kind: "stream", items: source }), (error) => failures.push(error));
    const { items } = output as Extract<typeof output, { kind: "stream" }>;
    await items.return();
    await items[Symbol.asyncDispose]();
    await expect(items.throw(broken)).rejects.toBe(broken);
    expect([calls, failures]).toEqual([[["return", undefined], ["return", undefined], ["throw", broken]], [broken]]);
  });

  it("runs before the span of the call ends, so the watcher can write to the span", async () => {
    const tracing = tracingInterceptor({ onSpan: () => undefined });
    // The watcher keeps the span of the call from the start, because a step of the stream has the context of its reader.
    let span = trace.getActiveSpan();
    const keep: Interceptor = (_invocation, next) => {
      span = trace.getActiveSpan();
      return next();
    };
    const { output } = await watched("stream", [tracing, keep], () => span?.setAttribute("test.failed", true));
    await read(await output);
    const spans = (await capture.spans()).filter(({ attributes }) => attributes["test.failed"] === true);
    expect(spans.map(({ name }) => name)).toEqual(["w.stream"]);
  });
});
