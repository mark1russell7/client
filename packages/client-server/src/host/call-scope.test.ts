/**
 * The scope of a call on the HTTP face and the WebSocket face of a host.
 *
 * The context of a procedure comes from the scope of its request: the signal, the deadline (the
 * header `timeout-ms` included), the trace and the identity. A nested call runs in a `call` child of
 * the scope of its parent. The host keeps no second store of these facts.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import * as z from "zod";
import { context, isSpanContextValid, trace, type Context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { service, type Lifecycle, type ServiceBuilder } from "@mark1russell7/service";
import { currentScope } from "@mark1russell7/service/otel";
import type { Scope } from "@mark1russell7/service/scope";
import { fakeProcess } from "@mark1russell7/service/testing";
import { PRINCIPAL, createProcedure, createRegistry, ms, seconds, type ProcedureContext, type ProcedureRegistry } from "@procedures/client";
import { createProcedureHost, LOCAL_LISTENER_KNOBS } from "./index.js";

const READS = { reads: [], writes: [] };
const FACES = ["http", "ws"] as const;
type Face = (typeof FACES)[number];

/** The facts of the scope of one call, as its handler sees them. */
interface Seen {
  readonly scope: Scope;
  readonly kind: string;
  readonly remaining: number;
  readonly traceId: string | undefined;
  readonly principal: string | undefined;
  /** True when the active scope of the service is the scope of the call. */
  readonly active: boolean;
  readonly signal: AbortSignal | undefined;
}

const seen = new Map<string, Seen>();
/** The functions that the handlers call at a step of a test, by the name of the step. */
const steps = new Map<string, () => void>();
const reached = (step: string): Promise<void> => new Promise((resolve) => steps.set(step, resolve));

function look(name: string, ctx: ProcedureContext): void {
  const scope = ctx.scope!;
  const span = scope.trace === undefined ? undefined : trace.getSpanContext(scope.trace as Context);
  seen.set(name, {
    scope,
    kind: scope.kind,
    remaining: scope.remaining(),
    traceId: span !== undefined && isSpanContextValid(span) ? span.traceId : undefined,
    principal: scope.get(PRINCIPAL)?.id,
    active: currentScope() === scope,
    signal: ctx.signal,
  });
}

/** This function waits for the abort of a signal. */
const aborted = (signal: AbortSignal): Promise<void> =>
  new Promise((resolve) => (signal.aborted ? resolve() : signal.addEventListener("abort", () => resolve(), { once: true })));

function registryOf(): ProcedureRegistry {
  const build = (name: string, handler: (ctx: ProcedureContext) => Promise<string>) =>
    createProcedure()
      .path(["scope", name])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects: READS })
      .handler(async (_input: object, ctx: ProcedureContext) => handler(ctx))
      .build();
  return createRegistry({
    name: "call-scope-test",
    procedures: [
      build("outer", async (ctx) => {
        look("outer", ctx);
        await ctx.client!.call(["scope", "inner"] as never, {} as never);
        return "done";
      }),
      build("inner", async (ctx) => {
        look("inner", ctx);
        return "done";
      }),
      build("wait", async (ctx) => {
        look("wait", ctx);
        steps.get("wait")?.();
        await aborted(ctx.scope!.signal);
        steps.get("stopped")?.();
        // The handler gives no answer: the deadline of the drain cuts its call
        return new Promise<never>(() => undefined);
      }),
    ],
  });
}

/** A service with short stages, and a cooperative abort before the end of the drain. */
function serviceOf(name: string): ServiceBuilder {
  return service(name)
    .readiness({ type: "debounce", interval: seconds(5), failAfter: 3, recoverAfter: 1 })
    .liveness({ type: "window", failAfter: seconds(45) })
    .startup(seconds(10))
    .phase("stop intake", ms(200))
    .phase("drain", ms(1000))
    .phase("close transports", ms(500))
    .phase("stop the poller", ms(100))
    .cooperativeWindow(ms(500))
    .onRepeatSignal("ignore");
}

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
const lives: Lifecycle[] = [];

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(async () => {
  for (const life of lives.splice(0)) {
    await life.shutdown("the test ended");
    await life.done;
  }
  seen.clear();
  steps.clear();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** What the caller of a call gets. */
interface Answer {
  readonly payload: unknown;
  readonly code: string | undefined;
}

/** The host under `run()`, and a function that calls a procedure on a face with a trace and a time. */
async function runHost(name: string): Promise<{ life: Lifecycle; call: (face: Face, procedure: string, headers: Record<string, string>) => Promise<Answer> }> {
  const host = createProcedureHost({
    name,
    registry: registryOf(),
    serverOptions: { authenticate: async () => ({ id: "caller-1", via: "token" }) },
    faces: { http: true, ws: true },
    listen: [{ port: 0, knobs: LOCAL_LISTENER_KNOBS }],
  });
  const life = await host.declare(serviceOf(name)).run({ process: fakeProcess() });
  lives.push(life);
  const address = (type: string): string => host.info.endpoints().find((endpoint) => endpoint.type === type)!.address;
  const faces: Record<Face, (procedure: string, headers: Record<string, string>) => Promise<Answer>> = {
    http: async (procedure, headers) => {
      const response = await fetch(`${address("http")}/scope/${procedure}`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: "{}",
      });
      const body = (await response.json()) as { code?: string } | string;
      return { payload: body, code: typeof body === "object" ? body.code : undefined };
    },
    ws: (procedure, headers) =>
      new Promise((resolve, reject) => {
        const socket = new WebSocket(address("websocket"));
        socket.addEventListener("error", () => reject(new Error("the socket failed")));
        socket.addEventListener("open", () =>
          socket.send(JSON.stringify({ type: "request", id: "1", method: { service: "scope", operation: procedure }, payload: {}, metadata: headers })),
        );
        socket.addEventListener("message", (event) => {
          const frame = JSON.parse(String(event.data)) as { id?: string; type: string; payload?: unknown; status?: { code?: string }; error?: { code?: string } };
          if (frame.id !== "1") return;
          socket.close();
          resolve({ payload: frame.payload, code: frame.error?.code ?? frame.status?.code });
        });
      }),
  };
  return { life, call: (face, procedure, headers) => faces[face](procedure, headers) };
}

const TRACE_ID = "4bf92f3577b34da6a3ce929d0e0e4736";
const TRACEPARENT = `00-${TRACE_ID}-00f067aa0ba902b7-01`;

describe.each(FACES)("the scope of a call on the face %s", (face) => {
  it("gives the trace, the deadline and the identity to the procedure and to its nested call", async () => {
    const { call } = await runHost(`scope-${face}`);
    const answer = await call(face, "outer", { traceparent: TRACEPARENT, "timeout-ms": "30000" });
    expect(answer.payload).toBe("done");

    const outer = seen.get("outer")!;
    const inner = seen.get("inner")!;
    for (const each of [outer, inner]) {
      expect(each.kind).toBe("call");
      expect(each.traceId).toBe(TRACE_ID);
      expect(each.remaining).toBeGreaterThan(20_000);
      expect(each.remaining).toBeLessThanOrEqual(30_000);
      expect(each.principal).toBe("caller-1");
      expect(each.active).toBe(true);
    }
    // The nested call is a call child of the scope of its parent
    expect(inner.scope.parent).toBe(outer.scope);
    // The scope of the call is in the scope of the request
    const kinds: string[] = [];
    for (let at: Scope | null = outer.scope; at !== null; at = at.parent) kinds.push(at.kind);
    expect(kinds).toContain("request");
    // Each scope closes at the end of its call
    expect(inner.scope.closed).toBe(true);
    expect(outer.scope.closed).toBe(true);
  }, 20_000);

  it("ends the call with TIMEOUT when the time of the header timeout-ms passes", async () => {
    const { call } = await runHost(`scope-timeout-${face}`);
    const answer = await call(face, "wait", { "timeout-ms": "150" });
    expect(answer.code).toBe("TIMEOUT");
    expect(seen.get("wait")!.scope.signal.aborted).toBe(true);
    expect((seen.get("wait")!.scope.signal.reason as Error).name).toBe("TimeoutError");
  }, 20_000);

  it("aborts the scope of the request at the drain", async () => {
    const { life, call } = await runHost(`scope-drain-${face}`);
    const waits = reached("wait");
    const stopped = reached("stopped");
    const answer = call(face, "wait", {});
    await waits;
    const { scope, signal } = seen.get("wait")!;
    let request: Scope = scope;
    while (request.kind !== "request") request = request.parent!;
    expect(request.signal.aborted).toBe(false);

    const exited = life.shutdown("the test stops the host");
    await stopped;
    expect(request.signal.aborted).toBe(true);
    expect(signal!.aborted).toBe(true);
    expect((await answer).code).toBe("UNAVAILABLE");
    await exited;
  }, 20_000);
});
