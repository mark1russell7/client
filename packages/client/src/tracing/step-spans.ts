/**
 * The step spans of the composed procedures. A run of `client.chain` gives one span for each step,
 * `client.parallel` one span for each task, and `client.conditional` one span for the branch that
 * runs. The calls of a step are children of its span. So the trace of a run has the shape of the
 * static graph of the program (`chain-shape.ts`).
 *
 * With no SDK, no span starts and the context of the run does not change.
 */
import { context, SpanKind, trace, type Attributes, type Context } from "@opentelemetry/api";
import { pathToKey } from "../procedures/types.js";
import { linked } from "./linked-context.js";
import { endApiSpan, startApiSpan } from "./otel.js";

/** The names of the step spans: one for each kind of composed procedure. */
export const STEP_SPAN_NAMES = {
  /** The span of one step of `client.chain` */
  chain: "client.chain step",
  /** The span of one task of `client.parallel` */
  parallel: "client.parallel task",
  /** The span of the branch of `client.conditional` that runs */
  conditional: "client.conditional branch",
} as const;

/** The names of the attributes of a step span. The conventions define no names for them. */
export const STEP_ATTRIBUTES = {
  /** The index of the step in its procedure, from 0. A branch of `client.conditional` has no index. */
  index: "procedure.step.index",
  /** The id of the step: its `$name`, else its index. A branch has the id `then` or `else`. */
  id: "procedure.step.id",
  /** The procedure of a call step, with dots: `users.get`. A value step has no method. */
  method: "procedure.step.method",
} as const;

/** The started span of one step. */
export interface StepSpan {
  /** The context of the calls of the step: the step span is its active span. With no SDK, the value is the parent context. */
  readonly trace: Context | undefined;
  /** This function ends the span. An error gives the span the status of an error. */
  end(error?: unknown): void;
}

/** The step span with no SDK: it has no context, and `end` does nothing. */
const NO_SPAN = (parent: Context | undefined): StepSpan => ({ trace: parent, end: () => undefined });

/**
 * This function starts the span of one step, as a child of `parent` (else of the active context).
 * It gives the context of the calls of the step and the function that ends the span.
 */
export function startStepSpan(name: string, parent: Context | undefined, attributes: Attributes): StepSpan {
  const from = parent ?? context.active();
  const span = startApiSpan(name, SpanKind.INTERNAL, from, attributes);
  if (span === undefined) return NO_SPAN(parent);
  let ended = false;
  return {
    trace: trace.setSpan(linked(from), span),
    end(error?: unknown): void {
      if (ended) return;
      ended = true;
      endApiSpan(span, error);
    },
  };
}

/** The attributes of the step `index` of a composed procedure. `id` is its `$name`, `method` its procedure path. */
export function stepAttributes(index: number | undefined, id: string | undefined, method: readonly string[] | undefined): Attributes {
  const attributes: Attributes = {};
  if (index !== undefined) attributes[STEP_ATTRIBUTES.index] = index;
  attributes[STEP_ATTRIBUTES.id] = id ?? String(index);
  if (method !== undefined) attributes[STEP_ATTRIBUTES.method] = pathToKey(method);
  return attributes;
}

