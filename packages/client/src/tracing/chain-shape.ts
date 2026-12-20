/**
 * The shape gate of a composed procedure. A program of `client.chain`, `client.parallel` and
 * `client.conditional` is a graph that the code can read before a run (`staticShape`). A run gives
 * one step span for each step (`step-spans.ts`).
 *
 * `traceShapeProblems` compares the step spans of a
 * trace with the static graph. Each step is a child of its parent step. The steps of a chain are in
 * order. Each step has its id and its procedure.
 *
 * The gate reads the explicit forms: a call of a control-flow procedure. An implicit chain in the
 * input of another call, and the body of a procedure that `procedure.define` made, are not in the
 * static graph.
 */
import { isAnyProcedureRef, normalizeRef, type AnyProcedureRef } from "../procedures/ref.js";
import { pathToKey } from "../procedures/types.js";
import { STEP_ATTRIBUTES, STEP_SPAN_NAMES } from "./step-spans.js";

/** One step of the static graph. */
export interface StepShape {
  /** The id of the step: its `$name`, else its index. A branch has the id `then` or `else`. */
  readonly id: string;
  /** The index of the step. A branch has no index. */
  readonly index?: number;
  /** The procedure of a call step, with dots. A value step has no method. */
  readonly method?: string;
  /** The composition that runs inside the step: the step is a call of a control-flow procedure. */
  readonly inner?: CompositionShape;
}

/** One composed procedure of the static graph. */
export type CompositionShape =
  | { readonly kind: "chain"; readonly steps: readonly StepShape[] }
  | { readonly kind: "parallel"; readonly steps: readonly StepShape[] }
  | { readonly kind: "conditional"; readonly then?: StepShape; readonly else?: StepShape };

/** One span of a trace, as the gate reads it. The times are in nanoseconds. */
export interface TraceSpan {
  readonly name: string;
  readonly spanId: string;
  readonly parentSpanId?: string | undefined;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly start: number;
  readonly end: number;
}

/** The kinds of the composed procedures, by the last key of their path */
const KINDS = new Set<string>(["chain", "parallel", "conditional"]);

/** The header name of a step: a text that is not empty, else no name (the rule of `program.ts`). */
function nameOf(name: unknown): string | undefined {
  return typeof name === "string" && name !== "" ? name : undefined;
}

/** This function reads one step of the static graph: `value` is the step at `index` (undefined for a branch). */
function stepShape(value: unknown, index: number | undefined, branch?: string): StepShape {
  if (!isAnyProcedureRef(value)) return { id: branch ?? String(index), ...(index === undefined ? {} : { index }) };
  const call = normalizeRef(value as AnyProcedureRef);
  const inner = (value as { $when?: unknown }).$when === "$never" ? undefined : staticShape(value);
  return {
    id: branch ?? nameOf(call.$name) ?? String(index),
    ...(index === undefined ? {} : { index }),
    method: pathToKey(call.path),
    ...(inner === undefined ? {} : { inner }),
  };
}

/**
 * This function gives the static graph of a program: a call of `client.chain`, `client.parallel` or
 * `client.conditional`. It gives undefined for another value.
 */
export function staticShape(program: unknown): CompositionShape | undefined {
  if (!isAnyProcedureRef(program)) return undefined;
  const call = normalizeRef(program as AnyProcedureRef);
  const kind = call.path.length === 2 && call.path[0] === "client" ? call.path[1]! : "";
  if (!KINDS.has(kind)) return undefined;
  const input = (typeof call.input === "object" && call.input !== null ? call.input : {}) as Record<string, unknown>;
  if (kind === "conditional") {
    return {
      kind: "conditional",
      ...(input["then"] === undefined ? {} : { then: stepShape(input["then"], undefined, "then") }),
      ...(input["else"] === undefined ? {} : { else: stepShape(input["else"], undefined, "else") }),
    };
  }
  const list = input[kind === "chain" ? "steps" : "tasks"];
  const steps = (Array.isArray(list) ? list : []).map((value, index) => stepShape(value, index));
  return { kind: kind as "chain" | "parallel", steps };
}

/**
 * The clock grain of a span start, in nanoseconds. The SDK of OpenTelemetry JS gives the start of a
 * span in whole milliseconds and its end as the start plus a precise duration.
 */
const CLOCK_GRAIN_NS = 1e6;

/** The span name of each kind of composed procedure */
const SPAN_OF_KIND: Readonly<Record<CompositionShape["kind"], string>> = STEP_SPAN_NAMES;

/** The names of all step spans */
const STEP_NAMES = new Set<string>(Object.values(STEP_SPAN_NAMES));

/** The step spans of a trace, by the span id of their nearest step ancestor ("" for no step ancestor). */
function stepChildren(spans: readonly TraceSpan[]): Map<string, TraceSpan[]> {
  const byId = new Map(spans.map((span) => [span.spanId, span]));
  const children = new Map<string, TraceSpan[]>();
  for (const span of spans) {
    if (!STEP_NAMES.has(span.name)) continue;
    let parent = span.parentSpanId === undefined ? undefined : byId.get(span.parentSpanId);
    const seen = new Set<string>();
    while (parent !== undefined && !STEP_NAMES.has(parent.name) && !seen.has(parent.spanId)) {
      seen.add(parent.spanId);
      parent = parent.parentSpanId === undefined ? undefined : byId.get(parent.parentSpanId);
    }
    const key = parent !== undefined && STEP_NAMES.has(parent.name) ? parent.spanId : "";
    children.set(key, [...(children.get(key) ?? []), span]);
  }
  return children;
}

/** This function compares one step span with its step of the static graph. */
function matchStep(expected: StepShape, actual: TraceSpan, where: string, children: Map<string, TraceSpan[]>, problems: string[]): void {
  const id = actual.attributes[STEP_ATTRIBUTES.id];
  if (id !== expected.id) problems.push(`${where}: the step id is ${String(id)}, not ${expected.id}`);
  const method = actual.attributes[STEP_ATTRIBUTES.method];
  if (method !== expected.method) problems.push(`${where}: the procedure is ${String(method)}, not ${String(expected.method)}`);
  matchComposition(expected.inner, children.get(actual.spanId) ?? [], `${where} > ${expected.id}`, children, problems);
}

/** This function compares the step spans under one parent with the composition of the static graph. */
function matchComposition(expected: CompositionShape | undefined, actual: readonly TraceSpan[], where: string, children: Map<string, TraceSpan[]>, problems: string[]): void {
  if (expected === undefined) {
    if (actual.length > 0) problems.push(`${where}: ${actual.length} step spans, but the static graph has no composition here`);
    return;
  }
  const own = actual.filter((span) => span.name === SPAN_OF_KIND[expected.kind]);
  if (own.length !== actual.length) problems.push(`${where}: ${actual.length - own.length} step spans of another kind than ${expected.kind}`);
  if (expected.kind === "conditional") {
    const branches = [expected.then, expected.else].filter((step): step is StepShape => step !== undefined);
    if (own.length > 1) problems.push(`${where}: ${own.length} branch spans, not 1`);
    const span = own[0];
    if (span === undefined) {
      if (branches.length === 2) problems.push(`${where}: no branch span, but both branches are in the static graph`);
      return;
    }
    const branch = branches.find((step) => step.id === span.attributes[STEP_ATTRIBUTES.id]);
    if (branch === undefined) problems.push(`${where}: the branch ${String(span.attributes[STEP_ATTRIBUTES.id])} is not in the static graph`);
    else matchStep(branch, span, where, children, problems);
    return;
  }
  const sorted = [...own].sort((a, b) => Number(a.attributes[STEP_ATTRIBUTES.index]) - Number(b.attributes[STEP_ATTRIBUTES.index]));
  if (sorted.length !== expected.steps.length) problems.push(`${where}: ${sorted.length} step spans, not ${expected.steps.length}`);
  for (const [position, span] of sorted.entries()) {
    const index = span.attributes[STEP_ATTRIBUTES.index];
    const step = expected.steps[position];
    if (step === undefined || index !== step.index) {
      problems.push(`${where}: a step span has the index ${String(index)}, not ${String(step?.index)}`);
      continue;
    }
    // The steps of a chain are in order: a step starts after the step before ends, within the clock grain
    const before = sorted[position - 1];
    if (expected.kind === "chain" && before !== undefined && span.start + CLOCK_GRAIN_NS < before.end) problems.push(`${where}: the step ${step.id} starts before the step ${String(before.attributes[STEP_ATTRIBUTES.id])} ends`);
    matchStep(step, span, `${where}[${position}]`, children, problems);
  }
}

/**
 * This function gives the problems of a trace against the static graph of `program`. The list is
 * empty when the step spans have the shape of the graph. The step spans with no step ancestor are the steps
 * of the program.
 */
export function traceShapeProblems(program: unknown, spans: readonly TraceSpan[]): string[] {
  const expected = staticShape(program);
  const problems: string[] = [];
  if (expected === undefined) return ["the program is not a call of a composed procedure"];
  const children = stepChildren(spans);
  matchComposition(expected, children.get("") ?? [], "program", children, problems);
  return problems;
}

/** The fields of a span of the OpenTelemetry SDK that the gate reads (`ReadableSpan`). */
export interface SdkSpanLike {
  readonly name: string;
  spanContext(): { readonly spanId: string };
  readonly parentSpanContext?: { readonly spanId: string } | undefined;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly startTime: readonly [number, number];
  readonly endTime: readonly [number, number];
}

/** This function gives the gate record of a span of the SDK. */
export function traceSpanOf(span: SdkSpanLike): TraceSpan {
  const nanos = ([seconds, fraction]: readonly [number, number]): number => seconds * 1e9 + fraction;
  return {
    name: span.name,
    spanId: span.spanContext().spanId,
    parentSpanId: span.parentSpanContext?.spanId,
    attributes: span.attributes,
    start: nanos(span.startTime),
    end: nanos(span.endTime),
  };
}
