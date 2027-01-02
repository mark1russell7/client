/**
 * The span and the duration of a step that has an outcome. The entries `join-check` and `join-branches` use it.
 */

import { SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";
import { startStep } from "./step-duration.js";

/** The names of a family of spans. */
export interface StepNames {
  /** The name of the tracer */
  readonly scope: string;
  /** The name of the attribute of the outcome */
  readonly outcome: string;
}

/**
 * This function runs a step in a span. A failure gives the span the outcome `failed` and the class of the error in `error.type`,
 * with no text of git. The step tells each other outcome with `end`. Each step is one point of `GIT_STEP_DURATION` with its outcome.
 */
export async function tracedStep<T>(names: StepNames, name: string, step: (span: Span, end: (outcome: string) => void) => Promise<T>): Promise<T> {
  return trace.getTracer(names.scope).startActiveSpan(name, { kind: SpanKind.INTERNAL }, async (span) => {
    const timer = startStep(name);
    let outcome = "done";
    try {
      const answer = await step(span, (told) => {
        outcome = told;
        span.setAttribute(names.outcome, told);
      });
      timer.end(outcome);
      return answer;
    } catch (error) {
      timer.fail(error);
      span.setAttributes({ [names.outcome]: "failed", "error.type": error instanceof Error ? error.name : "unknown" });
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
