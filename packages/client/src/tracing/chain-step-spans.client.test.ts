/**
 * A composed procedure gives one child span for each step, and its trace matches its static graph.
 * The gate sends 3 chains through the in-process transport, with the tracing interceptor. It
 * compares the step spans with the static graph of each program (`chain-shape.ts`).
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as z from "zod";
import { context, SpanKind, SpanStatusCode, trace } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { InMemorySpanExporter, SimpleSpanProcessor, TracerProvider, type ReadableSpan } from "@opentelemetry/sdk-trace";
import { Client } from "../client/client.js";
import { createProcedure } from "../procedures/define.js";
import { createRegistry } from "../procedures/module.js";
import { tracingInterceptor } from "../procedures/interceptors.js";
import { LocalTransport } from "../adapters/local/client/transport.js";
import { staticShape, traceShapeProblems, traceSpanOf } from "./chain-shape.js";
import { STEP_ATTRIBUTES, STEP_SPAN_NAMES } from "./step-spans.js";

const exporter = new InMemorySpanExporter();

beforeEach(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  trace.setGlobalTracerProvider(new TracerProvider({ spanProcessors: [new SimpleSpanProcessor({ exporter })] }));
});

afterEach(() => {
  trace.disable();
  context.disable();
  exporter.reset();
});

/** A procedure `test.<name>` that gives its name. `test.fails` throws. `test.yes` gives true. */
const leaf = (name: string, run: () => unknown = () => name) =>
  createProcedure()
    .path(["test", name])
    .input(z.looseObject({}))
    .output(z.unknown())
    .meta({ effects: { reads: [], writes: [] } })
    .handler(async () => run())
    .build();

function clientOf(): Client {
  const registry = createRegistry({
    name: "steps",
    procedures: [
      leaf("a"),
      leaf("b"),
      leaf("c"),
      leaf("yes", () => true),
      leaf("fails", () => {
        throw new Error("step failed");
      }),
    ],
  });
  return new Client(new LocalTransport({ registry, interceptors: [tracingInterceptor({ onSpan: () => undefined })] }));
}

const call = (name: string, extra: Record<string, unknown> = {}) => ({ $proc: ["test", name], input: {}, ...extra });
const chain = (steps: unknown[]) => ({ $proc: ["client", "chain"], input: { steps } });

/** The fixtures: 3 chains of the gate */
const CHAINS: ReadonlyArray<readonly [string, ReturnType<typeof chain>]> = [
  ["a flat chain of 3 calls, one with a $name", chain([call("a"), call("b", { $name: "second" }), call("c")])],
  [
    "a chain with a parallel step and a nested chain",
    chain([call("a"), { $proc: ["client", "parallel"], input: { tasks: [call("b"), call("c")] } }, chain([call("a", { $name: "inner" }), call("b")])]),
  ],
  [
    "a chain with a conditional step whose branch is a chain",
    chain([call("a"), { $proc: ["client", "conditional"], input: { condition: call("yes"), then: chain([call("b"), call("c")]), else: call("a") } }]),
  ],
];

const spans = (): ReadableSpan[] => exporter.getFinishedSpans();
const stepSpans = (): ReadableSpan[] => spans().filter((span) => Object.values(STEP_SPAN_NAMES).includes(span.name as never));

async function run(program: ReturnType<typeof chain>): Promise<unknown> {
  const { $proc, input } = program;
  return clientOf().call({ service: $proc[0]!, operation: $proc[1]! }, input);
}

describe("the step spans of a composed procedure", () => {
  it.each(CHAINS)("the trace of %s has the shape of its static graph", async (_name, program) => {
    await run(program);
    expect(stepSpans().length).toBeGreaterThan(0);
    expect(traceShapeProblems(program, spans().map(traceSpanOf))).toEqual([]);
  });

  it("gives each step of client.chain one INTERNAL span with its id, as the parent of the call of the step", async () => {
    await run(CHAINS[0]![1]);
    const steps = stepSpans().sort((a, b) => Number(a.attributes[STEP_ATTRIBUTES.index]) - Number(b.attributes[STEP_ATTRIBUTES.index]));
    expect(steps.map((span) => [span.name, span.kind, span.attributes[STEP_ATTRIBUTES.id], span.attributes[STEP_ATTRIBUTES.method]])).toEqual([
      [STEP_SPAN_NAMES.chain, SpanKind.INTERNAL, "0", "test.a"],
      [STEP_SPAN_NAMES.chain, SpanKind.INTERNAL, "second", "test.b"],
      [STEP_SPAN_NAMES.chain, SpanKind.INTERNAL, "2", "test.c"],
    ]);
    const chainSpan = spans().find((span) => span.kind === SpanKind.SERVER)!;
    const traceId = chainSpan.spanContext().traceId;
    for (const step of steps) {
      // The step is a child of the span of client.chain, and the call of the step a child of the step
      expect(step.parentSpanContext?.spanId).toBe(chainSpan.spanContext().spanId);
      expect(step.spanContext().traceId).toBe(traceId);
      const calls = spans().filter((span) => span.parentSpanContext?.spanId === step.spanContext().spanId);
      expect(calls).toHaveLength(1);
    }
  });

  it("gives a failed step the status of an error, and no span to the steps after it", async () => {
    await expect(run(chain([call("a"), call("fails"), call("c")]))).rejects.toThrow();
    const steps = stepSpans();
    expect(steps.map((span) => span.attributes[STEP_ATTRIBUTES.method])).toEqual(["test.a", "test.fails"]);
    expect(steps[1]!.status.code).toBe(SpanStatusCode.ERROR);
  });
});

describe("the shape gate", () => {
  it("reads the static graph of a program before a run", () => {
    expect(staticShape(CHAINS[1]![1])).toEqual({
      kind: "chain",
      steps: [
        { id: "0", index: 0, method: "test.a" },
        {
          id: "1",
          index: 1,
          method: "client.parallel",
          inner: { kind: "parallel", steps: [{ id: "0", index: 0, method: "test.b" }, { id: "1", index: 1, method: "test.c" }] },
        },
        {
          id: "2",
          index: 2,
          method: "client.chain",
          inner: { kind: "chain", steps: [{ id: "inner", index: 0, method: "test.a" }, { id: "1", index: 1, method: "test.b" }] },
        },
      ],
    });
  });

  it("finds a trace with no step spans, a flat trace and a wrong order", async () => {
    const program = CHAINS[1]![1];
    await run(program);
    const records = spans().map(traceSpanOf);
    // No step spans: the trace of a run before this change
    expect(traceShapeProblems(program, records.filter((span) => !span.name.startsWith("client.")))).not.toEqual([]);
    // A flat trace: each step span is a child of the root
    const flat = records.map((span) => (span.name === STEP_SPAN_NAMES.chain || span.name === STEP_SPAN_NAMES.parallel ? { ...span, parentSpanId: undefined } : span));
    expect(traceShapeProblems(program, flat)).not.toEqual([]);
    // The steps of the chain in the wrong order: the second step starts first
    const top = records.filter((span) => span.name === STEP_SPAN_NAMES.chain && span.attributes[STEP_ATTRIBUTES.id] === "0")[0]!;
    const late = records.map((span) => (span.spanId === top.spanId ? { ...span, start: span.start + 1e12, end: span.end + 1e12 } : span));
    expect(traceShapeProblems(program, late).join("\n")).toMatch(/starts before/);
    // Another program: the methods differ
    expect(traceShapeProblems(chain([call("c"), call("c"), call("c")]), records).join("\n")).toMatch(/the procedure is/);
  });
});
