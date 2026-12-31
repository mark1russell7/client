/**
 * The work that a call does for its nested calls. A handler that calls no other procedure pays for no
 * copy of the options, no second view of the bus and no span of an API without an SDK. The tests count the work, so they
 * give the same result on each computer. The last test counts the bytes of a step of `client.chain` in a new process: a
 * count of bytes does not depend on the load of the computer. The bytes of a real host are in the heap mode of
 * `scripts/server-request.ts`.
 */

import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { trace } from "@opentelemetry/api";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { CHAIN_HEAP_FLAGS, CHAIN_HEAP_LIMIT, CHAIN_HEAP_NODE, type ChainStepHeap } from "../../bench/chain-step-heap-limit.js";
import { createEventBus, withEventBusSignal } from "../events/bus.js";
import { tracingInterceptor, type InvocationSpan } from "./interceptors.js";
import { invokePath, outputValue, type InvokeOptions } from "./invoke.js";
import { createRegistry } from "./module.js";
import type { AnyProcedure, ProcedureContext } from "./types.js";

const contexts: ProcedureContext[] = [];

/** A leaf, and a caller that calls the leaf `input.count` times. */
function registryOf() {
  const leaf: AnyProcedure = { path: ["t", "leaf"], input: z.object({}), output: z.number(), metadata: {}, handler: async (_input: unknown, ctx: ProcedureContext) => contexts.push(ctx) };
  const caller: AnyProcedure = {
    path: ["t", "caller"],
    input: z.object({ count: z.number() }),
    output: z.number(),
    metadata: {},
    handler: async (input: { count: number }, ctx: ProcedureContext) => {
      contexts.push(ctx);
      for (let index = 0; index < input.count; index++) await ctx.client.call(["t", "leaf"], {});
      return input.count;
    },
  };
  return createRegistry({ name: "t", procedures: [leaf, caller] });
}

/** These options count each copy of themselves: a spread reads the keys of the object. */
function counted(options: InvokeOptions): { options: InvokeOptions; copies: () => number } {
  let copies = 0;
  const proxy = new Proxy(options, {
    ownKeys(target) {
      copies++;
      return Reflect.ownKeys(target);
    },
  });
  return { options: proxy, copies: () => copies };
}

const call = async (path: string[], input: unknown, options: InvokeOptions): Promise<unknown> => outputValue(await invokePath(path, input, options), path);

afterEach(() => {
  contexts.length = 0;
  vi.restoreAllMocks();
});

describe("the options of a call", () => {
  const host = (interceptors: InvokeOptions["interceptors"]) =>
    counted({ registry: registryOf(), metadata: { a: 1 }, signal: new AbortController().signal, interceptors });

  it("are not copied for a handler that calls no procedure, also with two interceptors that change the metadata", async () => {
    const spans = tracingInterceptor({ onSpan: () => undefined });
    const { options, copies } = host([spans, (_invocation, next) => next({ metadata: { b: 2 } })]);
    expect(await call(["t", "leaf"], {}, options)).toBe(1);
    expect(contexts[0]!.metadata).toEqual({ b: 2 });
    expect(copies()).toBe(0);
  });

  it("are copied one time for all the nested calls of a handler", async () => {
    const { options, copies } = host([]);
    expect(await call(["t", "caller"], { count: 5 }, options)).toBe(5);
    expect(copies()).toBe(1);
  });

  it("take the signal, the metadata and the capability that an interceptor gave to the nested calls", async () => {
    const signal = new AbortController().signal;
    const { options } = host([(invocation, next) => (invocation.depth === 0 ? next({ signal, metadata: { b: 2 }, capability: { timeoutMs: 60_000 } }) : next())]);
    await call(["t", "caller"], { count: 1 }, options);
    const [caller, leaf] = contexts;
    expect(leaf!.signal).toBe(signal);
    expect(leaf!.metadata).toEqual({ b: 2 });
    expect(leaf!.capability).toBe(caller!.capability);
    expect(leaf!.invocation!.parent).toBe(caller!.invocation);
  });
});

describe("the bus of a call with a signal", () => {
  it("is one view for the call and its nested calls", async () => {
    await call(["t", "caller"], { count: 2 }, { registry: registryOf(), bus: createEventBus(), signal: new AbortController().signal });
    const [caller, first, second] = contexts;
    expect(first!.bus).toBe(caller!.bus);
    expect(second!.bus).toBe(caller!.bus);
  });

  it("ends the waits with the newest signal, and a view of the same signal comes back as it is", async () => {
    const bus = createEventBus();
    const outer = new AbortController();
    const inner = new AbortController();
    const view = withEventBusSignal(bus, outer.signal);
    expect(withEventBusSignal(view, outer.signal)).toBe(view);
    const nested = withEventBusSignal(view, inner.signal);
    expect(nested).not.toBe(view);
    const wait = Promise.resolve(nested.once("a")).then(() => "event", () => "stopped");
    inner.abort();
    expect(await wait).toBe("stopped");
    expect(outer.signal.aborted).toBe(false);
  });
});

describe("the spans of the API", () => {
  const spans: InvocationSpan[] = [];
  const interceptors = [tracingInterceptor({ onSpan: (span) => spans.push(span) })];

  it("cost no call of the API with no SDK, and the spans of the interceptor stay the same", async () => {
    spans.length = 0;
    const tracer = vi.spyOn(trace, "getTracer");
    await call(["t", "caller"], { count: 1 }, { registry: registryOf(), interceptors, metadata: { traceparent: `00-${"a".repeat(32)}-${"b".repeat(16)}-01` } });
    expect(tracer).not.toHaveBeenCalled();
    const [leaf, caller] = spans;
    expect(caller).toMatchObject({ key: "t.caller", traceId: "a".repeat(32), parentId: "b".repeat(16), remoteParent: true });
    expect(leaf).toMatchObject({ key: "t.leaf", traceId: "a".repeat(32), parentId: caller!.id });
    expect(leaf).not.toHaveProperty("remoteParent");
  });

  it("start for the nested calls of an open call when an SDK comes later", async () => {
    // For example a command that starts a service: its call is open while the service registers the SDK
    const telemetry = captureTelemetry();
    let unregister = (): void => undefined;
    const start: AnyProcedure = {
      path: ["t", "start"],
      input: z.object({}),
      output: z.number(),
      metadata: {},
      handler: async (_input: unknown, ctx: ProcedureContext) => {
        unregister = telemetry.register();
        return ctx.client.call<unknown, number>(["t", "leaf"], {});
      },
    };
    const registry = createRegistry({ name: "t", procedures: [...registryOf().getAll(), start] });
    try {
      await call(["t", "start"], {}, { registry, interceptors });
      expect((await telemetry.spans()).map((span) => span.name)).toEqual(["t.leaf"]);
    } finally {
      unregister();
      await telemetry.shutdown();
    }
  });
});

// The mutation run changes the source files in place, and the new process then counts the bytes of that added code too:
// 42,300 a step. Stryker gives each of its test workers this variable.
const mutationRun = process.env["STRYKER_MUTATOR_WORKER"] !== undefined;

describe.runIf(!mutationRun && Number.parseInt(process.versions.node, 10) >= CHAIN_HEAP_NODE)("the bytes of a step of client.chain", () => {
  const packageFolder = fileURLToPath(new URL("../..", import.meta.url));
  // CI gives the spread of ten processes. One process is enough for a quick check: the spread is less than 1 %.
  const runs = process.env["CI"] ? 10 : 1;

  /** The bytes of a step, from a new process. */
  async function stepBytes(): Promise<number> {
    const { stdout } = await promisify(execFile)(process.execPath, [...CHAIN_HEAP_FLAGS, "bench/chain-step-heap-arm.ts"], { cwd: packageFolder });
    return (JSON.parse(stdout.split("chain-step-heap ").at(-1)!) as ChainStepHeap).step;
  }

  it("are not more than the limit", async () => {
    const steps: number[] = [];
    for (let run = 0; run < runs; run++) steps.push(await stepBytes());
    const least = Math.min(...steps);
    const most = Math.max(...steps);
    console.log(`chain-step-heap: ${runs} runs, ${Math.round(least)} to ${Math.round(most)} bytes a step, limit ${CHAIN_HEAP_LIMIT}, Node.js ${process.version}`);
    expect(most).toBeLessThanOrEqual(CHAIN_HEAP_LIMIT);
    // A count far below the limit is an arm that ran no steps, or a limit that is too high for the tree
    expect(least).toBeGreaterThan(CHAIN_HEAP_LIMIT / 2);
  }, 120_000);
});
