/**
 * The telemetry of each request of `llm.embed`, below the span `embeddings {model}` of the call.
 *
 * - A span of kind `CLIENT` for each request, with the names of the HTTP semantic conventions. A new try is a new span.
 * - The trace headers of the request name this span. The baggage of the caller does not go out, because the server can be the server of others.
 * - A point of the histogram `http.client.request.duration` for each request. The points with `error.type` give the errors.
 * - A point of the histogram `gen_ai.client.token.usage` with the tokens of the input of each request.
 * - A log record of severity ERROR for each failed request, in the context of its span. It has the code of the error, and whether a new try can help.
 *
 * No span, point or record holds a text, a vector, a key or the message of an error: the message of a server can quote a text.
 */

import { context, logs, propagation, SeverityNumber, SpanKind, SpanStatusCode, trace, type Attributes } from "@opentelemetry/api";
import { LlmError } from "./errors.js";
import { errorTypeOf, histogramOf, HTTP_DURATION_METRIC, LOCAL_SCOPE, TOKEN_USAGE_METRIC } from "./local/telemetry.js";

/** The path of the route, as the template of the span. */
export const EMBED_ROUTE = "/v1/embeddings";

/** The event name of the log record of a failed request. */
export const EMBED_FAILURE_EVENT = "procedure.llm.embed.failure";

/** What the telemetry reads from the answer of a request. */
interface Answered {
  readonly inputTokens: number;
}

/** This function gives the port of a URL, also when the URL has the default port of its scheme. */
const portOf = (url: URL): number => (url.port !== "" ? Number(url.port) : url.protocol === "https:" ? 443 : 80);

/** This function gives the host name and the port of a URL. An IPv6 address has no brackets. */
export function serverAttributes(text: string): { "server.address": string; "server.port": number } {
  const url = new URL(text);
  return { "server.address": url.hostname.replace(/^\[|\]$/g, ""), "server.port": portOf(url) };
}

/**
 * This function runs one request in a client span.
 *
 * @param url - The URL of the route. Only its host name and its port go into the telemetry.
 * @param model - The attributes of the call for the token histogram: the operation, the provider and the model.
 * @param resend - The number of the new try, or 0 for the first request.
 * @param run - The request. It sends the given trace headers.
 */
export function observedRequest<T extends Answered>(url: string, model: Attributes, resend: number, run: (headers: Record<string, string>) => Promise<T>): Promise<T> {
  const common: Attributes = { "http.request.method": "POST", "url.template": EMBED_ROUTE, ...serverAttributes(url) };
  const started = performance.now();
  return trace.getTracer(LOCAL_SCOPE).startActiveSpan(`POST ${EMBED_ROUTE}`, { kind: SpanKind.CLIENT, attributes: { ...common, ...(resend === 0 ? {} : { "http.request.resend_count": resend }) } }, async (span) => {
    let point: Attributes = common;
    try {
      const headers: Record<string, string> = {};
      propagation.inject(propagation.deleteBaggage(context.active()), headers);
      const answer = await run(headers);
      point = { ...common, "http.response.status_code": 200 };
      if (answer.inputTokens > 0) histogramOf(TOKEN_USAGE_METRIC).record(answer.inputTokens, { ...model, "gen_ai.token.type": "input" });
      return answer;
    } catch (error) {
      const status = error instanceof LlmError ? error.status : undefined;
      const type = status === undefined ? errorTypeOf(error) : String(status);
      point = { ...common, ...(status === undefined ? {} : { "http.response.status_code": status }), "error.type": type };
      // The status has no message: the text of a failure can hold a part of the input
      span.setStatus({ code: SpanStatusCode.ERROR });
      logs.getLogger(LOCAL_SCOPE).emit({
        eventName: EMBED_FAILURE_EVENT,
        severityNumber: SeverityNumber.ERROR,
        severityText: "ERROR",
        body: `POST ${EMBED_ROUTE} failed: ${type}`,
        attributes: { ...point, ...(error instanceof LlmError ? { "procedure.llm.error.code": error.code, "procedure.llm.error.retryable": error.retryable } : {}) },
        context: context.active(),
      });
      throw error;
    } finally {
      span.setAttributes(point);
      span.end();
      histogramOf(HTTP_DURATION_METRIC).record((performance.now() - started) / 1000, point);
    }
  });
}
