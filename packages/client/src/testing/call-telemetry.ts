/**
 * The telemetry contract of a package of procedures: one suite that calls real procedures of a module, and
 * examines the telemetry that an exporter sends.
 *
 * Each case is one call through a `Client` and a `LocalTransport`. The suite holds that:
 *
 * - the call has the result, or the error code, of the case
 * - the call gives one CLIENT span with the name of the procedure, and the span has the error code of a failed call
 * - the call gives one point of `rpc.client.call.duration` with the procedure and the same error code
 * - each command of the case has a span in the trace of the call, below the span of the call
 * - no span, no log record and no point holds the private text of the case
 *
 * The suite imports no test runner and no SDK. The caller gives the functions of its runner, and the capture of
 * `captureTelemetry()` of `@mark1russell7/rigor-testkit/otel`.
 */

import { context, SpanKind, SpanStatusCode, type ContextManager } from "@opentelemetry/api";
import { Client, LocalTransport, pathToMethod, type ProcedurePath, type ProcedureRegistry } from "../index.js";
import { pathToKey } from "../procedures/types.js";
import { CLIENT_CALL_DURATION } from "../tracing/call-metrics.js";
import { SPAN_ATTRIBUTES, TRACER_NAME } from "../tracing/otel.js";

/** The parts of a finished span that the suite reads. A `ReadableSpan` of the SDK fits. */
export interface CapturedSpan {
  readonly name: string;
  readonly kind: SpanKind;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly events: readonly unknown[];
  readonly links: readonly unknown[];
  readonly status: { readonly code: SpanStatusCode; readonly message?: string };
  readonly instrumentationScope: { readonly name: string };
  readonly parentSpanContext?: { readonly spanId: string } | undefined;
  spanContext(): { readonly traceId: string; readonly spanId: string };
}

/** The parts of a log record that the suite reads. */
export interface CapturedLogRecord {
  readonly body?: unknown;
  readonly attributes: object;
}

/** The parts of a metric point that the suite reads. */
export interface CapturedPoint {
  readonly name: string;
  readonly attributes: Readonly<Record<string, unknown>>;
}

/** The capture of a test. The result of `captureTelemetry()` fits. */
export interface CallTelemetryCapture {
  register(): () => void;
  reset(): Promise<void>;
  shutdown(): Promise<void>;
  spans(): Promise<readonly CapturedSpan[]>;
  logRecords(): Promise<readonly CapturedLogRecord[]>;
  metricPoints(): Promise<readonly CapturedPoint[]>;
}

/** The assertions that the suite uses. The `expect` of Vitest gives them. */
export interface CallTelemetryExpectation {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toContain(expected: unknown): void;
  readonly not: CallTelemetryExpectation;
}

/** The parts of a test runner that the suite uses. Give those of Vitest: `{ describe, it, beforeAll, afterAll, expect }`. */
export interface CallTelemetryRunner {
  describe(name: string, body: () => void): void;
  it(name: string, body: () => Promise<void>): void;
  beforeAll(body: () => void): void;
  afterAll(body: () => Promise<void>): void;
  expect(actual: unknown, message?: string): CallTelemetryExpectation;
}

/** One call of the suite. */
export interface CallTelemetryCase {
  /** The path of the procedure. */
  readonly path: ProcedurePath;
  /** The input of the call, or a function that makes it immediately before the call. */
  readonly input: unknown;
  /** The error code of a call that must fail. With no code, the call must succeed. */
  readonly error?: string | undefined;
  /** The names of the command spans of the call, in the order of their ends. With no list, the suite does not examine the commands. */
  readonly commands?: readonly string[] | undefined;
  /** A text of the input that no telemetry can hold. The suite fails when the input does not have it. */
  readonly secret?: string | undefined;
  /** This function examines the output of a call that succeeds. */
  readonly output?: ((output: unknown) => void) | undefined;
}

/** The options of `describeCallTelemetry`. */
export interface CallTelemetrySpec {
  /** The name of the package, for the name of the suite. */
  readonly name: string;
  /** The registry of the module, or a function that makes it for each call. */
  readonly registry: ProcedureRegistry | (() => ProcedureRegistry);
  readonly capture: CallTelemetryCapture;
  /** The context manager of the SDK. A case with `commands` needs one, because a command span finds its parent through it. */
  readonly contextManager?: ContextManager | undefined;
  /** The scope of the command spans: `CLI_TOOL_SCOPE` of `@procedures/shell/cli`. */
  readonly commandScope?: string | undefined;
  readonly cases: readonly CallTelemetryCase[];
}

/** The telemetry of one call. */
export interface CallTelemetry {
  readonly output?: unknown;
  /** The error of a failed call. */
  readonly error?: unknown;
  readonly spans: readonly CapturedSpan[];
  readonly points: readonly CapturedPoint[];
  /** The spans, the log records and the points as text, for a search of a private value. */
  readonly exported: string;
}

/** This function removes the old telemetry, calls the procedure `path` one time and gives the telemetry of the call. */
export async function captureCall(capture: CallTelemetryCapture, registry: ProcedureRegistry, path: ProcedurePath, input: unknown): Promise<CallTelemetry> {
  await capture.reset();
  const client = new Client({ transport: new LocalTransport({ registry }) });
  let result: { output: unknown } | { error: unknown };
  try {
    result = { output: await client.call(pathToMethod(path), input) };
  } catch (error) {
    result = { error };
  }
  const spans = await capture.spans();
  const records = await capture.logRecords();
  const points = await capture.metricPoints();
  const exported = JSON.stringify({
    spans: spans.map(({ name, attributes, events, links, status }) => ({ name, attributes, events, links, status })),
    records: records.map(({ body, attributes }) => ({ body, attributes })),
    points,
  });
  return { ...result, spans, points, exported };
}

/** The names of the spans above `span`, from its parent to the root */
function parentsOf(span: CapturedSpan, spans: readonly CapturedSpan[]): string[] {
  const byId = new Map(spans.map((other) => [other.spanContext().spanId, other]));
  const names: string[] = [];
  for (let parent = byId.get(span.parentSpanContext?.spanId ?? ""); parent !== undefined; parent = byId.get(parent.parentSpanContext?.spanId ?? "")) names.push(parent.name);
  return names;
}

/** The title of a case: the procedure, and its error code */
const titleOf = ({ path, error }: CallTelemetryCase): string => `${pathToKey(path)} ${error === undefined ? "succeeds" : `fails with ${error}`}`;

/** This function declares the suite: one test for each case. */
export function describeCallTelemetry(runner: CallTelemetryRunner, spec: CallTelemetrySpec): void {
  const { describe, it, beforeAll, afterAll, expect } = runner;
  const { capture, contextManager } = spec;
  describe(`the telemetry of the calls of ${spec.name}`, () => {
    let unregister: () => void = () => undefined;
    beforeAll(() => {
      if (contextManager !== undefined) context.setGlobalContextManager(contextManager.enable());
      unregister = capture.register();
    });
    afterAll(async () => {
      unregister();
      await capture.shutdown();
      if (contextManager !== undefined) context.disable();
    });
    for (const one of spec.cases) {
      it(titleOf(one), async () => {
        const method = pathToKey(one.path);
        const input: unknown = typeof one.input === "function" ? (one.input as () => unknown)() : one.input;
        const registry = typeof spec.registry === "function" ? spec.registry() : spec.registry;
        const call = await captureCall(capture, registry, one.path, input);

        const failure = call.error as { code?: unknown; message?: unknown } | undefined;
        expect(failure?.code, `the error code of ${method}: ${String(failure?.message)}`).toBe(one.error);
        if (one.error === undefined) {
          expect("error" in call, `an error of ${method} with no code: ${String(call.error)}`).toBe(false);
          one.output?.(call.output);
        }

        const spans = call.spans.filter((span) => span.name === method && span.kind === SpanKind.CLIENT && span.instrumentationScope.name === TRACER_NAME);
        expect(spans.length, `the number of CLIENT spans of ${method}`).toBe(1);
        const [span] = spans;
        expect(span!.attributes[SPAN_ATTRIBUTES.rpcMethod]).toBe(method);
        expect(span!.attributes[SPAN_ATTRIBUTES.errorType]).toBe(one.error);
        expect(span!.status.code === SpanStatusCode.ERROR, `the ERROR status of the span of ${method}`).toBe(one.error !== undefined);

        const points = call.points.filter((point) => point.name === CLIENT_CALL_DURATION && point.attributes[SPAN_ATTRIBUTES.rpcMethod] === method);
        expect(points.map((point) => point.attributes[SPAN_ATTRIBUTES.errorType])).toEqual([one.error]);

        if (one.commands !== undefined) {
          const commands = call.spans.filter((other) => other.instrumentationScope.name === spec.commandScope);
          expect(commands.map((command) => command.name)).toEqual(one.commands);
          for (const command of commands) {
            expect(command.spanContext().traceId, `the trace of ${command.name}`).toBe(span!.spanContext().traceId);
            expect(parentsOf(command, call.spans)).toContain(method);
          }
        }

        if (one.secret !== undefined) {
          expect(JSON.stringify(input), "the input of the case must have the private text").toContain(one.secret);
          expect(call.exported).not.toContain(one.secret);
        }
      });
    }
  });
}
