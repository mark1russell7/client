/** The scope of a call: the helpers of `call-scope.ts` and the scope of an invocation. */

import { describe, expect, it, vi } from "vitest";
import * as z from "zod";
import { ROOT_CONTEXT, trace, type Context } from "@opentelemetry/api";
import { rootScope, type Scope } from "@mark1russell7/service/scope";
import { currentScope } from "@mark1russell7/service/otel";
import { PRINCIPAL, asScope, contextOfScope, deadlinePassed, endScope, follow, requestCallContext, requestEntry, withActiveScope } from "./call-scope.js";
import { InvocationError, invokeProcedure } from "./procedures/invoke.js";
import { createProcedure, createRegistry } from "./index.js";
import type { ProcedureContext } from "./procedures/types.js";

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const traced = (id: string): Context => trace.setSpanContext(ROOT_CONTEXT, { traceId: id, spanId: "00f067aa0ba902b7", traceFlags: 1 });

/** The scope of a request in a new service, with its options. */
function requestOf(options: { timeout?: number; trace?: unknown } = {}): Scope {
  return rootScope({ kind: "service", name: "test" }).entry("request", "POST /api", { trace: options.trace, identity: { id: "caller-1", via: "session" }, timeout: options.timeout });
}

/** A registry with a procedure that calls another one, and the contexts that the two handlers got. */
function nested(): { run: (scope: Scope | undefined, options?: { signal?: AbortSignal; deadline?: number }) => Promise<unknown>; seen: ProcedureContext[] } {
  const seen: ProcedureContext[] = [];
  const inner = createProcedure()
    .path(["scope", "inner"])
    .input(z.object({}))
    .output(z.string())
    .handler(async (_input: object, ctx: ProcedureContext) => {
      seen.push(ctx);
      return "inner";
    })
    .build();
  const outer = createProcedure()
    .path(["scope", "outer"])
    .input(z.object({}))
    .output(z.string())
    .handler(async (_input: object, ctx: ProcedureContext) => {
      seen.push(ctx);
      return ctx.client!.call(["scope", "inner"] as never, {} as never) as Promise<string>;
    })
    .build();
  const registry = createRegistry({ name: "call-scope-unit", procedures: [inner, outer] });
  return {
    seen,
    run: (scope, options = {}) =>
      invokeProcedure(outer, {}, {
        registry,
        scope,
        signal: options.signal ?? scope?.signal,
        principal: { id: "caller-1", via: "token" },
        ...(options.deadline !== undefined ? { capability: { deadline: options.deadline } } : {}),
      }),
  };
}

describe("the scope of an invocation", () => {
  it("has a TimeoutError as its reason when the timer of an interceptor ends the call first", () => {
    const scope = requestOf({ timeout: 60_000 }).child("call", "test");
    const timer = new AbortController();
    follow(scope, timer.signal);
    timer.abort(new InvocationError("TIMEOUT", "The call took too long.", ["test"]));
    expect(scope.signal.reason).toMatchObject({ name: "TimeoutError", message: "The call took too long." });
    expect(deadlinePassed(scope)).toBe(true);

    // Another reason stays as it is
    const cancelled = requestOf().child("call", "test");
    const reason = new InvocationError("ABORTED", "The caller left.", ["test"]);
    follow(cancelled, AbortSignal.abort(reason));
    expect(cancelled.signal.reason).toBe(reason);
    expect(deadlinePassed(cancelled)).toBe(false);
  });

  it("adds no listener to a signal that a scope above follows, and the abort still arrives with its reason", () => {
    const signal = new AbortController();
    const added = vi.spyOn(signal.signal, "addEventListener");
    const outer = requestOf({ timeout: 60_000 }).child("call", "outer");
    follow(outer, signal.signal);
    const inner = outer.child("call", "inner").child("call", "innermost");
    follow(inner, signal.signal);
    expect(added).toHaveBeenCalledTimes(1);
    // A signal that no scope above follows gets its own listener
    const own = new AbortController();
    const other = outer.child("call", "other");
    follow(other, own.signal);
    own.abort(new Error("only the other"));
    expect([other.signal.aborted, inner.signal.aborted]).toEqual([true, false]);
    signal.abort(new InvocationError("TIMEOUT", "The call took too long.", ["test"]));
    expect(inner.signal.reason).toMatchObject({ name: "TimeoutError", message: "The call took too long." });
    expect(deadlinePassed(inner)).toBe(true);
  });

  it("follows a signal again after the scope that followed it closed", async () => {
    const signal = new AbortController();
    const request = requestOf();
    const first = request.child("call", "first");
    follow(first, signal.signal);
    await first.close();
    const second = request.child("call", "second");
    follow(second, signal.signal);
    signal.abort(new Error("the caller left"));
    expect(second.signal.aborted).toBe(true);
    expect(request.signal.aborted).toBe(false);
  });

  it("closes the scope of a call at its value, at each kind of error, and at the end of its stream", async () => {
    const request = requestOf();
    const scopes: Scope[] = [];
    const items = async function* (): AsyncGenerator<number> {
      yield 1;
      yield 2;
    };
    const handlers: Record<string, (ctx: ProcedureContext) => unknown> = {
      value: () => 1,
      throws: () => {
        throw new Error("at once");
      },
      rejects: () => Promise.reject(new Error("later")),
      output: () => "no number",
      stream: () => items(),
    };
    const call = (name: string, input: unknown = {}, output: z.ZodType = z.number()) =>
      invokeProcedure(
        {
          path: ["scope", name],
          input: z.object({}),
          output,
          metadata: {},
          handler: async (_input: unknown, ctx: ProcedureContext) => {
            scopes.push(ctx.scope!);
            return handlers[name]!(ctx);
          },
        },
        input,
        { scope: request },
      );
    const closed = () => scopes.at(-1)!.closed;
    expect(await call("value")).toEqual({ kind: "value", value: 1 });
    expect(closed()).toBe(true);
    // An asynchronous schema of the output: the scope closes after its wait
    let during: boolean | undefined;
    await call("value", {}, z.number().refine(async () => ((during = closed()), true)));
    expect([during, closed()]).toEqual([false, true]);
    for (const name of ["throws", "rejects", "output"]) {
      await expect(call(name)).rejects.toThrow();
      expect(closed(), name).toBe(true);
    }
    // A refused input: no handler ran, and no scope stays open
    await expect(call("value", 5)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });

    const stream = await call("stream");
    if (stream.kind !== "stream") throw new Error("expected a stream");
    expect(await stream.items.next()).toEqual({ done: false, value: 1 });
    expect(closed()).toBe(false);
    expect([(await stream.items.next()).value, (await stream.items.next()).done]).toEqual([2, true]);
    expect(closed()).toBe(true);
    // A reader that leaves before the first item
    const left = await call("stream");
    if (left.kind !== "stream") throw new Error("expected a stream");
    expect(closed()).toBe(false);
    await left.items.return(undefined);
    expect(closed()).toBe(true);
    await request.close();
  });

  it("runs each call in a call child of the scope of its parent, and closes it at the end", async () => {
    const request = requestOf({ timeout: 60_000, trace: traced(TRACE_ID) });
    const { run, seen } = nested();
    await run(request);
    const [outer, inner] = seen.map((ctx) => ctx.scope!);
    expect([outer!.kind, outer!.name, inner!.kind, inner!.name]).toEqual(["call", "scope.outer", "call", "scope.inner"]);
    expect(outer!.parent).toBe(request);
    expect(inner!.parent).toBe(outer);
    expect(inner!.trace).toBe(request.trace);
    expect(inner!.identity).toEqual({ id: "caller-1", via: "session" });
    expect(inner!.get(PRINCIPAL)).toEqual({ id: "caller-1", via: "token" });
    expect([outer!.closed, inner!.closed, request.closed]).toEqual([true, true, false]);
    await request.close();
  });

  it("gives a narrower deadline of the capability to the scope", async () => {
    const request = requestOf({ timeout: 60_000 });
    const { run, seen } = nested();
    let remaining = Number.NaN;
    seen.push = (ctx) => {
      remaining = ctx.scope!.remaining();
      return 0;
    };
    await run(request, { deadline: Date.now() + 5000 });
    expect(remaining).toBeGreaterThan(1000);
    expect(remaining).toBeLessThanOrEqual(5000);
    await request.close();
  });

  it("gives no scope to a call without a request, as before", async () => {
    const { run, seen } = nested();
    expect(await run(undefined)).toEqual({ kind: "value", value: "inner" });
    expect(seen.map((ctx) => ctx.scope)).toEqual([undefined, undefined]);
  });

  it("refuses a call of a scope that ended: TIMEOUT after its deadline, else ABORTED", async () => {
    const late = requestOf({ timeout: 0 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(deadlinePassed(late)).toBe(true);
    await expect(nested().run(late)).rejects.toMatchObject({ code: "TIMEOUT" });
    const stopped = requestOf();
    stopped.abort(new Error("the caller left"));
    expect(deadlinePassed(stopped)).toBe(false);
    await expect(nested().run(stopped)).rejects.toMatchObject({ code: "ABORTED" });
  });
});

describe("the helpers of the call scope", () => {
  it("shares the active scope with the entry /otel of the service", () => {
    const scope = requestOf();
    const held = withActiveScope(ROOT_CONTEXT, scope);
    expect(contextOfScope(undefined)).toBeDefined();
    // The keys of a context are symbols of the global registry, so the two packages read one key
    expect(held.getValue(Symbol.for("@mark1russell7/service/scope"))).toBe(scope);
    expect(currentScope()).toBeUndefined();
  });

  it("reads the trace of the headers of a request", () => {
    const from = requestCallContext.trace({ traceparent: `00-${TRACE_ID}-00f067aa0ba902b7-01` }, false) as Context;
    expect(trace.getSpanContext(from)?.traceId).toBe(TRACE_ID);
    const headers = requestCallContext.headers(requestOf({ trace: from, timeout: 60_000 }));
    expect(headers["traceparent"]).toContain(TRACE_ID);
    expect(Number(headers["timeout-ms"])).toBeGreaterThan(50_000);
  });

  it("makes the entry of a frame next to the scope of its connection, with its own trace and time", async () => {
    const connection = requestOf({ timeout: 60_000, trace: traced(TRACE_ID) });
    const own = traced("0af7651916cd43dd8448eb211c80319c");
    const frame = requestEntry(connection, "scope.outer", { trace: own, metadata: { "timeout-ms": "1000" } });
    expect(frame.kind).toBe("request");
    expect(frame.parent).toBe(connection.parent);
    expect(frame.trace).toBe(own);
    expect(frame.identity).toEqual({ id: "caller-1", via: "session" });
    expect(frame.remaining()).toBeLessThanOrEqual(1000);
    // Without its own time, the deadline of the connection stays
    const second = requestEntry(connection, "scope.outer", { trace: own });
    expect(second.remaining()).toBeLessThanOrEqual(60_000);
    follow(frame, connection.signal);
    connection.abort(new Error("the socket closed"));
    expect(frame.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
    await Promise.all([frame.close(), second.close(), connection.close()]);
  });

  it("gives the error of a resource to the reporter, and to the close of the parent without one", async () => {
    const request = requestOf();
    const reported: unknown[] = [];
    const first = request.child("call", "first");
    first.defer(() => Promise.reject(new Error("first")));
    endScope(first, (error) => reported.push(error));
    const second = request.child("call", "second");
    second.defer(() => Promise.reject(new Error("second")));
    endScope(second);
    await new Promise((resolve) => setImmediate(resolve));
    expect(String(reported[0])).toContain("first");
    await expect(request.close()).rejects.toMatchObject({ message: expect.stringContaining("POST /api") });
  });

  it("does not take the function next of a framework for a scope", () => {
    expect(asScope(() => undefined)).toBeUndefined();
    expect(asScope(undefined)).toBeUndefined();
    const scope = requestOf();
    expect(asScope(scope)).toBe(scope);
  });
});
