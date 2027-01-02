/**
 * The text of an error of a command, for a person in a terminal.
 */

import { isSpanContextValid, trace } from "@opentelemetry/api";
import { errorChain } from "@mark1russell7/text/chain";
import { ClientError } from "@procedures/client";

/**
 * This function gives the error that the handler of a local call threw, when a `ClientError` with the same message stands for it.
 * The `ClientError` has the code `HANDLER_ERROR` for an error with no code. Without a local call, it gives the value itself.
 */
export function thrownErrorOf(error: unknown): unknown {
  return error instanceof ClientError && error.cause instanceof Error && error.cause.message === error.message ? error.cause : error;
}

/** This function gives the `retryable` flag of an error, or undefined when the error has none. */
function retryableOf(error: unknown): boolean | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  try {
    const { retryable } = error as { retryable?: unknown };
    return typeof retryable === "boolean" ? retryable : undefined;
  } catch {
    return undefined;
  }
}

/** This function gives the trace id of the active span, or undefined when no SDK of OpenTelemetry records the run. */
function activeTraceId(): string | undefined {
  const spanContext = trace.getActiveSpan()?.spanContext();
  return spanContext !== undefined && isSpanContextValid(spanContext) ? spanContext.traceId : undefined;
}

/**
 * This function gives the text of a thrown value. The first line has the message, the code and each cause. A second line has
 * the flag `retryable` of the error and the id of the active trace, when there is one.
 *
 * @example
 * ```text
 * Error: The daemon gave no answer (UNAVAILABLE): connect ECONNREFUSED 127.0.0.1:4730
 *   retryable: yes, trace: 4bf92f3577b34da6a3ce929d0e0e4736
 * ```
 */
export function errorText(error: unknown): string {
  const thrown = thrownErrorOf(error);
  // A local call gives its `ClientError` the flag false for each error, so only the flag of the thrown error tells a fact
  const retryable = retryableOf(thrown);
  const traceId = activeTraceId();
  const details = [retryable === undefined ? "" : `retryable: ${retryable ? "yes" : "no"}`, traceId === undefined ? "" : `trace: ${traceId}`].filter((text) => text !== "");
  const first = `Error: ${errorChain(thrown)}`;
  return details.length === 0 ? first : `${first}\n  ${details.join(", ")}`;
}
