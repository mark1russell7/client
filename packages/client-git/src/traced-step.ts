/**
 * The span of a step that has an outcome. The entries `join-check` and `join-branches` use it.
 */

import { SpanKind, SpanStatusCode, trace, type Span } from "@opentelemetry/api";

/** The names of a family of spans. */
export interface StepNames {
  /** The name of the tracer */
  readonly scope: string;
  /** The name of the attribute of the outcome */
  readonly outcome: string;
}

/**
 * This function runs a step in a span. A failure gives the span the outcome `failed` and the class of the error in `error.type`,
 * with no text of git. The step sets the other outcomes.
 */
export async function tracedStep<T>(names: StepNames, name: string, step: (span: Span) => Promise<T>): Promise<T> {
  return trace.getTracer(names.scope).startActiveSpan(name, { kind: SpanKind.INTERNAL }, async (span) => {
    try {
      return await step(span);
    } catch (error) {
      span.setAttributes({ [names.outcome]: "failed", "error.type": error instanceof Error ? error.name : "unknown" });
      span.setStatus({ code: SpanStatusCode.ERROR });
      throw error;
    } finally {
      span.end();
    }
  });
}
