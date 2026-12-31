/**
 * The first call that asks for a narrower capability loads the rules of the narrowing. These tests
 * hold that load and make it fail: no call runs with the wide capability of its host.
 */

import { ROOT_CONTEXT, context, createContextKey, type Context, type ContextManager } from "@opentelemetry/api";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as z from "zod";
import type * as CallMetrics from "../tracing/call-metrics.js";
import type { Interceptor, invokeProcedure as invokeFunction } from "./invoke.js";
import type { AnyProcedure } from "./types.js";

const MARK = createContextKey("mark");

/** The context manager of a browser: a context ends with the synchronous part of its function. */
class SyncContexts implements ContextManager {
  private current: Context = ROOT_CONTEXT;
  active(): Context {
    return this.current;
  }
  with<A extends unknown[], F extends (...args: A) => ReturnType<F>>(next: Context, fn: F, self?: ThisParameterType<F>, ...args: A): ReturnType<F> {
    const before = this.current;
    this.current = next;
    try {
      return fn.call(self as ThisParameterType<F>, ...args);
    } finally {
      this.current = before;
    }
  }
  bind<T>(_context: Context, target: T): T {
    return target;
  }
  enable(): this {
    return this;
  }
  disable(): this {
    return this;
  }
}

describe("the first narrowed call loads the rules of the narrowing", () => {
  let invokeProcedure: typeof invokeFunction;
  let write: AnyProcedure;
  let runs: number;
  let loads: number;
  let open: () => void;
  let failing: boolean;
  /** The calls that the metric `rpc.server.call.duration` counts: the name, the error and the mark of the context. */
  let served: unknown[][];
  let tracing: Interceptor;

  beforeEach(async () => {
    vi.resetModules();
    runs = 0;
    loads = 0;
    failing = false;
    served = [];
    vi.doMock("../tracing/call-metrics.js", async (original) => ({
      ...(await original<typeof CallMetrics>()),
      recordServedCall: (...[method, , error, from]: Parameters<typeof CallMetrics.recordServedCall>) => void served.push([method, String(error), from.getValue(MARK)]),
    }));
    const gate = new Promise<void>((resolve) => (open = resolve));
    vi.doMock("./narrowing.js", async (original) => {
      loads++;
      await gate;
      if (failing) throw new Error("the chunk is not on the server");
      return original();
    });
    const { createProcedure } = await import("./define.js");
    ({ invokeProcedure } = await import("./invoke.js"));
    tracing = (await import("./interceptors.js")).tracingInterceptor({ onSpan: () => {} });
    write = createProcedure()
      .path(["notes", "write"])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects: { reads: [], writes: ["fs"] } })
      .handler(async () => {
        runs++;
        return "written";
      })
      .build();
  });

  afterEach(() => {
    vi.doUnmock("./narrowing.js");
    vi.doUnmock("../tracing/call-metrics.js");
    vi.resetModules();
    context.disable();
  });

  /** A narrowing that permits no write. */
  const NO_WRITES = { effects: { writes: [] } };

  it("does not load them for a call that asks for no narrowing", async () => {
    await expect(invokeProcedure(write, {}, { metadata: { other: 1 } })).resolves.toMatchObject({ kind: "value", value: "written" });
    expect(loads).toBe(0);
  });

  it.each([
    ["the option narrow", { narrow: NO_WRITES }],
    ["the key of the metadata", { metadata: { "procedure-narrowing": NO_WRITES } }],
    ["the key as JSON text", { metadata: { "procedure-narrowing": JSON.stringify(NO_WRITES) } }],
  ])("holds the call with %s until the load ends, then refuses it", async (_name, options) => {
    const refusals = [invokeProcedure(write, {}, options), invokeProcedure(write, {}, options)].map((call) => expect(call).rejects.toMatchObject({ code: "FORBIDDEN", reason: "effects-exceeded" }));
    await vi.waitFor(() => expect(loads).toBe(1));
    expect(runs).toBe(0);
    open();
    await Promise.all(refusals);
    expect(runs).toBe(0);
    expect(loads).toBe(1);
  });

  it("does not run the call when the load fails", async () => {
    failing = true;
    open();
    await expect(invokeProcedure(write, {}, { narrow: NO_WRITES })).rejects.toThrow();
    // Also a narrowing that permits the call does not run without its rules
    await expect(invokeProcedure(write, {}, { narrow: { effects: { writes: ["fs"] } } })).rejects.toThrow();
    expect(runs).toBe(0);
  });

  it("counts a call of the host whose rules do not load, in the context of its caller", async () => {
    context.setGlobalContextManager(new SyncContexts());
    failing = true;
    open();
    const call = (options: object): Promise<unknown> => context.with(ROOT_CONTEXT.setValue(MARK, "caller"), () => invokeProcedure(write, {}, { narrow: NO_WRITES, ...options }));
    await expect(call({ interceptors: [tracing] })).rejects.toThrow();
    expect(served).toEqual([["notes.write", expect.stringContaining("Error"), "caller"]]);
    // A call with no tracing is not a call that the host counts
    await expect(call({})).rejects.toThrow();
    expect(served).toHaveLength(1);
    expect(runs).toBe(0);
  });

  it("keeps the trace context of the caller over the load, in a browser with no asynchronous context", async () => {
    context.setGlobalContextManager(new SyncContexts());
    open();
    const seen: unknown[] = [];
    const options = {
      narrow: { effects: { writes: ["fs"] } },
      interceptors: [
        (_invocation: unknown, next: () => Promise<never>) => {
          seen.push(context.active().getValue(MARK));
          return next();
        },
      ],
    };
    await context.with(ROOT_CONTEXT.setValue(MARK, "caller"), () => invokeProcedure(write, {}, options as never));
    expect(seen).toEqual(["caller"]);
    expect(runs).toBe(1);
  });
});
